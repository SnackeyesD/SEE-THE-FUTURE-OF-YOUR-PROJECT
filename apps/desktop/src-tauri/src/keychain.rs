use keyring::Entry;

const SERVICE: &str = "see-the-future";
const PREFIX: &str = "seefuture:";
const MAX_REF_LENGTH: usize = 200;

pub fn validate_reference(reference: &str) -> Result<(), String> {
    if !reference.starts_with(PREFIX) {
        return Err("référence de trousseau invalide".into());
    }
    if reference.len() > MAX_REF_LENGTH {
        return Err("référence de trousseau trop longue".into());
    }
    if reference.chars().any(|character| character.is_control()) {
        return Err("référence de trousseau invalide".into());
    }
    Ok(())
}

/// Certains clients MCP lancent le pont avec un environnement réduit : sans
/// l'adresse du bus de session, le trousseau est injoignable. On la retrouve à
/// son emplacement standard, si ce dossier appartient à l'utilisateur.
///
/// À appeler au démarrage, avant tout autre thread.
#[cfg(target_os = "linux")]
pub fn restore_session_bus() {
    const VARIABLE: &str = "DBUS_SESSION_BUS_ADDRESS";
    if std::env::var_os(VARIABLE).is_some_and(|value| !value.is_empty()) {
        return;
    }
    use std::os::unix::fs::MetadataExt;
    let Ok(uid) = std::fs::metadata("/proc/self").map(|process| process.uid()) else {
        return;
    };
    let runtime = std::path::PathBuf::from(format!("/run/user/{uid}"));
    if let Some(address) = session_bus(&runtime, uid) {
        std::env::set_var(VARIABLE, address);
    }
}

#[cfg(not(target_os = "linux"))]
pub fn restore_session_bus() {}

#[cfg(target_os = "linux")]
fn session_bus(runtime: &std::path::Path, uid: u32) -> Option<String> {
    use std::os::unix::fs::{FileTypeExt, MetadataExt};
    let directory = std::fs::symlink_metadata(runtime).ok()?;
    let private = directory.is_dir() && directory.uid() == uid && directory.mode() & 0o077 == 0;
    let bus = runtime.join("bus");
    let socket = std::fs::symlink_metadata(&bus).ok()?;
    (private && socket.file_type().is_socket() && socket.uid() == uid)
        .then(|| format!("unix:path={}", bus.display()))
}

fn entry(reference: &str) -> Result<Entry, String> {
    validate_reference(reference)?;
    Entry::new(SERVICE, reference).map_err(|error| format!("trousseau indisponible: {error}"))
}

pub fn set_secret(reference: &str, secret: &str) -> Result<(), String> {
    if secret.trim().is_empty() {
        return Err("clé API vide".into());
    }
    entry(reference)?
        .set_password(secret)
        .map_err(|error| format!("écriture du trousseau impossible: {error}"))
}

pub fn get_secret(reference: &str) -> Result<Option<String>, String> {
    match entry(reference)?.get_password() {
        Ok(secret) => Ok(Some(secret)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(format!("lecture du trousseau impossible: {error}")),
    }
}

pub fn delete_secret(reference: &str) -> Result<(), String> {
    match entry(reference)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(format!("suppression dans le trousseau impossible: {error}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(target_os = "linux")]
    #[test]
    fn session_bus_is_found_only_in_a_private_directory_of_the_user() {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        let dir = std::env::temp_dir().join(format!("see-bus-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let uid = std::fs::metadata(&dir).unwrap().uid();
        let mode = |bits| std::fs::set_permissions(&dir, PermissionsExt::from_mode(bits)).unwrap();
        mode(0o700);
        assert_eq!(session_bus(&dir, uid), None);
        let _bus = std::os::unix::net::UnixListener::bind(dir.join("bus")).unwrap();
        let expected = format!("unix:path={}", dir.join("bus").display());
        assert_eq!(session_bus(&dir, uid), Some(expected));
        assert_eq!(session_bus(&dir, uid + 1), None);
        mode(0o755);
        assert_eq!(session_bus(&dir, uid), None);
        std::fs::remove_dir_all(&dir).unwrap();
    }
    use keyring::credential::CredentialPersistence;

    #[test]
    fn uses_a_persistent_platform_store() {
        assert!(matches!(
            keyring::default::default_credential_builder().persistence(),
            CredentialPersistence::UntilDelete
        ));
    }

    #[test]
    fn rejects_references_outside_the_application_namespace() {
        assert!(validate_reference("other:key").is_err());
        assert!(validate_reference("seefuture:\n").is_err());
        assert!(validate_reference(&format!("seefuture:{}", "a".repeat(300))).is_err());
        assert!(validate_reference("seefuture:project:profile").is_ok());
    }
}
