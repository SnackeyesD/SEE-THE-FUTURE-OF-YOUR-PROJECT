#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let invoked_as_see = std::path::Path::new(&args[0])
        .file_stem()
        .is_some_and(|stem| stem == "see");
    if invoked_as_see {
        std::process::exit(app_lib::run_cli(&args[1..]));
    }
    match args.get(1).map(String::as_str) {
        Some("mcp") => std::process::exit(app_lib::run_mcp_bridge()),
        Some("cli") => std::process::exit(app_lib::run_cli(&args[2..])),
        Some("self-test") => std::process::exit(app_lib::run_self_test()),
        _ => app_lib::run(),
    }
}
