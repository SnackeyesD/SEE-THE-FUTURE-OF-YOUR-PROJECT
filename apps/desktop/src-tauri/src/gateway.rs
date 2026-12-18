//! Passerelle locale pour agents externes (ADR 0022, 0023).
//!
//! L'application écoute une socket locale réservée à l'utilisateur, seulement
//! quand la passerelle est activée. Chaque connexion s'authentifie par un jeton
//! du trousseau, puis chaque ligne est un message MCP relayé au sidecar.

use std::{
    collections::HashMap,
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
/// Requêtes relayées en même temps pour une connexion.
const MAX_INFLIGHT: usize = 8;

/// Destinataire des messages MCP que le sidecar adresse à une connexion.
pub type Sink = Arc<dyn Fn(&str, Value) + Send + Sync>;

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

    /// Connexion fermée : ses calculs en cours doivent être annulés.
    fn disconnect(&self, _connection_id: &str) {}

    /// Liste des agents connectés, après chaque connexion ou déconnexion.
    fn connections_changed(&self, _clients: Vec<String>) {}
}

/// Écriture d'une connexion, partagée entre les réponses et la progression.
struct ConnectionWriter {
    client: String,
    stream: Arc<Stream>,
    lock: Mutex<()>,
    inflight: AtomicUsize,
}

impl ConnectionWriter {
    fn send(&self, value: &Value) -> io::Result<()> {
        let _guard = self.lock.lock().map_err(|_| io::Error::other("verrou"))?;
        let mut writer = &*self.stream;
        write_line(&mut writer, value)
    }
}

struct Shared {
    token: Mutex<String>,
    epoch: AtomicU64,
    stop: AtomicBool,
    connections: AtomicUsize,
    next_connection: AtomicU64,
    relay: Arc<dyn Relay>,
    writers: Mutex<HashMap<String, Arc<ConnectionWriter>>>,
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
            writers: Mutex::new(HashMap::new()),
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

    /// Transmet au bon agent les messages que le sidecar lui adresse.
    pub fn sink(&self) -> Sink {
        let shared = Arc::clone(&self.shared);
        Arc::new(move |connection_id: &str, message: Value| {
            let writer = shared
                .writers
                .lock()
                .ok()
                .and_then(|writers| writers.get(connection_id).cloned());
            if let Some(writer) = writer {
                let _ = writer.send(&message);
            }
        })
    }

    pub fn connections(&self) -> usize {
        self.shared.connections.load(Ordering::SeqCst)
    }

    /// Noms déclarés par les agents connectés, triés.
    pub fn clients(&self) -> Vec<String> {
        connected_clients(&self.shared)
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

fn connected_clients(shared: &Shared) -> Vec<String> {
    let mut clients: Vec<String> = shared
        .writers
        .lock()
        .map(|writers| {
            writers
                .values()
                .map(|writer| writer.client.clone())
                .collect()
        })
        .unwrap_or_default();
    clients.sort();
    clients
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

fn error_reply(id: Value, code: i64, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

fn relay_reply(
    shared: &Shared,
    connection_id: &str,
    client: &str,
    message: Value,
) -> Option<Value> {
    let request_id = message.get("id").cloned();
    match shared.relay.relay(connection_id, client, message) {
        Ok(reply) => reply,
        Err(_) => request_id.map(|id| error_reply(id, -32603, "See The Future ne répond pas.")),
    }
}

fn serve_connection(stream: Stream, shared: Arc<Shared>) {
    let stream = Arc::new(stream);
    let mut reader = BufReader::new(&*stream);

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
    let writer = Arc::new(ConnectionWriter {
        client: client.clone(),
        stream: Arc::clone(&stream),
        lock: Mutex::new(()),
        inflight: AtomicUsize::new(0),
    });
    if writer.send(&json!({ "ok": true })).is_err() {
        return;
    }

    shared.connections.fetch_add(1, Ordering::SeqCst);
    let _guard = ConnectionGuard(&shared.connections);
    let connection_id = format!("c{}", shared.next_connection.fetch_add(1, Ordering::SeqCst));
    if let Ok(mut writers) = shared.writers.lock() {
        writers.insert(connection_id.clone(), Arc::clone(&writer));
    }
    shared.relay.connections_changed(connected_clients(&shared));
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
                if writer
                    .send(&error_reply(Value::Null, -32700, "JSON invalide"))
                    .is_err()
                {
                    break;
                }
                continue;
            }
        };
        if !message.is_object() {
            if writer
                .send(&error_reply(
                    Value::Null,
                    -32600,
                    "message JSON-RPC 2.0 attendu",
                ))
                .is_err()
            {
                break;
            }
            continue;
        }

        let is_request = message.get("id").is_some() && message.get("method").is_some();
        if !is_request {
            // Notification (annulation…) : relayée tout de suite, dans l'ordre.
            if let Some(reply) = relay_reply(&shared, &connection_id, &client, message) {
                if writer.send(&reply).is_err() {
                    break;
                }
            }
            continue;
        }
        if writer.inflight.fetch_add(1, Ordering::SeqCst) >= MAX_INFLIGHT {
            writer.inflight.fetch_sub(1, Ordering::SeqCst);
            let id = message.get("id").cloned().unwrap_or(Value::Null);
            if writer
                .send(&error_reply(id, -32000, "trop de requêtes simultanées"))
                .is_err()
            {
                break;
            }
            continue;
        }
        let task_shared = Arc::clone(&shared);
        let task_writer = Arc::clone(&writer);
        let task_connection = connection_id.clone();
        let task_client = client.clone();
        let spawned = thread::Builder::new()
            .name("gateway-request".into())
            .spawn(move || {
                if let Some(reply) =
                    relay_reply(&task_shared, &task_connection, &task_client, message)
                {
                    let _ = task_writer.send(&reply);
                }
                task_writer.inflight.fetch_sub(1, Ordering::SeqCst);
            });
        if spawned.is_err() {
            writer.inflight.fetch_sub(1, Ordering::SeqCst);
            applog::write("gateway", "WARN", "requête ignorée : thread indisponible");
        }
    }
    if let Ok(mut writers) = shared.writers.lock() {
        writers.remove(&connection_id);
    }
    shared.relay.connections_changed(connected_clients(&shared));
    shared.relay.disconnect(&connection_id);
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
        assert_eq!(server.clients(), vec!["TestClient".to_string()]);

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

    /// Relais lent : « slow » attend une notification « release » ; il note les
    /// déconnexions.
    struct Slow {
        release: Mutex<bool>,
        released: std::sync::Condvar,
        disconnected: Mutex<Vec<String>>,
    }

    impl Relay for Slow {
        fn relay(
            &self,
            _connection_id: &str,
            _client: &str,
            message: Value,
        ) -> Result<Option<Value>, String> {
            match message.get("method").and_then(Value::as_str) {
                Some("release") => {
                    *self.release.lock().unwrap() = true;
                    self.released.notify_all();
                    Ok(None)
                }
                Some("slow") => {
                    let mut released = self.release.lock().unwrap();
                    while !*released {
                        released = self.released.wait(released).unwrap();
                    }
                    Ok(Some(
                        json!({ "jsonrpc": "2.0", "id": message["id"], "result": "lent" }),
                    ))
                }
                _ => Ok(Some(
                    json!({ "jsonrpc": "2.0", "id": message["id"], "result": "vite" }),
                )),
            }
        }

        fn disconnect(&self, connection_id: &str) {
            self.disconnected
                .lock()
                .unwrap()
                .push(connection_id.to_string());
        }
    }

    fn read(reader: &mut BufReader<Stream>) -> Value {
        serde_json::from_str(&read_limited_line(reader, MAX_LINE).unwrap().unwrap()).unwrap()
    }

    #[test]
    fn slow_requests_do_not_block_the_connection() {
        let name = test_name("concurrent");
        let relay = Arc::new(Slow {
            release: Mutex::new(false),
            released: std::sync::Condvar::new(),
            disconnected: Mutex::new(Vec::new()),
        });
        let server = GatewayServer::start(name.clone(), "secret".into(), relay.clone()).unwrap();
        let (mut reader, _) = connect(&name, "secret");
        write_line(
            reader.get_mut(),
            &json!({ "jsonrpc": "2.0", "id": 1, "method": "slow" }),
        )
        .unwrap();
        write_line(
            reader.get_mut(),
            &json!({ "jsonrpc": "2.0", "id": 2, "method": "fast" }),
        )
        .unwrap();
        assert_eq!(read(&mut reader)["id"], json!(2));

        server.sink()(
            "c1",
            json!({ "jsonrpc": "2.0", "method": "notifications/progress" }),
        );
        assert_eq!(read(&mut reader)["method"], json!("notifications/progress"));

        write_line(
            reader.get_mut(),
            &json!({ "jsonrpc": "2.0", "method": "release" }),
        )
        .unwrap();
        assert_eq!(read(&mut reader)["result"], json!("lent"));

        drop(reader);
        for _ in 0..50 {
            if !relay.disconnected.lock().unwrap().is_empty() {
                break;
            }
            thread::sleep(Duration::from_millis(20));
        }
        assert_eq!(*relay.disconnected.lock().unwrap(), vec!["c1".to_string()]);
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

    #[test]
    fn malformed_handshakes_never_stop_the_server() {
        let name = test_name("fuzz");
        let server = GatewayServer::start(name.clone(), "secret".into(), Arc::new(Echo)).unwrap();
        let oversized = vec![b'a'; MAX_LINE as usize + 10];
        let garbage: Vec<Vec<u8>> = vec![
            b"\n".to_vec(),
            b"pas du json\n".to_vec(),
            b"{\"token\": 3}\n".to_vec(),
            b"{\"token\": \"secret\"}\n".to_vec(),
            b"[\"secret\"]\n".to_vec(),
            b"\xff\xfe\x00\x01\n".to_vec(),
            b"{\"token\": \"secret\", \"client\": {\"a\": 1}}\n".to_vec(),
            oversized,
        ];
        for bytes in garbage {
            if let Ok(mut stream) = Stream::connect(name.borrow()) {
                let _ = stream.write_all(&bytes);
                let mut reader = BufReader::new(stream);
                let mut line = String::new();
                let _ = reader.read_line(&mut line);
                assert!(!line.contains("secret"), "le jeton n'est jamais renvoyé");
            }
        }
        let (_reader, ack) = connect(&name, "secret");
        assert_eq!(
            ack,
            Some(json!({ "ok": true })),
            "le serveur accepte encore"
        );
        drop(server);
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn no_tcp_port_is_listening() {
        let name = test_name("tcp");
        let server = GatewayServer::start(name.clone(), "secret".into(), Arc::new(Echo)).unwrap();
        let (_reader, ack) = connect(&name, "secret");
        assert_eq!(ack, Some(json!({ "ok": true })));

        let own: std::collections::HashSet<String> = std::fs::read_dir("/proc/self/fd")
            .unwrap()
            .filter_map(|entry| std::fs::read_link(entry.ok()?.path()).ok())
            .filter_map(|target| {
                let target = target.to_string_lossy().into_owned();
                target
                    .strip_prefix("socket:[")
                    .and_then(|rest| rest.strip_suffix(']'))
                    .map(str::to_string)
            })
            .collect();
        assert!(!own.is_empty(), "la socket locale est bien ouverte");
        for table in ["/proc/net/tcp", "/proc/net/tcp6"] {
            let Ok(content) = std::fs::read_to_string(table) else {
                continue;
            };
            for line in content.lines().skip(1) {
                let fields: Vec<&str> = line.split_whitespace().collect();
                if fields.len() > 9 && fields[3] == "0A" {
                    assert!(!own.contains(fields[9]), "port TCP en écoute : {line}");
                }
            }
        }
        drop(server);
    }

    #[test]
    fn logs_never_format_the_token() {
        for (file, source) in [
            ("gateway.rs", include_str!("gateway.rs")),
            ("bridge.rs", include_str!("bridge.rs")),
            ("cli.rs", include_str!("cli.rs")),
            ("lib.rs", include_str!("lib.rs")),
        ] {
            let lines: Vec<&str> = source.lines().collect();
            for (index, line) in lines.iter().enumerate() {
                if line.contains("applog::write") || line.contains("eprintln!") {
                    let call = lines[index..(index + 4).min(lines.len())].join(" ");
                    let call = call.split(';').next().unwrap_or_default().to_lowercase();
                    assert!(
                        !call.contains("token") && !call.contains("jeton"),
                        "{file}:{} journalise peut-être le jeton",
                        index + 1
                    );
                }
            }
        }
    }
}
