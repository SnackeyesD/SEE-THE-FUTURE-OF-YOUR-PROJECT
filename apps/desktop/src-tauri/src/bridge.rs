//! Pont `see-the-future mcp` : serveur MCP en stdio lancé par un agent externe,
//! qui relaie chaque message vers l'application ouverte (ADR 0022).
//!
//! Rien d'autre que des messages MCP ne doit sortir sur stdout.

use std::io::{self, BufRead, BufReader, Write};

use interprocess::local_socket::{prelude::*, Stream};
use serde_json::{json, Value};

use crate::{gateway, keychain};

pub const EXIT_OK: i32 = 0;
pub const EXIT_UNAVAILABLE: i32 = 3;
pub const EXIT_REFUSED: i32 = 4;

pub const UNAVAILABLE: &str = "See The Future n'est pas ouvert, ou les agents externes sont \
désactivés. Ouvrez l'application et activez Réglages → Agents externes, puis réessayez.";
pub const REFUSED: &str = "See The Future a refusé la connexion : l'accès a été révoqué. \
Relancez le serveur MCP depuis votre agent.";

pub(crate) enum ConnectError {
    Unavailable,
    Refused,
}

/// Nom du client : `clientInfo` d'`initialize`, ou `_meta` de la requête depuis la
/// révision `2026-07-28` (sans `initialize`).
pub fn client_name(first_message: &str) -> String {
    serde_json::from_str::<Value>(first_message)
        .ok()
        .and_then(|message| {
            [
                "/params/clientInfo/name",
                "/params/_meta/io.modelcontextprotocol~1clientInfo/name",
            ]
            .iter()
            .find_map(|path| message.pointer(path).and_then(Value::as_str))
            .map(str::to_string)
        })
        .unwrap_or_else(|| "agent".to_string())
}

/// Réponse d'erreur MCP pour une requête, ou rien pour une notification.
pub fn error_reply(line: &str, message: &str) -> Option<Value> {
    let request: Value = serde_json::from_str(line).ok()?;
    let id = request.get("id")?.clone();
    request.get("method")?;
    Some(json!({
        "jsonrpc": "2.0",
        "id": id,
        "error": { "code": -32000, "message": message }
    }))
}

fn write_stdout(value: &Value) -> io::Result<()> {
    let mut stdout = io::stdout().lock();
    serde_json::to_writer(&mut stdout, value).map_err(io::Error::other)?;
    stdout.write_all(b"\n")?;
    stdout.flush()
}

pub(crate) fn connect(client: &str) -> Result<BufReader<Stream>, ConnectError> {
    let token = keychain::get_secret(gateway::TOKEN_REFERENCE)
        .ok()
        .flatten()
        .filter(|token| !token.is_empty())
        .ok_or(ConnectError::Unavailable)?;
    let data_dir = gateway::data_dir().ok_or(ConnectError::Unavailable)?;
    let name = gateway::socket_name(&data_dir).map_err(|_| ConnectError::Unavailable)?;
    connect_with(name, &token, client)
}

/// Se connecte à une passerelle précise : sert aussi aux tests.
pub(crate) fn connect_with(
    name: interprocess::local_socket::Name<'_>,
    token: &str,
    client: &str,
) -> Result<BufReader<Stream>, ConnectError> {
    let mut stream = Stream::connect(name).map_err(|_| ConnectError::Unavailable)?;

    let mut handshake = serde_json::to_vec(&json!({ "token": token, "client": client }))
        .map_err(|_| ConnectError::Unavailable)?;
    handshake.push(b'\n');
    stream
        .write_all(&handshake)
        .map_err(|_| ConnectError::Unavailable)?;

    let mut reader = BufReader::new(stream);
    match gateway::read_limited_line(&mut reader, 4096) {
        Ok(Some(line))
            if serde_json::from_str::<Value>(&line).ok() == Some(json!({ "ok": true })) =>
        {
            Ok(reader)
        }
        _ => Err(ConnectError::Refused),
    }
}

/// Répond à chaque requête par `message` jusqu'à la fin de stdin.
fn answer_with_error(first_line: &str, message: &str) {
    let mut line = first_line.to_string();
    let stdin = io::stdin();
    loop {
        if let Some(reply) = error_reply(&line, message) {
            if write_stdout(&reply).is_err() {
                return;
            }
        }
        line.clear();
        match stdin.lock().read_line(&mut line) {
            Ok(0) | Err(_) => return,
            Ok(_) => {}
        }
    }
}

pub fn run_mcp() -> i32 {
    let mut first_line = String::new();
    match io::stdin().lock().read_line(&mut first_line) {
        Ok(0) | Err(_) => return EXIT_OK,
        Ok(_) => {}
    }
    let first_line = first_line.trim_end().to_string();

    let reader = match connect(&client_name(&first_line)) {
        Ok(reader) => reader,
        Err(ConnectError::Unavailable) => {
            eprintln!("[see-the-future] {UNAVAILABLE}");
            answer_with_error(&first_line, UNAVAILABLE);
            return EXIT_UNAVAILABLE;
        }
        Err(ConnectError::Refused) => {
            eprintln!("[see-the-future] {REFUSED}");
            answer_with_error(&first_line, REFUSED);
            return EXIT_REFUSED;
        }
    };

    let stream = std::sync::Arc::new(reader.into_inner());
    let mut sender = &*stream;
    let mut first = first_line.into_bytes();
    first.push(b'\n');
    if sender.write_all(&first).is_err() {
        return EXIT_UNAVAILABLE;
    }

    let writer = std::sync::Arc::clone(&stream);
    std::thread::spawn(move || {
        let mut sender = &*writer;
        let stdin = io::stdin();
        let mut line = String::new();
        loop {
            line.clear();
            match stdin.lock().read_line(&mut line) {
                Ok(0) | Err(_) => std::process::exit(EXIT_OK),
                Ok(_) => {
                    if !line.ends_with('\n') {
                        line.push('\n');
                    }
                    if sender.write_all(line.as_bytes()).is_err() {
                        std::process::exit(EXIT_UNAVAILABLE);
                    }
                }
            }
        }
    });

    let mut responses = BufReader::new(&*stream);
    loop {
        match gateway::read_limited_line(&mut responses, gateway::MAX_LINE) {
            Ok(Some(line)) => {
                let mut stdout = io::stdout().lock();
                if stdout.write_all(line.as_bytes()).is_err()
                    || stdout.write_all(b"\n").is_err()
                    || stdout.flush().is_err()
                {
                    return EXIT_OK;
                }
            }
            _ => {
                eprintln!("[see-the-future] connexion fermée par l'application");
                return EXIT_UNAVAILABLE;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_client_name_from_initialize() {
        let line = r#"{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"clientInfo":{"name":"claude-code"}}}"#;
        assert_eq!(client_name(line), "claude-code");
        assert_eq!(client_name("pas du json"), "agent");
    }

    #[test]
    fn reads_the_client_name_from_stateless_requests() {
        let line = r#"{"jsonrpc":"2.0","id":"server-discover-probe-1","method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"claude-code","title":"Claude Code"}}}}"#;
        assert_eq!(client_name(line), "claude-code");
    }

    #[test]
    fn errors_answer_requests_only() {
        let reply =
            error_reply(r#"{"jsonrpc":"2.0","id":3,"method":"tools/list"}"#, "fermé").unwrap();
        assert_eq!(reply["id"], json!(3));
        assert_eq!(reply["error"]["message"], json!("fermé"));
        assert!(error_reply(
            r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#,
            "x"
        )
        .is_none());
        assert!(error_reply("{}", "x").is_none());
    }
}
