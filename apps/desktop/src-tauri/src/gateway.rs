//! Passerelle locale pour agents externes (ADR 0022, 0023).
//!
//! L'application écoute une socket locale réservée à l'utilisateur, seulement
//! quand la passerelle est activée. Chaque connexion s'authentifie par un jeton
//! du trousseau, puis chaque ligne est un message MCP relayé au sidecar.

use std::{
    io::{self, BufRead, BufReader, Read, Write},
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering},
        Arc, Mutex,
    },
    thread::{self, JoinHandle},
    time::Duration,
};

use interprocess::local_socket::{
    prelude::*, ListenerNonblockingMode, ListenerOptions, Name, Stream,
};
use serde_json::{json, Value};

use crate::{applog, keychain};

pub const TOKEN_REFERENCE: &str = "seefuture:gateway:token";
pub const IDENTIFIER: &str = "com.seethefuture.desktop";
pub const MAX_LINE: u64 = 1024 * 1024;
const HANDSHAKE_LIMIT: u64 = 4096;
const ACCEPT_POLL: Duration = Duration::from_millis(100);
const MAX_CLIENT_NAME: usize = 80;

#[cfg(unix)]
const SOCKET_DIR: &str = "run";
#[cfg(unix)]
const SOCKET_FILE: &str = "agents.sock";
#[cfg(windows)]
const PIPE_NAME: &str = "see-the-future-agents";

/// Dossier de données de l'application, calculé comme `app_data_dir` de Tauri
/// pour que le pont, lancé sans Tauri, trouve la même socket.
pub fn data_dir() -> Option<PathBuf> {
    dirs::data_dir().map(|base| base.join(IDENTIFIER))
}

#[cfg(unix)]
pub fn socket_name(data_dir: &std::path::Path) -> io::Result<Name<'static>> {
    use interprocess::local_socket::GenericFilePath;
    data_dir
        .join(SOCKET_DIR)
        .join(SOCKET_FILE)
        .to_fs_name::<GenericFilePath>()
        .map(Name::into_owned)
}

/// Prépare le dossier de la socket, réservé à l'utilisateur (`0700`).
///
/// macOS refuse `fchmod` sur une socket : la protection repose sur ce dossier,
/// puis sur un `chmod` du chemin une fois la socket créée.
#[cfg(unix)]
pub fn prepare_socket_dir(data_dir: &std::path::Path) -> io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    let dir = data_dir.join(SOCKET_DIR);
    std::fs::create_dir_all(&dir)?;
    std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700))
}

#[cfg(windows)]
pub fn prepare_socket_dir(data_dir: &std::path::Path) -> io::Result<()> {
    std::fs::create_dir_all(data_dir)
}

#[cfg(unix)]
pub fn secure_socket_file(data_dir: &std::path::Path) -> io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    let path = data_dir.join(SOCKET_DIR).join(SOCKET_FILE);
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))
}

#[cfg(windows)]
pub fn secure_socket_file(_data_dir: &std::path::Path) -> io::Result<()> {
    Ok(())
}

#[cfg(windows)]
pub fn socket_name(_data_dir: &std::path::Path) -> io::Result<Name<'static>> {
    use interprocess::local_socket::GenericNamespaced;
    PIPE_NAME
        .to_ns_name::<GenericNamespaced>()
        .map(Name::into_owned)
}

fn generate_token() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    getrandom::getrandom(&mut bytes).map_err(|error| format!("aléa indisponible: {error}"))?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

pub fn ensure_token() -> Result<String, String> {
    if let Some(token) = keychain::get_secret(TOKEN_REFERENCE)? {
        if !token.is_empty() {
            return Ok(token);
        }
    }
    regenerate_token()
}

pub fn regenerate_token() -> Result<String, String> {
    let token = generate_token()?;
    keychain::set_secret(TOKEN_REFERENCE, &token)?;
    Ok(token)
}

pub fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    left.iter()
        .zip(right)
        .fold(0u8, |difference, (a, b)| difference | (a ^ b))
        == 0
}

/// Lit une ligne d'au plus `limit` octets ; `None` à la fin du flux ou si la
/// ligne dépasse la limite.
pub fn read_limited_line<R: BufRead>(reader: &mut R, limit: u64) -> io::Result<Option<String>> {
    let mut buffer = Vec::new();
    let read = reader.by_ref().take(limit).read_until(b'\n', &mut buffer)?;
    if read == 0 || (buffer.last() != Some(&b'\n') && read as u64 >= limit) {
        return Ok(None);
    }
    Ok(Some(
        String::from_utf8_lossy(&buffer).trim_end().to_string(),
    ))
}

/// Destination des messages MCP authentifiés (le sidecar en production).
pub trait Relay: Send + Sync {
    fn relay(
        &self,
        connection_id: &str,
        client: &str,
        message: Value,
    ) -> Result<Option<Value>, String>;
}

struct Shared {
    token: Mutex<String>,
    epoch: AtomicU64,
    stop: AtomicBool,
    connections: AtomicUsize,
    next_connection: AtomicU64,
    relay: Arc<dyn Relay>,
}

pub struct GatewayServer {
    shared: Arc<Shared>,
    thread: Option<JoinHandle<()>>,
}

impl GatewayServer {
    pub fn start(name: Name<'static>, token: String, relay: Arc<dyn Relay>) -> io::Result<Self> {
        let options = ListenerOptions::new()
            .name(name)
            .nonblocking(ListenerNonblockingMode::Accept)
            .try_overwrite(true);
        let listener = restrict_access(options)?.create_sync()?;
        let shared = Arc::new(Shared {
            token: Mutex::new(token),
            epoch: AtomicU64::new(0),
            stop: AtomicBool::new(false),
            connections: AtomicUsize::new(0),
            next_connection: AtomicU64::new(1),
            relay,
        });
        let accept_shared = Arc::clone(&shared);
        let thread = thread::Builder::new()
            .name("gateway-accept".into())
            .spawn(move || accept_loop(listener, accept_shared))?;
        Ok(Self {
            shared,
            thread: Some(thread),
        })
    }

    pub fn connections(&self) -> usize {
        self.shared.connections.load(Ordering::SeqCst)
    }

    /// Remplace le jeton et ferme les connexions ouvertes à leur prochain message.
    pub fn rotate_token(&self, token: String) {
        if let Ok(mut current) = self.shared.token.lock() {
            *current = token;
        }
        self.shared.epoch.fetch_add(1, Ordering::SeqCst);
    }

    pub fn stop(&mut self) {
        self.shared.stop.store(true, Ordering::SeqCst);
        self.shared.epoch.fetch_add(1, Ordering::SeqCst);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

impl Drop for GatewayServer {
    fn drop(&mut self) {
        self.stop();
    }
}

#[cfg(unix)]
fn restrict_access(options: ListenerOptions<'_>) -> io::Result<ListenerOptions<'_>> {
    Ok(options)
}

#[cfg(windows)]
fn restrict_access(options: ListenerOptions<'_>) -> io::Result<ListenerOptions<'_>> {
    use interprocess::os::windows::{
        local_socket::ListenerOptionsExt, security_descriptor::SecurityDescriptor,
    };
    // Accès complet au propriétaire (l'utilisateur courant) et au système seulement.
    let sddl = widestring::U16CString::from_str("D:P(A;;GA;;;OW)(A;;GA;;;SY)")
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidInput, error.to_string()))?;
    let descriptor = SecurityDescriptor::deserialize(&sddl)?;
    Ok(options.security_descriptor(descriptor))
}

fn accept_loop(listener: interprocess::local_socket::Listener, shared: Arc<Shared>) {
    while !shared.stop.load(Ordering::SeqCst) {
        match listener.accept() {
            Ok(stream) => {
                // macOS transmet O_NONBLOCK de l'écoute aux connexions acceptées.
                if let Err(error) = stream.set_nonblocking(false) {
                    applog::write("gateway", "WARN", &format!("connexion ignorée: {error}"));
                    continue;
                }
                let connection_shared = Arc::clone(&shared);
                let spawned = thread::Builder::new()
                    .name("gateway-connection".into())
                    .spawn(move || serve_connection(stream, connection_shared));
                if let Err(error) = spawned {
                    applog::write("gateway", "WARN", &format!("connexion ignorée: {error}"));
                }
            }
            Err(error) if error.kind() == io::ErrorKind::WouldBlock => thread::sleep(ACCEPT_POLL),
            Err(error) => {
                applog::write("gateway", "WARN", &format!("accept: {error}"));
                thread::sleep(ACCEPT_POLL);
            }
        }
    }
}

struct ConnectionGuard<'a>(&'a AtomicUsize);

impl Drop for ConnectionGuard<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}

fn write_line<W: Write>(writer: &mut W, value: &Value) -> io::Result<()> {
    let mut line = serde_json::to_vec(value).map_err(io::Error::other)?;
    line.push(b'\n');
    writer.write_all(&line)?;
    writer.flush()
}

fn serve_connection(stream: Stream, shared: Arc<Shared>) {
    let mut sender = &stream;
    let mut reader = BufReader::new(&stream);

    let Ok(Some(handshake)) = read_limited_line(&mut reader, HANDSHAKE_LIMIT) else {
        return;
    };
    // Lue avant le jeton : une révocation pendant la poignée de main ferme la
    // connexion au lieu de la laisser vivre avec l'ancien jeton.
    let epoch = shared.epoch.load(Ordering::SeqCst);
    let handshake: Value = serde_json::from_str(&handshake).unwrap_or(Value::Null);
    let presented = handshake.get("token").and_then(Value::as_str).unwrap_or("");
    let expected = shared
        .token
        .lock()
        .map(|token| token.clone())
        .unwrap_or_default();
    if expected.is_empty() || !constant_time_eq(presented.as_bytes(), expected.as_bytes()) {
        applog::write("gateway", "WARN", "connexion refusée");
        return;
    }
    let client: String = handshake
        .get("client")
        .and_then(Value::as_str)
        .unwrap_or("agent")
        .chars()
        .filter(|character| !character.is_control())
        .take(MAX_CLIENT_NAME)
        .collect();
    if write_line(&mut sender, &json!({ "ok": true })).is_err() {
        return;
    }

    shared.connections.fetch_add(1, Ordering::SeqCst);
    let _guard = ConnectionGuard(&shared.connections);
    let connection_id = format!("c{}", shared.next_connection.fetch_add(1, Ordering::SeqCst));
    applog::write(
        "gateway",
        "INFO",
        &format!("agent connecté ({connection_id})"),
    );

    while let Ok(Some(line)) = read_limited_line(&mut reader, MAX_LINE) {
        if shared.stop.load(Ordering::SeqCst) || shared.epoch.load(Ordering::SeqCst) != epoch {
            break;
        }
        if line.trim().is_empty() {
            continue;
        }
        let message: Value = match serde_json::from_str(&line) {
            Ok(message) => message,
            Err(_) => {
                let reply = json!({
                    "jsonrpc": "2.0",
                    "id": null,
                    "error": { "code": -32700, "message": "JSON invalide" }
                });
                if write_line(&mut sender, &reply).is_err() {
                    break;
                }
                continue;
            }
        };
        if !message.is_object() {
            let reply = json!({
                "jsonrpc": "2.0",
                "id": null,
                "error": { "code": -32600, "message": "message JSON-RPC 2.0 attendu" }
            });
            if write_line(&mut sender, &reply).is_err() {
                break;
            }
            continue;
        }
        let request_id = message.get("id").cloned();
        let reply = match shared.relay.relay(&connection_id, &client, message) {
            Ok(reply) => reply,
            Err(_) => request_id.map(|id| {
                json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "error": { "code": -32603, "message": "See The Future ne répond pas." }
                })
            }),
        };
        if let Some(reply) = reply {
            if write_line(&mut sender, &reply).is_err() {
                break;
            }
        }
    }
    applog::write(
        "gateway",
        "INFO",
        &format!("agent déconnecté ({connection_id})"),
    );
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    struct Echo;

    impl Relay for Echo {
        fn relay(
            &self,
            connection_id: &str,
            client: &str,
            message: Value,
        ) -> Result<Option<Value>, String> {
            if message.get("id").is_none() {
                return Ok(None);
            }
            Ok(Some(json!({
                "jsonrpc": "2.0",
                "id": message["id"],
                "result": { "connection": connection_id, "client": client }
            })))
        }
    }

    pub(crate) fn test_name(label: &str) -> Name<'static> {
        #[cfg(unix)]
        {
            let dir =
                std::env::temp_dir().join(format!("see-gateway-{label}-{}", std::process::id()));
            prepare_socket_dir(&dir).unwrap();
            socket_name(&dir).unwrap()
        }
        #[cfg(windows)]
        {
            use interprocess::local_socket::GenericNamespaced;
            format!("see-gateway-{label}-{}", std::process::id())
                .to_ns_name::<GenericNamespaced>()
                .unwrap()
                .into_owned()
        }
    }

    fn connect(name: &Name<'static>, token: &str) -> (BufReader<Stream>, Option<Value>) {
        let mut stream = Stream::connect(name.borrow()).unwrap();
        write_line(
            &mut stream,
            &json!({ "token": token, "client": "Test\u{7}Client" }),
        )
        .unwrap();
        let mut reader = BufReader::new(stream);
        let ack = read_limited_line(&mut reader, HANDSHAKE_LIMIT)
            .unwrap()
            .map(|line| serde_json::from_str(&line).unwrap());
        (reader, ack)
    }

    fn call(reader: &mut BufReader<Stream>, message: Value) -> Option<Value> {
        write_line(reader.get_mut(), &message).unwrap();
        read_limited_line(reader, MAX_LINE)
            .unwrap()
            .map(|line| serde_json::from_str(&line).unwrap())
    }

    #[test]
    fn tokens_are_random_hex() {
        let first = generate_token().unwrap();
        assert_eq!(first.len(), 64);
        assert!(first.chars().all(|character| character.is_ascii_hexdigit()));
        assert_ne!(first, generate_token().unwrap());
    }

    #[test]
    fn constant_time_comparison() {
        assert!(constant_time_eq(b"abc", b"abc"));
        assert!(!constant_time_eq(b"abc", b"abd"));
        assert!(!constant_time_eq(b"abc", b"abcd"));
    }

    #[test]
    fn oversized_lines_are_rejected() {
        let mut reader = BufReader::new(&b"0123456789\n"[..]);
        assert_eq!(read_limited_line(&mut reader, 5).unwrap(), None);
        let mut reader = BufReader::new(&b"ok\n"[..]);
        assert_eq!(
            read_limited_line(&mut reader, 5).unwrap(),
            Some("ok".into())
        );
    }

    #[test]
    fn relays_messages_after_a_valid_handshake() {
        let name = test_name("valid");
        let server = GatewayServer::start(name.clone(), "secret".into(), Arc::new(Echo)).unwrap();
        let (mut reader, ack) = connect(&name, "secret");
        assert_eq!(ack, Some(json!({ "ok": true })));

        let reply = call(
            &mut reader,
            json!({ "jsonrpc": "2.0", "id": 7, "method": "ping" }),
        );
        let reply = reply.unwrap();
        assert_eq!(reply["id"], json!(7));
        assert_eq!(reply["result"]["client"], json!("TestClient"));
        assert_eq!(server.connections(), 1);

        let invalid = call(&mut reader, Value::String("pas un objet".into())).unwrap();
        assert_eq!(invalid["error"]["code"], json!(-32600));
    }

    #[test]
    fn rejects_a_wrong_token() {
        let name = test_name("wrong");
        let _server = GatewayServer::start(name.clone(), "secret".into(), Arc::new(Echo)).unwrap();
        let (_reader, ack) = connect(&name, "nope");
        assert_eq!(ack, None);
    }

    #[test]
    fn rotating_the_token_closes_open_connections() {
        let name = test_name("rotate");
        let server = GatewayServer::start(name.clone(), "secret".into(), Arc::new(Echo)).unwrap();
        let (mut reader, _) = connect(&name, "secret");
        server.rotate_token("other".into());
        let reply = call(
            &mut reader,
            json!({ "jsonrpc": "2.0", "id": 1, "method": "ping" }),
        );
        assert_eq!(reply, None);
        let (_reader, ack) = connect(&name, "other");
        assert_eq!(ack, Some(json!({ "ok": true })));
    }

    #[cfg(unix)]
    #[test]
    fn socket_is_reserved_to_the_user() {
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("see-gateway-perm-{}", std::process::id()));
        prepare_socket_dir(&dir).unwrap();
        let _server =
            GatewayServer::start(socket_name(&dir).unwrap(), "secret".into(), Arc::new(Echo))
                .unwrap();
        secure_socket_file(&dir).unwrap();
        let mode = |path: std::path::PathBuf| {
            std::fs::metadata(path).unwrap().permissions().mode() & 0o777
        };
        assert_eq!(mode(dir.join(SOCKET_DIR)), 0o700);
        assert_eq!(mode(dir.join(SOCKET_DIR).join(SOCKET_FILE)), 0o600);
    }

    #[test]
    fn stopping_removes_the_listener() {
        let name = test_name("stop");
        let mut server =
            GatewayServer::start(name.clone(), "secret".into(), Arc::new(Echo)).unwrap();
        server.stop();
        assert!(Stream::connect(name.borrow()).is_err());
    }
}
