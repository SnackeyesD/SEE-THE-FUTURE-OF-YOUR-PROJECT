//! Paquet MCPB (`.mcpb`) pour Claude Desktop : une archive zip dont le
//! `manifest.json` lance l'exécutable installé en mode `mcp` (phase V4 09).
//!
//! Le paquet est construit sur la machine de l'utilisateur, car il contient le
//! chemin absolu de l'exécutable. Il ne contient aucun secret : l'agent
//! s'authentifie auprès de l'application ouverte.

use std::path::{Path, PathBuf};

use serde_json::{json, Value};

pub const FILE_NAME: &str = "see-the-future.mcpb";

/// Plateforme MCPB (`process.platform`) où Claude Desktop existe.
pub fn platform() -> Option<&'static str> {
    if cfg!(target_os = "macos") {
        Some("darwin")
    } else if cfg!(windows) {
        Some("win32")
    } else {
        None
    }
}

pub fn manifest(exe: &Path, version: &str, platform: &str) -> Value {
    let command = exe.to_string_lossy();
    json!({
        "manifest_version": "0.3",
        "name": "see-the-future",
        "display_name": "See The Future",
        "version": version,
        "description": "Consulter et simuler vos projets See The Future depuis Claude : \
            P10/P50/P90, probabilités et propositions validées dans l'application.",
        "long_description": "Relie Claude Desktop à l'application See The Future ouverte sur \
            cet ordinateur (Réglages → Agents externes). Les chiffres viennent du moteur local ; \
            toute modification se valide dans l'application. Aucun secret dans ce paquet.",
        "author": { "name": "See The Future" },
        "license": "MIT",
        "keywords": ["simulation", "monte-carlo", "prévision", "trésorerie"],
        "server": {
            "type": "binary",
            "entry_point": command,
            "mcp_config": { "command": command, "args": ["mcp"], "env": {} }
        },
        "tools_generated": true,
        "compatibility": { "platforms": [platform] }
    })
}

fn crc32(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for byte in data {
        crc ^= u32::from(*byte);
        for _ in 0..8 {
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (0xEDB8_8320 & mask);
        }
    }
    !crc
}

/// Archive zip minimale (méthode « stored », sans compression).
pub fn zip(entries: &[(&str, &[u8])]) -> Vec<u8> {
    let mut archive = Vec::new();
    let mut directory = Vec::new();
    for (name, data) in entries {
        let offset = archive.len() as u32;
        let crc = crc32(data);
        let size = data.len() as u32;
        let name_len = name.len() as u16;
        let common = |out: &mut Vec<u8>| {
            out.extend_from_slice(&20u16.to_le_bytes());
            out.extend_from_slice(&0x0800u16.to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes());
            out.extend_from_slice(&0x0021u16.to_le_bytes());
            out.extend_from_slice(&crc.to_le_bytes());
            out.extend_from_slice(&size.to_le_bytes());
            out.extend_from_slice(&size.to_le_bytes());
            out.extend_from_slice(&name_len.to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes());
        };
        archive.extend_from_slice(&0x0403_4b50u32.to_le_bytes());
        common(&mut archive);
        archive.extend_from_slice(name.as_bytes());
        archive.extend_from_slice(data);

        directory.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
        directory.extend_from_slice(&20u16.to_le_bytes());
        common(&mut directory);
        directory.extend_from_slice(&0u16.to_le_bytes());
        directory.extend_from_slice(&0u16.to_le_bytes());
        directory.extend_from_slice(&0u16.to_le_bytes());
        directory.extend_from_slice(&0u32.to_le_bytes());
        directory.extend_from_slice(&offset.to_le_bytes());
        directory.extend_from_slice(name.as_bytes());
    }
    let directory_offset = archive.len() as u32;
    let count = entries.len() as u16;
    archive.extend_from_slice(&directory);
    archive.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&count.to_le_bytes());
    archive.extend_from_slice(&count.to_le_bytes());
    archive.extend_from_slice(&(directory.len() as u32).to_le_bytes());
    archive.extend_from_slice(&directory_offset.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive
}

/// Construit le paquet dans `dir` et renvoie son chemin.
pub fn build(dir: &Path, exe: &Path, version: &str, platform: &str) -> Result<PathBuf, String> {
    let manifest = serde_json::to_vec_pretty(&manifest(exe, version, platform))
        .map_err(|error| error.to_string())?;
    std::fs::create_dir_all(dir).map_err(|error| error.to_string())?;
    let path = dir.join(FILE_NAME);
    std::fs::write(&path, zip(&[("manifest.json", &manifest)]))
        .map_err(|error| error.to_string())?;
    Ok(path)
}

/// Commande qui ouvre le paquet avec l'application associée (Claude Desktop).
pub fn open_command(path: &Path) -> Option<(String, Vec<String>)> {
    let file = path.to_string_lossy().into_owned();
    if cfg!(target_os = "macos") {
        Some(("open".into(), vec![file]))
    } else if cfg!(windows) {
        Some(("explorer.exe".into(), vec![file]))
    } else {
        None
    }
}

/// Forme lisible de la commande, affichée avant toute exécution.
pub fn display(command: &(String, Vec<String>)) -> String {
    let mut text = command.0.clone();
    for arg in &command.1 {
        text.push_str(&format!(" \"{}\"", arg.replace('"', "\\\"")));
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read_u16(data: &[u8], at: usize) -> u16 {
        u16::from_le_bytes([data[at], data[at + 1]])
    }

    fn read_u32(data: &[u8], at: usize) -> u32 {
        u32::from_le_bytes([data[at], data[at + 1], data[at + 2], data[at + 3]])
    }

    #[test]
    fn crc_matches_the_reference_value() {
        assert_eq!(crc32(b"123456789"), 0xCBF4_3926);
    }

    #[test]
    fn package_is_a_zip_with_the_manifest_at_its_root() {
        let dir = std::env::temp_dir().join(format!("see-mcpb-{}", std::process::id()));
        let exe = PathBuf::from("/Applications/See The Future.app/Contents/MacOS/see-the-future");
        let path = build(&dir, &exe, "3.0.0", "darwin").unwrap();
        let data = std::fs::read(&path).unwrap();

        let end = data.len() - 22;
        assert_eq!(read_u32(&data, end), 0x0605_4b50);
        assert_eq!(read_u16(&data, end + 10), 1);
        let directory = read_u32(&data, end + 16) as usize;
        assert_eq!(read_u32(&data, directory), 0x0201_4b50);
        let name_len = read_u16(&data, directory + 28) as usize;
        assert_eq!(
            &data[directory + 46..directory + 46 + name_len],
            b"manifest.json"
        );

        assert_eq!(read_u32(&data, 0), 0x0403_4b50);
        let size = read_u32(&data, 18) as usize;
        let body = &data[30 + name_len..30 + name_len + size];
        assert_eq!(read_u32(&data, 14), crc32(body));
        let manifest: Value = serde_json::from_slice(body).unwrap();
        assert_eq!(manifest["manifest_version"], json!("0.3"));
        assert_eq!(manifest["name"], json!("see-the-future"));
        assert_eq!(manifest["version"], json!("3.0.0"));
        assert_eq!(manifest["author"]["name"], json!("See The Future"));
        assert_eq!(manifest["server"]["type"], json!("binary"));
        assert_eq!(
            manifest["server"]["mcp_config"]["command"],
            json!(exe.to_string_lossy())
        );
        assert_eq!(manifest["server"]["mcp_config"]["args"], json!(["mcp"]));
        assert_eq!(manifest["compatibility"]["platforms"], json!(["darwin"]));
        let text = String::from_utf8_lossy(body);
        assert!(!text.to_lowercase().contains("token") && !text.contains("jeton"));
        if let Some(keep) = std::env::var_os("SEE_MCPB_KEEP") {
            std::fs::copy(&path, keep).unwrap();
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn open_command_is_shown_quoted() {
        let shown = display(&("open".into(), vec!["/tmp/a \"b\".mcpb".into()]));
        assert_eq!(shown, "open \"/tmp/a \\\"b\\\".mcpb\"");
    }
}
