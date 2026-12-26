//! CLI `see` (alias de `see-the-future cli`) : la même passerelle que le
//! serveur MCP, pour les agents et les scripts qui ont un terminal (ADR 0022).
//!
//! Aucune logique métier ici : la CLI lit le catalogue (`tools/list`), type les
//! arguments d'après le schéma de chaque outil et appelle `tools/call` par la
//! socket authentifiée. La sortie JSON est le `structuredContent` de l'outil.

use std::io::{self, BufRead, IsTerminal, Write};

use serde_json::{json, Map, Value};

use crate::bridge::{self, ConnectError};
use crate::gateway;

pub const EXIT_OK: i32 = 0;
pub const EXIT_USAGE: i32 = 2;
pub const EXIT_UNAVAILABLE: i32 = bridge::EXIT_UNAVAILABLE;
pub const EXIT_REFUSED: i32 = bridge::EXIT_REFUSED;
pub const EXIT_ENGINE: i32 = 5;

const CLIENT: &str = "see-cli";

pub struct Command {
    pub words: &'static [&'static str],
    pub tool: &'static str,
    pub positionals: &'static [&'static str],
    pub summary: &'static str,
}

pub const COMMANDS: &[Command] = &[
    Command {
        words: &["projects", "list"],
        tool: "list_projects",
        positionals: &[],
        summary: "List projects",
    },
    Command {
        words: &["project", "show"],
        tool: "get_project",
        positionals: &["projectId"],
        summary: "Brief, assumptions and latest run of a project",
    },
    Command {
        words: &["project", "create"],
        tool: "create_project_from_template",
        positionals: &["templateId"],
        summary: "Propose a project from a template (approved in the app)",
    },
    Command {
        words: &["project", "new"],
        tool: "create_project",
        positionals: &["name"],
        summary: "Propose an empty project, --currency EUR (approved in the app)",
    },
    Command {
        words: &["propose", "brief"],
        tool: "propose_brief",
        positionals: &["projectId"],
        summary: "Propose the brief, as a draft (approved in the app)",
    },
    Command {
        words: &["scenarios", "list"],
        tool: "list_scenarios",
        positionals: &["projectId"],
        summary: "Branches of a project",
    },
    Command {
        words: &["runs", "list"],
        tool: "list_runs",
        positionals: &["projectId"],
        summary: "Final runs (seed, engine version)",
    },
    Command {
        words: &["results"],
        tool: "get_results",
        positionals: &["projectId"],
        summary: "P10/P50/P90 and probabilities of a final run",
    },
    Command {
        words: &["provenance"],
        tool: "get_provenance",
        positionals: &["projectId", "runId", "metric"],
        summary: "Where a figure comes from",
    },
    Command {
        words: &["benchmark"],
        tool: "lookup_benchmark",
        positionals: &["indicator"],
        summary: "Sourced reference value",
    },
    Command {
        words: &["role"],
        tool: "get_role_guide",
        positionals: &["role"],
        summary: "Guide for a role: interviewer, modeler, narrator, client, banker, competitor",
    },
    Command {
        words: &["models", "list"],
        tool: "list_models",
        positionals: &[],
        summary: "Calculation models and expected assumptions",
    },
    Command {
        words: &["templates", "list"],
        tool: "list_templates",
        positionals: &[],
        summary: "Project templates",
    },
    Command {
        words: &["simulate"],
        tool: "run_simulation",
        positionals: &["projectId"],
        summary: "Run a simulation (final by default)",
    },
    Command {
        words: &["compare"],
        tool: "compare_runs",
        positionals: &["projectId", "runIdA", "runIdB"],
        summary: "Compare two final runs",
    },
    Command {
        words: &["goal-seek"],
        tool: "goal_seek",
        positionals: &["projectId"],
        summary: "Value of a lever that reaches a goal",
    },
    Command {
        words: &["sensitivity"],
        tool: "sensitivity",
        positionals: &["projectId"],
        summary: "Sensitivity grid over two assumptions",
    },
    Command {
        words: &["propose", "hypotheses"],
        tool: "propose_hypotheses",
        positionals: &["projectId"],
        summary: "Propose assumptions (approved in the app)",
    },
    Command {
        words: &["propose", "events"],
        tool: "propose_events",
        positionals: &["projectId"],
        summary: "Propose events (approved in the app)",
    },
    Command {
        words: &["propose", "opinions"],
        tool: "propose_opinions",
        positionals: &["projectId"],
        summary: "Save simulated opinions (approved in the app)",
    },
    Command {
        words: &["export"],
        tool: "export_report",
        positionals: &["projectId"],
        summary: "Request the report export (approved in the app)",
    },
];

/// Commande CLI d'un outil du catalogue (test de parité CLI / MCP).
pub fn command_for_tool(tool: &str) -> Option<&'static Command> {
    COMMANDS.iter().find(|command| command.tool == tool)
}

#[derive(Debug, PartialEq)]
pub enum Output {
    Json,
    Text,
}

#[derive(Debug, PartialEq)]
pub enum Action {
    Help(Option<String>),
    Tools,
    Call {
        tool: String,
        positionals: Vec<(String, String)>,
        options: Vec<String>,
    },
}

#[derive(Debug, PartialEq)]
pub struct Invocation {
    pub action: Action,
    pub output: Output,
}

fn usage_line(command: &Command) -> String {
    let positionals: Vec<String> = command
        .positionals
        .iter()
        .map(|name| format!("<{name}>"))
        .collect();
    format!("see {} {}", command.words.join(" "), positionals.join(" "))
        .trim_end()
        .to_string()
}

pub fn general_help() -> String {
    let mut text = String::from(
        "see — drive See The Future from a terminal (the app must be open,\n\
         Settings → External agents enabled).\n\nCommands:\n",
    );
    for command in COMMANDS {
        text.push_str(&format!(
            "  {:<44} {}\n",
            usage_line(command),
            command.summary
        ));
    }
    text.push_str(
        "  see tools                                    Catalog of tools and their options\n\
         \x20 see call <tool> --args '<json>'              Call a tool by name\n\n\
         Options: --option-name value (or --optionName), --args '<json>' to pass everything at once,\n\
         --set key=value (propose hypotheses), \"key:min:max\" objects (lever, axisX, axisY).\n\
         Output: JSON when stdout is not a terminal; force with --json or --text.\n\
         Exit codes: 0 success, 2 usage, 3 app closed or agents disabled,\n\
         4 refused (permission or approval), 5 engine error.\n",
    );
    text
}

/// Analyse la ligne de commande, sans connaissance des schémas.
pub fn parse(args: &[String], stdout_is_terminal: bool) -> Result<Invocation, String> {
    let mut output = if stdout_is_terminal {
        Output::Text
    } else {
        Output::Json
    };
    let mut rest: Vec<String> = Vec::new();
    let mut help = false;
    for arg in args {
        match arg.as_str() {
            "--json" => output = Output::Json,
            "--text" => output = Output::Text,
            "--help" | "-h" => help = true,
            _ => rest.push(arg.clone()),
        }
    }
    let first = rest.first().map(String::as_str);
    if first.is_none() || first == Some("help") {
        let topic = if first == Some("help") {
            rest.get(1..).map(|words| words.join(" "))
        } else {
            None
        };
        return Ok(Invocation {
            action: Action::Help(topic.filter(|topic| !topic.is_empty())),
            output,
        });
    }
    if first == Some("tools") {
        return Ok(Invocation {
            action: if help {
                Action::Help(None)
            } else {
                Action::Tools
            },
            output,
        });
    }
    if first == Some("call") {
        let tool = rest
            .get(1)
            .filter(|tool| !tool.starts_with("--"))
            .ok_or("see call: missing tool name (see `see tools`)")?;
        if help {
            return Ok(Invocation {
                action: Action::Help(Some(tool.clone())),
                output,
            });
        }
        return Ok(Invocation {
            action: Action::Call {
                tool: tool.clone(),
                positionals: Vec::new(),
                options: rest[2..].to_vec(),
            },
            output,
        });
    }
    let command = COMMANDS
        .iter()
        .filter(|command| {
            rest.len() >= command.words.len()
                && command
                    .words
                    .iter()
                    .zip(&rest)
                    .all(|(word, arg)| word == arg)
        })
        .max_by_key(|command| command.words.len())
        .ok_or_else(|| format!("unknown command: {}. See `see help`.", rest.join(" ")))?;
    if help {
        return Ok(Invocation {
            action: Action::Help(Some(command.words.join(" "))),
            output,
        });
    }
    let after = &rest[command.words.len()..];
    let split = after
        .iter()
        .position(|arg| arg.starts_with("--"))
        .unwrap_or(after.len());
    let values = &after[..split];
    if values.len() > command.positionals.len() {
        return Err(format!(
            "too many arguments. Usage: {}",
            usage_line(command)
        ));
    }
    if values.len() < command.positionals.len() {
        return Err(format!(
            "missing argument: <{}>. Usage: {}",
            command.positionals[values.len()],
            usage_line(command)
        ));
    }
    Ok(Invocation {
        action: Action::Call {
            tool: command.tool.to_string(),
            positionals: command
                .positionals
                .iter()
                .zip(values)
                .map(|(name, value)| (name.to_string(), value.clone()))
                .collect(),
            options: after[split..].to_vec(),
        },
        output,
    })
}

fn camel(name: &str) -> String {
    let mut result = String::new();
    let mut upper = false;
    for character in name.chars() {
        if character == '-' || character == '_' {
            upper = true;
        } else if upper {
            result.extend(character.to_uppercase());
            upper = false;
        } else {
            result.push(character);
        }
    }
    result
}

fn kebab(name: &str) -> String {
    let mut result = String::new();
    for character in name.chars() {
        if character.is_uppercase() {
            result.push('-');
            result.extend(character.to_lowercase());
        } else {
            result.push(character);
        }
    }
    result
}

fn property_type(property: &Value) -> &str {
    if let Some(kind) = property.get("type").and_then(Value::as_str) {
        return kind;
    }
    match property
        .get("enum")
        .and_then(Value::as_array)
        .and_then(|values| values.first())
    {
        Some(Value::Number(_)) => "number",
        _ => "string",
    }
}

fn range_object(property: &Value, value: &str) -> Option<Value> {
    let properties = property.get("properties")?;
    if properties.get("key").is_none() || properties.get("minimum").is_none() {
        return None;
    }
    let mut parts = value.rsplitn(3, ':');
    let maximum: f64 = parts.next()?.parse().ok()?;
    let minimum: f64 = parts.next()?.parse().ok()?;
    let key = parts.next()?;
    Some(json!({ "key": key, "minimum": minimum, "maximum": maximum }))
}

fn convert(name: &str, property: &Value, raw: Option<&str>) -> Result<Value, String> {
    let kind = property_type(property);
    let value = match (kind, raw) {
        ("boolean", None) => return Ok(Value::Bool(true)),
        (_, None) => return Err(format!("--{}: missing value", kebab(name))),
        (_, Some(value)) => value,
    };
    let invalid = || {
        format!(
            "--{}: invalid value \"{value}\" ({kind} expected)",
            kebab(name)
        )
    };
    match kind {
        "string" => Ok(Value::String(value.to_string())),
        "integer" => value.parse::<i64>().map(Value::from).map_err(|_| invalid()),
        "number" => value
            .parse::<f64>()
            .ok()
            .and_then(serde_json::Number::from_f64)
            .map(Value::Number)
            .ok_or_else(invalid),
        "boolean" => match value {
            "true" => Ok(Value::Bool(true)),
            "false" => Ok(Value::Bool(false)),
            _ => Err(invalid()),
        },
        "object" => serde_json::from_str::<Value>(value)
            .ok()
            .filter(Value::is_object)
            .or_else(|| range_object(property, value))
            .ok_or_else(|| format!("--{}: JSON object or \"key:min:max\" expected", kebab(name))),
        "array" => Ok(serde_json::from_str::<Value>(value)
            .ok()
            .filter(Value::is_array)
            .unwrap_or_else(|| json!([value]))),
        _ => Err(invalid()),
    }
}

/// Construit les arguments d'un outil à partir de son schéma d'entrée.
pub fn build_arguments(
    schema: &Value,
    positionals: &[(String, String)],
    options: &[String],
) -> Result<Map<String, Value>, String> {
    let empty = Map::new();
    let properties = schema
        .get("properties")
        .and_then(Value::as_object)
        .unwrap_or(&empty);
    let mut arguments = Map::new();
    for (name, value) in positionals {
        let property = properties
            .get(name)
            .ok_or_else(|| format!("unknown argument: {name}"))?;
        arguments.insert(name.clone(), convert(name, property, Some(value))?);
    }
    let mut index = 0;
    while index < options.len() {
        let token = &options[index];
        let Some(flag) = token.strip_prefix("--") else {
            return Err(format!(
                "unexpected argument: {token} (options are written --name value)"
            ));
        };
        let (flag, inline) = match flag.split_once('=') {
            Some((flag, value)) => (flag, Some(value.to_string())),
            None => (flag, None),
        };
        let name = camel(flag);
        let next_value = || {
            options
                .get(index + 1)
                .filter(|value| !value.starts_with("--"))
                .cloned()
        };
        if name == "args" {
            let value = inline
                .or_else(next_value)
                .ok_or("--args: JSON object expected")?;
            index += if token.contains('=') { 1 } else { 2 };
            let Ok(Value::Object(extra)) = serde_json::from_str::<Value>(&value) else {
                return Err("--args: JSON object expected".into());
            };
            arguments.extend(extra);
            continue;
        }
        if name == "set" && properties.contains_key("changes") {
            let value = inline
                .or_else(next_value)
                .ok_or("--set: key=value expected")?;
            index += if token.contains('=') { 1 } else { 2 };
            let (key, number) = value.split_once('=').ok_or("--set: key=value expected")?;
            let number: f64 = number
                .parse()
                .map_err(|_| format!("--set {key}: number expected"))?;
            let changes = arguments.entry("changes").or_insert_with(|| json!({}));
            changes[key] = json!({ "value": number });
            continue;
        }
        let property = properties.get(&name).ok_or_else(|| {
            let mut known: Vec<String> = properties
                .keys()
                .map(|key| format!("--{}", kebab(key)))
                .collect();
            known.sort();
            format!("unknown option: --{flag}. Options: {}", known.join(", "))
        })?;
        let raw = match inline {
            Some(value) => {
                index += 1;
                Some(value)
            }
            None if property_type(property) == "boolean" => {
                let explicit = options
                    .get(index + 1)
                    .filter(|value| *value == "true" || *value == "false")
                    .cloned();
                index += if explicit.is_some() { 2 } else { 1 };
                explicit
            }
            None => {
                let value = next_value();
                index += if value.is_some() { 2 } else { 1 };
                value
            }
        };
        let value = convert(&name, property, raw.as_deref())?;
        match (arguments.get_mut(&name), value) {
            (Some(Value::Array(existing)), Value::Array(more))
                if property_type(property) == "array" =>
            {
                existing.extend(more)
            }
            (_, value) => {
                arguments.insert(name, value);
            }
        }
    }
    let missing: Vec<String> = schema
        .get("required")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .filter(|name| !arguments.contains_key(*name))
        .map(|name| format!("--{}", kebab(name)))
        .collect();
    if !missing.is_empty() {
        return Err(format!("missing required option: {}", missing.join(", ")));
    }
    Ok(arguments)
}

/// Code de sortie d'un résultat d'outil en erreur.
pub fn exit_for_error(code: &str) -> i32 {
    match code {
        "denied" | "refused" => EXIT_REFUSED,
        "invalid_arguments" => EXIT_USAGE,
        _ => EXIT_ENGINE,
    }
}

/// Connexion lisible ligne à ligne et inscriptible (lecture tamponnée).
pub struct Duplex<S: io::Read + Write>(pub io::BufReader<S>);

impl<S: io::Read + Write> io::Read for Duplex<S> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.0.read(buf)
    }
}

impl<S: io::Read + Write> BufRead for Duplex<S> {
    fn fill_buf(&mut self) -> io::Result<&[u8]> {
        self.0.fill_buf()
    }

    fn consume(&mut self, amount: usize) {
        self.0.consume(amount)
    }
}

impl<S: io::Read + Write> Write for Duplex<S> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.0.get_mut().write(buf)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.0.get_mut().flush()
    }
}

/// Session MCP minimale au-dessus d'une connexion authentifiée.
pub struct Session<S: BufRead + Write> {
    stream: S,
    next_id: u64,
}

impl<S: BufRead + Write> Session<S> {
    pub fn new(stream: S) -> Self {
        Self { stream, next_id: 1 }
    }

    /// Envoie une requête et renvoie sa réponse ; `on_progress` reçoit les
    /// notifications de progression qui la précèdent.
    pub fn request(
        &mut self,
        method: &str,
        params: Value,
        on_progress: &mut dyn FnMut(&Value),
    ) -> Result<Value, i32> {
        let id = self.next_id;
        self.next_id += 1;
        let mut line = serde_json::to_vec(
            &json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params }),
        )
        .map_err(|_| EXIT_ENGINE)?;
        line.push(b'\n');
        self.stream.write_all(&line).map_err(|_| EXIT_UNAVAILABLE)?;
        self.stream.flush().map_err(|_| EXIT_UNAVAILABLE)?;
        loop {
            let Ok(Some(reply)) = gateway::read_limited_line(&mut self.stream, gateway::MAX_LINE)
            else {
                return Err(EXIT_UNAVAILABLE);
            };
            let Ok(message) = serde_json::from_str::<Value>(&reply) else {
                continue;
            };
            if message.get("id") == Some(&json!(id)) {
                return Ok(message);
            }
            if message.get("method").and_then(Value::as_str) == Some("notifications/progress") {
                on_progress(&message["params"]);
            }
        }
    }
}

fn tool_catalog<S: BufRead + Write>(
    session: &mut Session<S>,
    err: &mut dyn Write,
) -> Result<Vec<Value>, i32> {
    let reply = session.request("tools/list", json!({}), &mut |_| {})?;
    if let Some(error) = reply.get("error") {
        let _ = writeln!(
            err,
            "see: {}",
            error["message"].as_str().unwrap_or("gateway unavailable")
        );
        return Err(EXIT_UNAVAILABLE);
    }
    Ok(reply["result"]["tools"]
        .as_array()
        .cloned()
        .unwrap_or_default())
}

fn describe_tool(tool: &Value) -> String {
    let name = tool["name"].as_str().unwrap_or_default();
    let usage = command_for_tool(name)
        .map(usage_line)
        .unwrap_or_else(|| format!("see call {name}"));
    let mut text = format!(
        "{usage}\n  {}\n",
        tool["description"].as_str().unwrap_or_default()
    );
    let required: Vec<&str> = tool["inputSchema"]["required"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect();
    if let Some(properties) = tool["inputSchema"]["properties"].as_object() {
        for (key, property) in properties {
            let marker = if required.contains(&key.as_str()) {
                " (requis)"
            } else {
                ""
            };
            let detail = property
                .get("description")
                .and_then(Value::as_str)
                .unwrap_or_default();
            text.push_str(&format!(
                "    --{:<18} {}{marker} {detail}\n",
                kebab(key),
                property_type(property)
            ));
        }
    }
    text
}

/// Exécute une invocation sur une session ; renvoie le code de sortie.
pub fn execute<S: BufRead + Write>(
    session: &mut Session<S>,
    invocation: &Invocation,
    out: &mut dyn Write,
    err: &mut dyn Write,
    show_progress: bool,
) -> i32 {
    let catalog = match tool_catalog(session, err) {
        Ok(catalog) => catalog,
        Err(code) => return code,
    };
    let find = |name: &str| catalog.iter().find(|tool| tool["name"] == name).cloned();
    match &invocation.action {
        Action::Help(topic) => {
            let tool = topic.as_deref().and_then(|topic| {
                COMMANDS
                    .iter()
                    .find(|command| command.words.join(" ") == topic)
                    .map(|command| command.tool)
                    .or(Some(topic))
            });
            match tool.and_then(find) {
                Some(tool) => {
                    let _ = write!(out, "{}", describe_tool(&tool));
                }
                None => {
                    let _ = write!(out, "{}", general_help());
                }
            }
            EXIT_OK
        }
        Action::Tools => {
            if invocation.output == Output::Json {
                let _ = writeln!(
                    out,
                    "{}",
                    serde_json::to_string_pretty(&catalog).unwrap_or_default()
                );
            } else {
                for tool in &catalog {
                    let _ = writeln!(out, "{}", describe_tool(tool));
                }
            }
            EXIT_OK
        }
        Action::Call {
            tool,
            positionals,
            options,
        } => {
            let Some(described) = find(tool) else {
                let _ = writeln!(err, "see: unknown tool \"{tool}\". See `see tools`.");
                return EXIT_USAGE;
            };
            let arguments = match build_arguments(&described["inputSchema"], positionals, options) {
                Ok(arguments) => arguments,
                Err(message) => {
                    let _ = writeln!(err, "see: {message}");
                    return EXIT_USAGE;
                }
            };
            let params = json!({ "name": tool, "arguments": arguments, "_meta": { "progressToken": "see" } });
            let mut progress = |params: &Value| {
                if show_progress {
                    let message = params["message"].as_str().unwrap_or("calcul");
                    let percent = match (params["progress"].as_f64(), params["total"].as_f64()) {
                        (Some(done), Some(total)) if total > 0.0 => {
                            format!(" {:.0}%", done / total * 100.0)
                        }
                        _ => String::new(),
                    };
                    let _ = write!(err, "\r{message}{percent}   ");
                    let _ = err.flush();
                }
            };
            let reply = match session.request("tools/call", params, &mut progress) {
                Ok(reply) => reply,
                Err(code) => {
                    let _ = writeln!(err, "see: connection closed by the app");
                    return code;
                }
            };
            if show_progress {
                let _ = write!(err, "\r");
            }
            render(&reply, &invocation.output, out, err)
        }
    }
}

fn render(reply: &Value, output: &Output, out: &mut dyn Write, err: &mut dyn Write) -> i32 {
    if let Some(error) = reply.get("error") {
        let _ = writeln!(
            err,
            "see: {}",
            error["message"].as_str().unwrap_or("gateway error")
        );
        return if error["code"] == json!(-32000) {
            EXIT_UNAVAILABLE
        } else {
            EXIT_ENGINE
        };
    }
    let result = &reply["result"];
    let text = result["content"][0]["text"].as_str().unwrap_or_default();
    if result["isError"] == json!(true) {
        let code = result["structuredContent"]["error"]["code"]
            .as_str()
            .unwrap_or("tool_error");
        let _ = writeln!(err, "see: {text}");
        return exit_for_error(code);
    }
    match output {
        Output::Json => {
            let _ = writeln!(
                out,
                "{}",
                serde_json::to_string_pretty(&result["structuredContent"]).unwrap_or_default()
            );
        }
        Output::Text => {
            let _ = writeln!(out, "{text}");
        }
    }
    EXIT_OK
}

/// `SKILL.md` livré avec l'application (format ouvert Agent Skills).
pub const SKILL: &str = include_str!("../../../../skills/see-the-future/SKILL.md");

/// Lien `see` dans un dossier de l'utilisateur, sans élévation de droits.
pub mod install {
    use std::path::{Path, PathBuf};

    use serde_json::{json, Value};

    #[cfg(unix)]
    pub fn link_path(home: &Path) -> PathBuf {
        home.join(".local").join("bin").join("see")
    }

    #[cfg(windows)]
    pub fn link_path(local_data: &Path) -> PathBuf {
        local_data.join("SeeTheFuture").join("bin").join("see.cmd")
    }

    fn base_dir() -> Option<PathBuf> {
        #[cfg(unix)]
        return dirs::home_dir();
        #[cfg(windows)]
        return dirs::data_local_dir();
    }

    fn on_path(dir: &Path) -> bool {
        std::env::var_os("PATH")
            .map(|paths| std::env::split_paths(&paths).any(|entry| entry == dir))
            .unwrap_or(false)
    }

    /// Vrai si `link` est le lien que l'application a créé vers `exe`.
    pub fn is_ours(link: &Path, exe: &Path) -> bool {
        #[cfg(unix)]
        return std::fs::read_link(link).is_ok_and(|target| target == exe);
        #[cfg(windows)]
        return std::fs::read_to_string(link).is_ok_and(|content| content == launcher(exe));
    }

    #[cfg(windows)]
    fn launcher(exe: &Path) -> String {
        format!("@echo off\r\n\"{}\" cli %*\r\n", exe.display())
    }

    pub fn status_at(link: &Path, exe: &Path) -> Value {
        let dir = link.parent().map(Path::to_path_buf).unwrap_or_default();
        json!({
            "path": link.to_string_lossy(),
            "directory": dir.to_string_lossy(),
            "installed": is_ours(link, exe),
            "occupied": link.symlink_metadata().is_ok() && !is_ours(link, exe),
            "onPath": on_path(&dir),
        })
    }

    /// Crée le lien ; ne remplace jamais un fichier qui n'est pas le sien.
    pub fn install_at(link: &Path, exe: &Path) -> Result<Value, String> {
        if link.symlink_metadata().is_ok() {
            if !is_ours(link, exe) {
                return Err(format!(
                    "{} existe déjà et n'appartient pas à See The Future : rien n'a été modifié",
                    link.display()
                ));
            }
            std::fs::remove_file(link).map_err(|error| error.to_string())?;
        }
        let dir = link.parent().ok_or("dossier d'installation introuvable")?;
        std::fs::create_dir_all(dir).map_err(|error| error.to_string())?;
        #[cfg(unix)]
        std::os::unix::fs::symlink(exe, link).map_err(|error| error.to_string())?;
        #[cfg(windows)]
        std::fs::write(link, launcher(exe)).map_err(|error| error.to_string())?;
        Ok(status_at(link, exe))
    }

    pub fn uninstall_at(link: &Path, exe: &Path) -> Result<Value, String> {
        if is_ours(link, exe) {
            std::fs::remove_file(link).map_err(|error| error.to_string())?;
        }
        Ok(status_at(link, exe))
    }

    pub fn paths() -> Result<(PathBuf, PathBuf), String> {
        let exe = std::env::current_exe().map_err(|error| error.to_string())?;
        let base = base_dir().ok_or("dossier personnel introuvable")?;
        Ok((link_path(&base), exe))
    }
}

#[cfg(windows)]
pub fn attach_parent_console() {
    #[link(name = "kernel32")]
    extern "system" {
        fn AttachConsole(process_id: u32) -> i32;
    }
    // SAFETY: appel Win32 sans pointeur ; échoue sans effet si aucune console parente.
    unsafe {
        AttachConsole(u32::MAX);
    }
}

pub fn run(args: &[String]) -> i32 {
    #[cfg(windows)]
    attach_parent_console();
    let stdout = io::stdout();
    let stderr = io::stderr();
    let invocation = match parse(args, stdout.is_terminal()) {
        Ok(invocation) => invocation,
        Err(message) => {
            eprintln!("see: {message}");
            return EXIT_USAGE;
        }
    };
    if invocation.action == Action::Help(None) {
        print!("{}", general_help());
        return EXIT_OK;
    }
    let reader = match bridge::connect(CLIENT) {
        Ok(reader) => reader,
        Err(ConnectError::Unavailable) => {
            eprintln!("see: {}", bridge::UNAVAILABLE);
            return EXIT_UNAVAILABLE;
        }
        Err(ConnectError::Refused) => {
            eprintln!("see: {}", bridge::REFUSED);
            return EXIT_REFUSED;
        }
    };
    let show_progress = stderr.is_terminal();
    let mut session = Session::new(Duplex(reader));
    execute(
        &mut session,
        &invocation,
        &mut stdout.lock(),
        &mut stderr.lock(),
        show_progress,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(line: &str) -> Vec<String> {
        line.split_whitespace().map(str::to_string).collect()
    }

    fn goal_seek_schema() -> Value {
        json!({
            "type": "object",
            "required": ["projectId", "metric", "comparator", "target", "lever"],
            "properties": {
                "projectId": { "type": "string" },
                "metric": { "enum": ["profit_p50", "loss_probability"] },
                "comparator": { "enum": [">=", "<="] },
                "target": { "type": "number" },
                "lever": { "type": "object", "properties": {
                    "key": { "type": "string" }, "minimum": { "type": "number" }, "maximum": { "type": "number" } } },
                "maxEvaluations": { "type": "integer" }
            }
        })
    }

    #[test]
    fn parses_commands_positionals_and_output_mode() {
        let invocation = parse(&args("compare p1 r1 r2 --json"), true).unwrap();
        assert_eq!(invocation.output, Output::Json);
        assert_eq!(
            invocation.action,
            Action::Call {
                tool: "compare_runs".into(),
                positionals: vec![
                    ("projectId".into(), "p1".into()),
                    ("runIdA".into(), "r1".into()),
                    ("runIdB".into(), "r2".into())
                ],
                options: vec![],
            }
        );
        assert_eq!(
            parse(&args("projects list"), false).unwrap().output,
            Output::Json
        );
        assert_eq!(
            parse(&args("projects list"), true).unwrap().output,
            Output::Text
        );
        assert_eq!(parse(&[], true).unwrap().action, Action::Help(None));
        assert_eq!(
            parse(&args("simulate --help"), true).unwrap().action,
            Action::Help(Some("simulate".into()))
        );
    }

    #[test]
    fn usage_errors_are_explicit() {
        assert!(parse(&args("frobnicate"), true)
            .unwrap_err()
            .contains("unknown command"));
        assert!(parse(&args("compare p1 r1"), true)
            .unwrap_err()
            .contains("<runIdB>"));
        assert!(parse(&args("project show a b"), true)
            .unwrap_err()
            .contains("too many arguments"));
    }

    #[test]
    fn arguments_are_typed_from_the_schema() {
        let positionals = vec![("projectId".to_string(), "42".to_string())];
        let arguments = build_arguments(
            &goal_seek_schema(),
            &positionals,
            &args("--metric profit_p50 --comparator >= --target 0 --lever unit_price:15:25 --max-evaluations=30"),
        )
        .unwrap();
        assert_eq!(
            Value::Object(arguments),
            json!({
                "projectId": "42",
                "metric": "profit_p50",
                "comparator": ">=",
                "target": 0.0,
                "lever": { "key": "unit_price", "minimum": 15.0, "maximum": 25.0 },
                "maxEvaluations": 30
            })
        );
    }

    #[test]
    fn schema_errors_name_the_option() {
        let schema = goal_seek_schema();
        let positionals = vec![("projectId".to_string(), "p".to_string())];
        assert!(build_arguments(&schema, &positionals, &args("--bogus 1"))
            .unwrap_err()
            .contains("--max-evaluations"));
        assert!(
            build_arguments(&schema, &positionals, &args("--target abc"))
                .unwrap_err()
                .contains("number expected")
        );
        assert!(
            build_arguments(&schema, &positionals, &args("--metric profit_p50"))
                .unwrap_err()
                .contains("--comparator")
        );
    }

    #[test]
    fn set_args_booleans_and_arrays() {
        let schema = json!({ "properties": {
            "projectId": { "type": "string" },
            "changes": { "type": "object" },
            "includeArchived": { "type": "boolean" },
            "remove": { "type": "array" }
        }});
        let arguments = build_arguments(
            &schema,
            &[],
            &args("--project-id p --set unit_price=22 --set unit_cost=9.5 --include-archived --remove a --remove b"),
        )
        .unwrap();
        assert_eq!(
            Value::Object(arguments),
            json!({
                "projectId": "p",
                "changes": { "unit_price": { "value": 22.0 }, "unit_cost": { "value": 9.5 } },
                "includeArchived": true,
                "remove": ["a", "b"]
            })
        );
        let from_json = build_arguments(
            &schema,
            &[],
            &[
                "--args".into(),
                r#"{"projectId":"x","remove":["c"]}"#.into(),
            ],
        )
        .unwrap();
        assert_eq!(from_json["remove"], json!(["c"]));
    }

    #[test]
    fn error_codes_map_to_exit_codes() {
        assert_eq!(exit_for_error("denied"), EXIT_REFUSED);
        assert_eq!(exit_for_error("refused"), EXIT_REFUSED);
        assert_eq!(exit_for_error("invalid_arguments"), EXIT_USAGE);
        assert_eq!(exit_for_error("internal"), EXIT_ENGINE);
    }

    #[test]
    fn install_never_replaces_a_foreign_file() {
        let dir = std::env::temp_dir().join(format!("see-cli-install-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let exe = dir.join("app").join("see-the-future");
        std::fs::create_dir_all(exe.parent().unwrap()).unwrap();
        std::fs::write(&exe, "binaire").unwrap();
        let link = install::link_path(&dir.join("home"));

        let status = install::install_at(&link, &exe).unwrap();
        assert_eq!(status["installed"], json!(true));
        assert!(
            install::install_at(&link, &exe).is_ok(),
            "réinstallation idempotente"
        );
        assert_eq!(
            install::uninstall_at(&link, &exe).unwrap()["installed"],
            json!(false)
        );
        assert!(!link.exists());

        std::fs::write(&link, "autre outil").unwrap();
        assert!(install::install_at(&link, &exe).is_err());
        assert_eq!(std::fs::read_to_string(&link).unwrap(), "autre outil");
        assert_eq!(install::status_at(&link, &exe)["occupied"], json!(true));
        install::uninstall_at(&link, &exe).unwrap();
        assert!(link.exists(), "un fichier étranger n'est jamais supprimé");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn skill_is_bundled() {
        let skill = SKILL.replace("\r\n", "\n");
        assert!(skill.starts_with("---\nname: see-the-future"));
        assert!(SKILL.contains("see compare"));
    }

    #[test]
    fn every_command_targets_a_distinct_tool() {
        let mut tools: Vec<&str> = COMMANDS.iter().map(|command| command.tool).collect();
        tools.sort();
        tools.dedup();
        assert_eq!(tools.len(), COMMANDS.len());
    }
}
