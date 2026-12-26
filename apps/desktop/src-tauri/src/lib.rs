mod applog;
mod bridge;
mod cli;
mod gateway;
mod keychain;
mod mcpb;
mod sidecar;

use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use sidecar::{IpcError, SidecarHandle, SidecarManager, SidecarStatus};
use tauri::{Emitter, Manager};

static SHUTTING_DOWN: AtomicBool = AtomicBool::new(false);

type ManagerState<'a> = tauri::State<'a, Mutex<SidecarManager>>;

/// Le verrou du manager ne protège que la copie du handle : il n'est jamais
/// tenu pendant l'attente d'une réponse du sidecar.
fn sidecar_handle(state: &ManagerState<'_>) -> Result<Arc<SidecarHandle>, IpcError> {
    Ok(state
        .lock()
        .map_err(|error| IpcError::shell("internal", error.to_string()))?
        .handle())
}

/// Exécute un travail bloquant (attente du sidecar, trousseau) hors du thread
/// principal : une commande Tauri synchrone y tournerait et figerait la
/// fenêtre pendant toute la durée d'un appel IA.
async fn off_main_thread<T, F>(job: F) -> Result<T, IpcError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, IpcError> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(job)
        .await
        .map_err(|error| IpcError::shell("internal", format!("tâche interrompue: {error}")))?
}

fn keychain_error(message: String) -> IpcError {
    IpcError::shell("keychain", message)
}

async fn sidecar_request(
    state: &ManagerState<'_>,
    method: impl Into<String>,
    params: Value,
) -> Result<Value, IpcError> {
    let handle = sidecar_handle(state)?;
    let method = method.into();
    off_main_thread(move || handle.request(&method, params)).await
}

/// Variante qui lit la clé API dans le trousseau avant l'appel, sur le même
/// thread de travail.
async fn sidecar_request_with_key(
    state: &ManagerState<'_>,
    method: &'static str,
    params: Value,
) -> Result<Value, IpcError> {
    let handle = sidecar_handle(state)?;
    off_main_thread(move || handle.request(method, inject_api_key(params)?)).await
}

const CRASH_WINDOW: Duration = Duration::from_secs(60);
const MAX_RESTARTS_PER_WINDOW: usize = 5;

/// Fenêtre glissante des redémarrages : au-delà du seuil, la supervision
/// s'arrête au lieu de relancer en boucle un sidecar qui plante au démarrage.
struct RestartBudget {
    restarts: VecDeque<Instant>,
}

impl RestartBudget {
    fn new() -> Self {
        Self {
            restarts: VecDeque::new(),
        }
    }

    fn allow(&mut self, now: Instant) -> bool {
        while self
            .restarts
            .front()
            .is_some_and(|at| now.duration_since(*at) > CRASH_WINDOW)
        {
            self.restarts.pop_front();
        }
        if self.restarts.len() >= MAX_RESTARTS_PER_WINDOW {
            return false;
        }
        self.restarts.push_back(now);
        true
    }
}

fn start_supervisor(app: tauri::AppHandle) {
    let sidecar = match app.state::<Mutex<SidecarManager>>().lock() {
        Ok(manager) => manager.handle(),
        Err(error) => {
            applog::write(
                "shell",
                "ERROR",
                &format!("supervision indisponible: {error}"),
            );
            return;
        }
    };
    std::thread::spawn(move || {
        let mut budget = RestartBudget::new();
        loop {
            std::thread::sleep(Duration::from_secs(2));
            if SHUTTING_DOWN.load(Ordering::SeqCst) {
                break;
            }
            if !sidecar.supervision_enabled() || sidecar.status().running {
                continue;
            }
            if !budget.allow(Instant::now()) {
                sidecar.set_supervision(false);
                sidecar.report_failure(
                    "le moteur local s'arrête en boucle ; redémarrage automatique suspendu",
                );
                continue;
            }
            applog::write("shell", "WARN", "sidecar arrêté : redémarrage automatique");
            if let Err(error) = sidecar.ensure_running() {
                applog::write(
                    "shell",
                    "ERROR",
                    &format!("redémarrage automatique impossible: {error}"),
                );
            }
        }
    });
}

#[tauri::command]
async fn sidecar_status(state: ManagerState<'_>) -> Result<SidecarStatus, IpcError> {
    let handle = sidecar_handle(&state)?;
    off_main_thread(move || Ok(handle.status())).await
}

#[tauri::command]
async fn sidecar_health(state: ManagerState<'_>) -> Result<Value, IpcError> {
    sidecar_request(&state, "health", json!({})).await
}

#[tauri::command]
async fn sidecar_ping(state: ManagerState<'_>, echo: Option<String>) -> Result<Value, IpcError> {
    let params = match echo {
        Some(echo) => json!({ "echo": echo }),
        None => json!({}),
    };
    sidecar_request(&state, "ping", params).await
}

fn inject_api_key(params: Value) -> Result<Value, IpcError> {
    let reference = params
        .get("profile")
        .and_then(|profile| profile.get("keychainRef"))
        .and_then(Value::as_str);
    let key = match reference {
        Some(reference) if !reference.is_empty() => keychain::get_secret(reference)
            .map_err(keychain_error)?
            .ok_or_else(|| IpcError::shell("api_key_missing", "clé API absente du trousseau"))?,
        _ => return Ok(params),
    };
    let mut object = params
        .as_object()
        .cloned()
        .ok_or_else(|| IpcError::shell("invalid_params", "paramètres fournisseur invalides"))?;
    object.insert("apiKey".into(), Value::String(key));
    Ok(Value::Object(object))
}

const AGENT_METHODS: &[&str] = &[
    "agent.state",
    "agent.start",
    "agent.reset",
    "agent.cancel",
    "agent.permission.list",
    "agent.permission.set",
    "agent.permission.delete",
    "agent.trace",
    "agent.trace.export",
    "agent.tools",
];

const PROVIDER_METHODS: &[&str] = &[
    "provider.catalog",
    "provider.profile.list",
    "provider.profile.save",
    "provider.role.list",
    "provider.role.set",
    "provider.role.delete",
    "provider.usage",
    "provider.budget.get",
    "provider.budget.set",
    "provider.budget.delete",
];

const SANDBOX_METHODS: &[&str] = &[
    "sandbox.analyze",
    "sandbox.audit.record",
    "sandbox.audit.list",
    "sandbox.audit.export",
];

const BENCHMARK_METHODS: &[&str] = &[
    "benchmark.lookup",
    "benchmark.pack.list",
    "benchmark.pack.import",
];

const PROJECT_CALL_METHODS: &[&str] = &[
    "project.scenario.list",
    "project.scenario.get",
    "project.scenario.rename",
    "project.scenario.archive",
    "project.scenario.unarchive",
    "project.run.list",
    "project.run.pin",
    "project.run.compare",
    "project.version.create",
    "project.version.list",
    "project.version.restore",
    "project.version.delete",
    "project.opinion.delete",
];

async fn allowed_call(
    state: &ManagerState<'_>,
    allowed: &[&str],
    family: &str,
    method: String,
    params: Value,
) -> Result<Value, IpcError> {
    if !allowed.contains(&method.as_str()) {
        return Err(IpcError::shell(
            "method_not_allowed",
            format!("méthode {family} non autorisée: {method}"),
        ));
    }
    sidecar_request(state, method, params).await
}

#[tauri::command]
async fn project_list(
    state: ManagerState<'_>,
    include_archived: Option<bool>,
) -> Result<Value, IpcError> {
    sidecar_request(
        &state,
        "project.list",
        json!({ "includeArchived": include_archived.unwrap_or(false) }),
    )
    .await
}

#[tauri::command]
async fn project_create(
    state: ManagerState<'_>,
    name: String,
    description: Option<String>,
    currency: String,
) -> Result<Value, IpcError> {
    sidecar_request(
        &state,
        "project.create",
        json!({
            "name": name,
            "description": description.unwrap_or_default(),
            "currency": currency,
        }),
    )
    .await
}

#[tauri::command]
async fn project_create_from_template(
    state: ManagerState<'_>,
    template_id: String,
    name: Option<String>,
    currency: Option<String>,
) -> Result<Value, IpcError> {
    let mut params = json!({ "templateId": template_id });
    if let Some(name) = name {
        params["name"] = json!(name);
    }
    if let Some(currency) = currency {
        params["currency"] = json!(currency);
    }
    sidecar_request(&state, "project.createFromTemplate", params).await
}

#[tauri::command]
async fn template_list(state: ManagerState<'_>) -> Result<Value, IpcError> {
    sidecar_request(&state, "template.list", json!({})).await
}

#[tauri::command]
async fn report_build(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "report.build", params).await
}

#[tauri::command]
async fn gateway_approval_respond(
    state: ManagerState<'_>,
    params: Value,
) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.approval.respond", params).await
}

#[tauri::command]
async fn gateway_approval_pending(state: ManagerState<'_>) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.approval.pending", json!({})).await
}

#[tauri::command]
async fn app_set_language(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "app.setLanguage", params).await
}

#[tauri::command]
async fn gateway_journey_list(state: ManagerState<'_>) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.journey.list", json!({})).await
}

#[tauri::command]
async fn gateway_journey_stop(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.journey.stop", params).await
}

#[tauri::command]
async fn gateway_permission_list(state: ManagerState<'_>) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.permission.list", json!({})).await
}

#[tauri::command]
async fn gateway_permission_revoke(
    state: ManagerState<'_>,
    params: Value,
) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.permission.revoke", params).await
}

#[tauri::command]
async fn gateway_permission_set(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.permission.set", params).await
}

#[tauri::command]
async fn gateway_permission_reset(state: ManagerState<'_>) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.permission.reset", json!({})).await
}

#[tauri::command]
async fn gateway_tools(state: ManagerState<'_>) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.tools", json!({})).await
}

#[tauri::command]
async fn gateway_journal_list(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.journal.list", params).await
}

#[tauri::command]
async fn gateway_journal_clear(state: ManagerState<'_>) -> Result<Value, IpcError> {
    sidecar_request(&state, "gateway.journal.clear", json!({})).await
}

#[tauri::command]
async fn report_build_pdf(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "report.buildPdf", params).await
}

#[tauri::command]
async fn report_build_office(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "report.buildOffice", params).await
}

#[tauri::command]
async fn project_data(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "project.data", params).await
}

#[tauri::command]
async fn project_brief_save(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "project.brief.save", params).await
}

#[tauri::command]
async fn project_scenario_save(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "project.scenario.save", params).await
}

#[tauri::command]
async fn project_scenario_branch(
    state: ManagerState<'_>,
    params: Value,
) -> Result<Value, IpcError> {
    sidecar_request(&state, "project.scenario.branch", params).await
}

#[tauri::command]
async fn project_simulate(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "project.simulate", params).await
}

/// Passerelle explicite pour les méthodes de gestion de branches et versions.
/// Seules les méthodes listées sont joignables : le shell n'expose pas le
/// dispatcher JSON-RPC complet à l'interface.
#[tauri::command]
async fn project_call(
    state: ManagerState<'_>,
    method: String,
    params: Value,
) -> Result<Value, IpcError> {
    allowed_call(&state, PROJECT_CALL_METHODS, "projet", method, params).await
}

#[tauri::command]
async fn simulation_start(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "simulation.start", params).await
}

#[tauri::command]
async fn simulation_cancel(
    state: ManagerState<'_>,
    run_id: Option<String>,
    job_id: Option<String>,
) -> Result<Value, IpcError> {
    let mut params = json!({});
    if let Some(run_id) = run_id {
        params["runId"] = Value::String(run_id);
    }
    if let Some(job_id) = job_id {
        params["jobId"] = Value::String(job_id);
    }
    sidecar_request(&state, "simulation.cancel", params).await
}

#[tauri::command]
async fn simulation_surface(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "simulation.surface", params).await
}

#[tauri::command]
async fn simulation_goalseek(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "simulation.goalseek", params).await
}

#[tauri::command]
async fn simulation_trajectories(
    state: ManagerState<'_>,
    params: Value,
) -> Result<Value, IpcError> {
    sidecar_request(&state, "simulation.trajectories", params).await
}

#[tauri::command]
async fn simulation_run_params(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "simulation.run_params", params).await
}

#[tauri::command]
async fn simulation_provenance(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "simulation.provenance", params).await
}

#[tauri::command]
async fn simulation_explain(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request_with_key(&state, "simulation.explain", params).await
}

#[tauri::command]
async fn model_propose(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request_with_key(&state, "model.propose", params).await
}

#[tauri::command]
async fn provider_call(
    state: ManagerState<'_>,
    method: String,
    params: Value,
) -> Result<Value, IpcError> {
    allowed_call(&state, PROVIDER_METHODS, "fournisseur", method, params).await
}

#[tauri::command]
async fn agent_call(
    state: ManagerState<'_>,
    method: String,
    params: Value,
) -> Result<Value, IpcError> {
    allowed_call(&state, AGENT_METHODS, "agent", method, params).await
}

fn run_agent_turn(handle: &SidecarHandle, params: Value) -> Result<Value, IpcError> {
    let project_id = params
        .get("projectId")
        .and_then(Value::as_str)
        .ok_or_else(|| IpcError::shell("invalid_params", "projectId manquant"))?;
    let mut prepare = json!({ "projectId": project_id });
    if let Some(role) = params.get("role") {
        prepare["role"] = role.clone();
    }

    let prepared = handle.request("agent.prepare", prepare)?;
    let mut object = params
        .as_object()
        .cloned()
        .ok_or_else(|| IpcError::shell("invalid_params", "paramètres d'agent invalides"))?;
    let profile = prepared.get("profile").cloned().ok_or_else(|| {
        IpcError::shell("internal", "profil fournisseur absent de la préparation")
    })?;
    let role = prepared
        .get("role")
        .cloned()
        .ok_or_else(|| IpcError::shell("internal", "rôle absent de la préparation"))?;
    object.insert("profile".into(), profile);
    object.insert("role".into(), role);
    let params = inject_api_key(Value::Object(object))?;
    handle.request("agent.turn", params)
}

#[tauri::command]
async fn agent_turn(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    let handle = sidecar_handle(&state)?;
    off_main_thread(move || run_agent_turn(&handle, params)).await
}

#[tauri::command]
async fn sandbox_call(
    state: ManagerState<'_>,
    method: String,
    params: Value,
) -> Result<Value, IpcError> {
    allowed_call(&state, SANDBOX_METHODS, "sandbox", method, params).await
}

#[tauri::command]
async fn benchmark_call(
    state: ManagerState<'_>,
    method: String,
    params: Value,
) -> Result<Value, IpcError> {
    allowed_call(&state, BENCHMARK_METHODS, "benchmark", method, params).await
}

#[tauri::command]
async fn provider_key_set(keychain_ref: String, secret: String) -> Result<(), IpcError> {
    off_main_thread(move || keychain::set_secret(&keychain_ref, &secret).map_err(keychain_error))
        .await
}

#[tauri::command]
async fn provider_key_status(keychain_ref: String) -> Result<bool, IpcError> {
    off_main_thread(move || {
        Ok(keychain::get_secret(&keychain_ref)
            .map_err(keychain_error)?
            .is_some())
    })
    .await
}

#[tauri::command]
async fn provider_key_delete(keychain_ref: String) -> Result<(), IpcError> {
    off_main_thread(move || keychain::delete_secret(&keychain_ref).map_err(keychain_error)).await
}

#[tauri::command]
async fn provider_profile_save(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request(&state, "provider.profile.save", params).await
}

fn delete_profile(
    handle: &SidecarHandle,
    project_id: String,
    profile_id: String,
) -> Result<Value, IpcError> {
    let listing = handle.request("provider.profile.list", json!({ "projectId": project_id }))?;
    if let Some(reference) = listing
        .get("profiles")
        .and_then(Value::as_array)
        .and_then(|profiles| {
            profiles.iter().find(|profile| {
                profile.get("id").and_then(Value::as_str) == Some(profile_id.as_str())
            })
        })
        .and_then(|profile| profile.get("keychainRef"))
        .and_then(Value::as_str)
    {
        keychain::delete_secret(reference).map_err(keychain_error)?;
    }
    handle.request(
        "provider.profile.delete",
        json!({ "profileId": profile_id }),
    )
}

#[tauri::command]
async fn provider_profile_delete(
    state: ManagerState<'_>,
    project_id: String,
    profile_id: String,
) -> Result<Value, IpcError> {
    let handle = sidecar_handle(&state)?;
    off_main_thread(move || delete_profile(&handle, project_id, profile_id)).await
}

#[tauri::command]
async fn provider_test(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request_with_key(&state, "provider.test", params).await
}

#[tauri::command]
async fn provider_models(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request_with_key(&state, "provider.models", params).await
}

#[tauri::command]
async fn provider_chat(state: ManagerState<'_>, params: Value) -> Result<Value, IpcError> {
    sidecar_request_with_key(&state, "provider.chat", params).await
}

#[tauri::command]
async fn sidecar_restart(state: ManagerState<'_>) -> Result<SidecarStatus, IpcError> {
    let handle = sidecar_handle(&state)?;
    off_main_thread(move || Ok(handle.restart())).await
}

#[tauri::command]
async fn sidecar_shutdown(state: ManagerState<'_>) -> Result<(), IpcError> {
    let handle = sidecar_handle(&state)?;
    off_main_thread(move || {
        handle.shutdown();
        Ok(())
    })
    .await
}

const UI_LOG_LEVELS: &[&str] = &["DEBUG", "INFO", "WARN", "ERROR"];

/// Entrée de journal venant de l'interface, déjà nettoyée côté TypeScript.
#[tauri::command]
fn ui_log(level: String, message: String) {
    let level = level.to_uppercase();
    let level = if UI_LOG_LEVELS.contains(&level.as_str()) {
        level
    } else {
        "INFO".to_string()
    };
    applog::write("ui", &level, &message);
}

#[tauri::command]
async fn app_log_tail(lines: Option<usize>) -> Result<Vec<String>, IpcError> {
    let lines = lines.unwrap_or(100).clamp(1, 500);
    off_main_thread(move || Ok(applog::tail(lines))).await
}

/// Point d'entrée du pont `see-the-future mcp` (sans fenêtre ni sidecar).
pub fn run_mcp_bridge() -> i32 {
    keychain::restore_session_bus();
    bridge::run_mcp()
}

pub fn run_cli(args: &[String]) -> i32 {
    keychain::restore_session_bus();
    cli::run(args)
}

/// Relais des messages MCP authentifiés vers la passerelle du sidecar.
const CONNECTIONS_EVENT: &str = "gateway:connections";

struct SidecarRelay(Arc<SidecarHandle>, Option<tauri::AppHandle>);

impl gateway::Relay for SidecarRelay {
    fn connections_changed(&self, clients: Vec<String>) {
        if let Some(app) = &self.1 {
            let _ = app.emit(CONNECTIONS_EVENT, json!({ "clients": clients }));
        }
    }

    fn disconnect(&self, connection_id: &str) {
        let _ = self.0.request(
            "gateway.disconnect",
            json!({ "connectionId": connection_id }),
        );
    }

    fn relay(
        &self,
        connection_id: &str,
        client: &str,
        message: Value,
    ) -> Result<Option<Value>, String> {
        self.0
            .request(
                "gateway.message",
                json!({ "connectionId": connection_id, "client": client, "message": message }),
            )
            .map(|result| {
                result
                    .get("reply")
                    .cloned()
                    .filter(|reply| !reply.is_null())
            })
            .map_err(|error| error.message)
    }
}

#[derive(Default)]
struct GatewayState(Mutex<Option<gateway::GatewayServer>>);

fn gateway_error(message: impl Into<String>) -> IpcError {
    IpcError::shell("gateway", message)
}

fn start_gateway(app: &tauri::AppHandle) -> Result<(), IpcError> {
    let state = app.state::<GatewayState>();
    let mut server = state
        .0
        .lock()
        .map_err(|error| gateway_error(error.to_string()))?;
    if server.is_some() {
        return Ok(());
    }
    let handle = sidecar_handle(&app.state::<Mutex<SidecarManager>>())?;
    let relay_handle = Arc::clone(&handle);
    let token = gateway::ensure_token().map_err(keychain_error)?;
    let data_dir =
        gateway::data_dir().ok_or_else(|| gateway_error("dossier de données introuvable"))?;
    gateway::prepare_socket_dir(&data_dir).map_err(|error| gateway_error(error.to_string()))?;
    let name = gateway::socket_name(&data_dir).map_err(|error| gateway_error(error.to_string()))?;
    let mut started = gateway::GatewayServer::start(
        name,
        token,
        Arc::new(SidecarRelay(relay_handle, Some(app.clone()))),
    )
    .map_err(|error| gateway_error(format!("passerelle indisponible: {error}")))?;
    if let Err(error) = gateway::secure_socket_file(&data_dir) {
        started.stop();
        return Err(gateway_error(format!("passerelle indisponible: {error}")));
    }
    handle.set_gateway_sink(Some(started.sink()));
    *server = Some(started);
    applog::write("gateway", "INFO", "passerelle agents activée");
    Ok(())
}

/// Les identifiants de connexion repartent à `c1` à chaque ouverture de la
/// passerelle : aucun accord de parcours ne doit survivre à sa fermeture.
fn stop_journeys(app: &tauri::AppHandle) {
    if let Ok(handle) = sidecar_handle(&app.state::<Mutex<SidecarManager>>()) {
        let _ = handle.request("gateway.journey.stop", json!({}));
    }
}

fn stop_gateway(app: &tauri::AppHandle) {
    let state = app.state::<GatewayState>();
    let taken = state.0.lock().ok().and_then(|mut server| server.take());
    if let Ok(handle) = sidecar_handle(&app.state::<Mutex<SidecarManager>>()) {
        handle.set_gateway_sink(None);
    }
    if let Some(mut server) = taken {
        server.stop();
        applog::write("gateway", "INFO", "passerelle agents désactivée");
    }
    stop_journeys(app);
    let _ = app.emit(CONNECTIONS_EVENT, json!({ "clients": [] }));
}

fn gateway_status_value(app: &tauri::AppHandle) -> Result<Value, IpcError> {
    let handle = sidecar_handle(&app.state::<Mutex<SidecarManager>>())?;
    let mut status = handle.request("gateway.status", json!({}))?;
    let (listening, connections, clients) = app
        .state::<GatewayState>()
        .0
        .lock()
        .ok()
        .and_then(|server| {
            server
                .as_ref()
                .map(|server| (true, server.connections(), server.clients()))
        })
        .unwrap_or((false, 0, Vec::new()));
    if let Some(object) = status.as_object_mut() {
        object.insert("listening".into(), json!(listening));
        object.insert("connections".into(), json!(connections));
        object.insert("clients".into(), json!(clients));
        let command = std::env::current_exe()
            .ok()
            .map(|path| path.to_string_lossy().into_owned());
        object.insert("command".into(), json!(command));
        object.insert("mcpbSupported".into(), json!(mcpb::platform().is_some()));
    }
    Ok(status)
}

fn cli_result(result: Result<Value, String>) -> Result<Value, IpcError> {
    result.map_err(|message| IpcError::shell("cli_install", message))
}

fn mcpb_path(app: &tauri::AppHandle) -> Result<(std::path::PathBuf, &'static str), IpcError> {
    let platform = mcpb::platform().ok_or_else(|| {
        IpcError::shell("mcpb", "Claude Desktop n'existe que sur macOS et Windows")
    })?;
    let exe =
        std::env::current_exe().map_err(|error| IpcError::shell("mcpb", error.to_string()))?;
    let dir = gateway::data_dir()
        .ok_or_else(|| IpcError::shell("mcpb", "dossier de données introuvable"))?
        .join("mcpb");
    let version = app.package_info().version.to_string();
    let path = mcpb::build(&dir, &exe, &version, platform)
        .map_err(|message| IpcError::shell("mcpb", message))?;
    Ok((path, platform))
}

/// Construit le paquet `.mcpb` et renvoie la commande exacte qui l'ouvrirait.
#[tauri::command]
async fn mcpb_prepare(app: tauri::AppHandle) -> Result<Value, IpcError> {
    off_main_thread(move || {
        if mcpb::platform().is_none() {
            return Ok(json!({ "supported": false }));
        }
        let (path, platform) = mcpb_path(&app)?;
        let command = mcpb::open_command(&path)
            .ok_or_else(|| IpcError::shell("mcpb", "ouverture non prise en charge"))?;
        Ok(json!({
            "supported": true,
            "platform": platform,
            "path": path.to_string_lossy(),
            "command": mcpb::display(&command),
        }))
    })
    .await
}

/// Reconstruit le paquet puis l'ouvre avec Claude Desktop (jamais un chemin venu de l'UI).
#[tauri::command]
async fn mcpb_open(app: tauri::AppHandle) -> Result<Value, IpcError> {
    off_main_thread(move || {
        let (path, _) = mcpb_path(&app)?;
        let (program, args) = mcpb::open_command(&path)
            .ok_or_else(|| IpcError::shell("mcpb", "ouverture non prise en charge"))?;
        std::process::Command::new(program)
            .args(args)
            .spawn()
            .map_err(|error| IpcError::shell("mcpb", error.to_string()))?;
        Ok(json!({ "opened": true }))
    })
    .await
}

#[tauri::command]
async fn cli_status() -> Result<Value, IpcError> {
    off_main_thread(|| {
        cli_result(cli::install::paths().map(|(link, exe)| {
            let mut status = cli::install::status_at(&link, &exe);
            status["skill"] = json!(cli::SKILL);
            status
        }))
    })
    .await
}

#[tauri::command]
async fn cli_install() -> Result<Value, IpcError> {
    off_main_thread(|| {
        cli_result(
            cli::install::paths().and_then(|(link, exe)| cli::install::install_at(&link, &exe)),
        )
    })
    .await
}

#[tauri::command]
async fn cli_uninstall() -> Result<Value, IpcError> {
    off_main_thread(|| {
        cli_result(
            cli::install::paths().and_then(|(link, exe)| cli::install::uninstall_at(&link, &exe)),
        )
    })
    .await
}

#[tauri::command]
async fn gateway_status(app: tauri::AppHandle) -> Result<Value, IpcError> {
    off_main_thread(move || gateway_status_value(&app)).await
}

#[tauri::command]
async fn gateway_set_enabled(app: tauri::AppHandle, enabled: bool) -> Result<Value, IpcError> {
    off_main_thread(move || {
        let handle = sidecar_handle(&app.state::<Mutex<SidecarManager>>())?;
        handle.request("gateway.settings.set", json!({ "enabled": enabled }))?;
        if enabled {
            start_gateway(&app)?;
        } else {
            stop_gateway(&app);
        }
        gateway_status_value(&app)
    })
    .await
}

#[tauri::command]
async fn gateway_revoke(app: tauri::AppHandle) -> Result<Value, IpcError> {
    off_main_thread(move || {
        let token = gateway::regenerate_token().map_err(keychain_error)?;
        if let Ok(server) = app.state::<GatewayState>().0.lock() {
            if let Some(server) = server.as_ref() {
                server.rotate_token(token);
            }
        }
        stop_journeys(&app);
        applog::write("gateway", "INFO", "accès des agents révoqué");
        gateway_status_value(&app)
    })
    .await
}

/// Rouvre la passerelle au démarrage si l'utilisateur l'avait activée.
fn restore_gateway(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        let enabled = sidecar_handle(&app.state::<Mutex<SidecarManager>>())
            .and_then(|handle| handle.request("gateway.settings.get", json!({})))
            .map(|settings| settings.get("enabled") == Some(&json!(true)))
            .unwrap_or(false);
        if enabled {
            if let Err(error) = start_gateway(&app) {
                applog::write("gateway", "ERROR", &error.message);
            }
        }
    });
}

pub fn run() {
    tauri::Builder::default()
        .manage(Mutex::new(SidecarManager::new()))
        .manage(GatewayState::default())
        .setup(|app| {
            if let Ok(log_dir) = app.path().app_log_dir() {
                if let Err(error) = applog::init(log_dir) {
                    eprintln!("[shell] journal indisponible: {error}");
                }
            }
            applog::write(
                "shell",
                "INFO",
                &format!("démarrage v{}", app.package_info().version),
            );
            let state = app.state::<Mutex<SidecarManager>>();
            if let Ok(manager) = state.lock() {
                manager.attach_app(app.handle().clone());
                match app.path().app_data_dir() {
                    Ok(data_dir) => manager.set_data_dir(data_dir),
                    Err(error) => applog::write(
                        "shell",
                        "ERROR",
                        &format!("répertoire de données indisponible: {error}"),
                    ),
                }
                if let Ok(resource_dir) = app.path().resource_dir() {
                    let benchmark_dir = resource_dir.join("benchmark-packs");
                    if benchmark_dir.is_dir() {
                        manager.set_benchmark_dir(benchmark_dir);
                    }
                    let examples_dir = resource_dir.join("examples");
                    if examples_dir.is_dir() {
                        manager.set_examples_dir(examples_dir);
                    }
                    let locales_dir = resource_dir.join("locales");
                    if locales_dir.is_dir() {
                        manager.set_locales_dir(locales_dir);
                    }
                }
                if let Err(error) = manager.ensure_running() {
                    applog::write("shell", "ERROR", &format!("démarrage impossible: {error}"));
                }
                manager.enable_supervision();
            }
            start_supervisor(app.handle().clone());
            restore_gateway(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sidecar_status,
            sidecar_health,
            sidecar_ping,
            sidecar_restart,
            sidecar_shutdown,
            project_list,
            project_create,
            project_create_from_template,
            template_list,
            report_build,
            report_build_pdf,
            report_build_office,
            project_data,
            project_brief_save,
            project_scenario_save,
            project_scenario_branch,
            project_simulate,
            project_call,
            simulation_start,
            simulation_cancel,
            simulation_surface,
            simulation_goalseek,
            simulation_trajectories,
            simulation_run_params,
            simulation_provenance,
            simulation_explain,
            model_propose,
            agent_call,
            agent_turn,
            sandbox_call,
            benchmark_call,
            provider_call,
            provider_key_set,
            provider_key_status,
            provider_key_delete,
            provider_profile_save,
            provider_profile_delete,
            provider_test,
            provider_models,
            provider_chat,
            ui_log,
            app_log_tail,
            gateway_status,
            cli_status,
            mcpb_prepare,
            mcpb_open,
            cli_install,
            cli_uninstall,
            gateway_set_enabled,
            gateway_revoke,
            gateway_approval_respond,
            gateway_approval_pending,
            gateway_journey_list,
            app_set_language,
            gateway_journey_stop,
            gateway_permission_list,
            gateway_permission_revoke,
            gateway_permission_set,
            gateway_permission_reset,
            gateway_tools,
            gateway_journal_list,
            gateway_journal_clear
        ])
        .build(tauri::generate_context!())
        .expect("erreur au démarrage de l'application Tauri")
        .run(|app_handle, event| {
            if matches!(
                event,
                tauri::RunEvent::Exit | tauri::RunEvent::ExitRequested { .. }
            ) {
                SHUTTING_DOWN.store(true, Ordering::SeqCst);
                stop_gateway(app_handle);
                let state = app_handle.state::<Mutex<SidecarManager>>();
                let locked = state.lock();
                if let Ok(manager) = locked {
                    manager.shutdown();
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gateway_relays_mcp_messages_to_the_sidecar() {
        use std::io::{BufRead, BufReader, Write};

        use interprocess::local_socket::{prelude::*, Stream};

        let data_dir = std::env::temp_dir().join(format!("see-gateway-e2e-{}", std::process::id()));
        std::fs::create_dir_all(&data_dir).unwrap();
        let manager = SidecarManager::new();
        manager.set_data_dir(data_dir);
        let handle = manager.handle();
        handle
            .request("gateway.settings.set", json!({ "enabled": true }))
            .expect("réglage de la passerelle");

        let name = gateway::tests::test_name("e2e");
        let server = gateway::GatewayServer::start(
            name.clone(),
            "jeton".into(),
            Arc::new(SidecarRelay(Arc::clone(&handle), None)),
        )
        .unwrap();
        handle.set_gateway_sink(Some(server.sink()));
        let project = handle
            .request(
                "project.create",
                json!({ "name": "Essai agent", "currency": "EUR" }),
            )
            .expect("projet");
        let project_id = project["project"]["id"].as_str().unwrap().to_string();
        handle
            .request(
                "project.scenario.save",
                json!({ "projectId": project_id, "scenario": {
                    "name": "Base", "horizonMonths": 3,
                    "assumptions": {
                        "initial_cash": { "value": 1000 }, "unit_price": { "value": 20 },
                        "unit_cost": { "value": 8 }, "fixed_costs_monthly": { "value": 100 },
                        "demand_mean_monthly": { "value": 50 }, "demand_cv": { "value": 0.2 },
                        "loss_rate": { "value": 0 }, "target_stock_months": { "value": 1 },
                        "reorder_lead_time_months": { "value": 1 },
                        "initial_stock": { "value": 100 }, "tax_rate": { "value": 0 }
                    }
                } }),
            )
            .expect("scénario");

        let stream = Stream::connect(name.borrow()).unwrap();
        let mut writer = &stream;
        let mut reader = BufReader::new(&stream);
        let mut exchange = |message: Value| -> Value {
            let mut line = serde_json::to_vec(&message).unwrap();
            line.push(b'\n');
            writer.write_all(&line).unwrap();
            let mut reply = String::new();
            reader.read_line(&mut reply).unwrap();
            serde_json::from_str(&reply).unwrap()
        };

        assert_eq!(
            exchange(json!({ "token": "jeton", "client": "essai" })),
            json!({ "ok": true })
        );
        let initialized = exchange(json!({
            "jsonrpc": "2.0", "id": 1, "method": "initialize",
            "params": { "protocolVersion": "2025-11-25" }
        }));
        assert_eq!(
            initialized["result"]["serverInfo"]["name"],
            json!("see-the-future")
        );
        assert_eq!(
            initialized["result"]["protocolVersion"],
            json!("2025-11-25")
        );
        let tools = exchange(json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/list" }));
        let names: Vec<&str> = tools["result"]["tools"]
            .as_array()
            .expect("liste d'outils")
            .iter()
            .filter_map(|tool| tool["name"].as_str())
            .collect();
        assert!(names.contains(&"list_projects"));
        assert!(names.contains(&"run_simulation"));

        let mut line = serde_json::to_vec(&json!({
            "jsonrpc": "2.0", "id": 3, "method": "tools/call",
            "params": {
                "name": "run_simulation",
                "arguments": { "projectId": project_id, "quality": "draft" },
                "_meta": { "progressToken": "p" }
            }
        }))
        .unwrap();
        line.push(b'\n');
        writer.write_all(&line).unwrap();
        let mut progress = 0;
        let result = loop {
            let mut reply = String::new();
            reader.read_line(&mut reply).unwrap();
            let reply: Value = serde_json::from_str(&reply).unwrap();
            if reply["method"] == json!("notifications/progress") {
                assert_eq!(reply["params"]["progressToken"], json!("p"));
                progress += 1;
                continue;
            }
            break reply;
        };
        assert!(progress >= 1, "progression attendue avant la réponse");
        assert_eq!(result["id"], json!(3));
        assert_eq!(
            result["result"]["structuredContent"]["run"]["persisted"],
            json!(false)
        );

        let mut line = serde_json::to_vec(&json!({
            "jsonrpc": "2.0", "id": 4, "method": "tools/call",
            "params": { "name": "list_projects", "arguments": {} }
        }))
        .unwrap();
        line.push(b'\n');
        writer.write_all(&line).unwrap();
        let mut reply = String::new();
        reader.read_line(&mut reply).unwrap();
        let mcp_projects: Value = serde_json::from_str(&reply).unwrap();
        let run_cli = |line: &str| -> (i32, String, String) {
            let connection = bridge::connect_with(name.borrow(), "jeton", "see-cli")
                .unwrap_or_else(|_| panic!("connexion de la CLI"));
            let mut session = cli::Session::new(cli::Duplex(connection));
            let args: Vec<String> = line.split_whitespace().map(str::to_string).collect();
            let invocation = cli::parse(&args, false).expect("ligne de commande");
            let (mut out, mut err) = (Vec::new(), Vec::new());
            let code = cli::execute(&mut session, &invocation, &mut out, &mut err, false);
            (
                code,
                String::from_utf8(out).unwrap(),
                String::from_utf8(err).unwrap(),
            )
        };
        let (code, out, _) = run_cli("projects list");
        assert_eq!(code, cli::EXIT_OK);
        assert_eq!(
            serde_json::from_str::<Value>(&out).unwrap(),
            mcp_projects["result"]["structuredContent"],
            "parité CLI / MCP"
        );
        let (code, out, _) = run_cli(&format!("project show {project_id} --json"));
        assert_eq!(code, cli::EXIT_OK);
        assert_eq!(
            serde_json::from_str::<Value>(&out).unwrap()["project"]["projectId"],
            json!(project_id)
        );
        let (code, _, err) = run_cli(&format!("runs list {project_id} --bogus 1"));
        assert_eq!(code, cli::EXIT_USAGE);
        assert!(err.contains("unknown option"));
        handle
            .request(
                "gateway.permission.set",
                json!({ "client": "*", "tool": "list_templates", "decision": "deny" }),
            )
            .expect("règle");
        let (code, _, err) = run_cli("templates list");
        assert_eq!(code, cli::EXIT_REFUSED);
        assert!(!err.is_empty());
        manager.shutdown();
    }

    #[test]
    fn restart_budget_stops_a_crash_loop() {
        let mut budget = RestartBudget::new();
        let start = Instant::now();
        for second in 0..MAX_RESTARTS_PER_WINDOW as u64 {
            assert!(budget.allow(start + Duration::from_secs(second)));
        }
        assert!(!budget.allow(start + Duration::from_secs(10)));
        assert!(budget.allow(start + CRASH_WINDOW + Duration::from_secs(5)));
    }
}
