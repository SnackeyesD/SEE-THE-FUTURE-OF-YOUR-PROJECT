//! `see-the-future self-test` : contrôle d'une application installée.
//!
//! Utilise le moteur et les données livrés, dans un dossier temporaire : les
//! projets de l'utilisateur ne sont ni lus ni modifiés.

use crate::sidecar::SidecarManager;
use serde_json::{json, Value};
use std::path::Path;

const RUNS: u32 = 5000;

fn check(resource_dir: &Path, data_dir: &Path) -> Result<String, String> {
    let manager = SidecarManager::new();
    manager.set_data_dir(data_dir.to_path_buf());
    manager.use_resources(resource_dir);
    let handle = manager.handle();
    let call = |method: &str, params: Value| {
        handle
            .request(method, params)
            .map_err(|error| format!("{method} : {error}"))
    };

    let health = call("health", json!({}))?;
    let templates = call("template.list", json!({}))?;
    let count = templates["templates"].as_array().map_or(0, Vec::len);
    if count == 0 {
        return Err("aucun projet d'exemple livré".to_string());
    }
    let id = templates["templates"][0]["id"]
        .as_str()
        .ok_or("exemple sans identifiant")?;
    call("project.createFromTemplate", json!({ "templateId": id }))?;
    let path = resource_dir.join("examples").join(id).join("template.json");
    let text = std::fs::read_to_string(path).map_err(|error| format!("{id} : {error}"))?;
    let template: Value = serde_json::from_str(&text).map_err(|error| error.to_string())?;
    let result = call(
        "simulate",
        json!({ "scenario": template["scenario"], "config": { "runs": RUNS, "seed": 42 } }),
    )?;
    let engine = result["engineVersion"]
        .as_str()
        .ok_or("simulation sans version de moteur")?;
    Ok(format!(
        "OK : moteur {engine}, protocole {}, {count} exemples, {RUNS} tirages",
        health["protocolVersion"].as_str().unwrap_or("?")
    ))
}

pub fn run(context: &tauri::Context) -> i32 {
    #[cfg(windows)]
    crate::cli::attach_parent_console();
    let data_dir = std::env::temp_dir().join(format!("see-self-test-{}", std::process::id()));
    let outcome =
        tauri::utils::platform::resource_dir(context.package_info(), &tauri::utils::Env::default())
            .map_err(|error| error.to_string())
            .and_then(|dir| {
                std::fs::create_dir(&data_dir).map_err(|error| error.to_string())?;
                let outcome = check(&dir, &data_dir);
                let _ = std::fs::remove_dir_all(&data_dir);
                outcome
            });
    match outcome {
        Ok(message) => {
            println!("{message}");
            0
        }
        Err(message) => {
            eprintln!("ÉCHEC : {message}");
            1
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_a_simulation_with_the_shipped_data() {
        let resources = tempfile_dir("res");
        let data = tempfile_dir("data");
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../data/examples");
        copy_dir(&root, &resources.join("examples"));
        let outcome = check(&resources, &data);
        let _ = std::fs::remove_dir_all(&resources);
        let _ = std::fs::remove_dir_all(&data);
        assert!(outcome.expect("contrôle attendu").starts_with("OK"));
    }

    fn tempfile_dir(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("see-self-test-{name}-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("dossier temporaire");
        dir
    }

    fn copy_dir(from: &Path, to: &Path) {
        std::fs::create_dir_all(to).expect("dossier");
        for entry in std::fs::read_dir(from).expect("lecture").flatten() {
            let target = to.join(entry.file_name());
            if entry.path().is_dir() {
                copy_dir(&entry.path(), &target);
            } else {
                std::fs::copy(entry.path(), target).expect("copie");
            }
        }
    }
}
