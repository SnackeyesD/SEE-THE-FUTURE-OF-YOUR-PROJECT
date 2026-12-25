# See The Future — desktop

[Français](README.md) · **English**

A **local-first** desktop app that simulates business projects. You describe your
project (brief, assumptions, events), a **local Monte Carlo engine** computes
P10/P50/P90 ranges for profit and cash, and an AI **of your choice** (your own API key
or a local model) helps you frame the project and understand the results. The AI
understands and explains; the engine computes. No simulation figure comes from an LLM.

> **Status**: pre-release [`v3.0.0-beta.1`](https://github.com/SnackeyesD/SEE-THE-FUTURE-OF-YOUR-PROJECT/releases/tag/v3.0.0-beta.1).
> See [`CHANGELOG.md`](CHANGELOG.md) (in French) for what is new and known limits.
> The French documentation is the reference; this page is a translation.

## What the app does

- **Four calculation models**: resale, service (capacity-limited), subscription, and
  production or food service. Loans and late payments are optional in all of them.
  The AI suggests one and says why; you decide.
- **Interactive cockpit**: assumptions, dated events, P10–P90 fan chart, 2D surface,
  goal seeking and a 3D view with a 2D fallback.
- **Reproducible simulation**: responsive drafts, then final runs of 5,000 draws with
  their seed and engine version. Only final runs are saved.
- **Local projects**: SQLite, branches, named versions, `.simproj` archives, and four
  example projects (`data/examples`).
- **Bring your own AI**: OpenAI, Anthropic, Gemini, Mistral, DeepSeek, Groq, OpenRouter,
  Together, NVIDIA, Cloudflare Workers AI, any OpenAI-compatible service, or a local
  model (Ollama, LM Studio, vLLM). Keys stay in the system keychain.
- **"Where does this figure come from?"**: provenance of every metric, with an
  explanation whose figures are checked. Offline, a deterministic text takes over.
- **Pitch report** in Markdown, PDF, Excel and PowerPoint, produced offline from a final run.
- **External agents**: Claude Code, Claude Desktop, Codex CLI, Gemini CLI, Cursor or any
  stdio MCP client can read your projects, run simulations and *propose* changes that
  you approve in the app.
- **Five languages**: English, Spanish, French, German and Brazilian Portuguese.
  Translations are in beta until a native speaker has reviewed them.
- **Offline first**: without an AI provider, everything else works.

## Requirements

| Tool | Version |
|---|---|
| Node.js | 22 LTS |
| npm | 11 |
| Python | 3.11+ |
| uv | 0.4+ |
| Rust | stable |

**Windows**: Visual Studio Build Tools (C++ and Windows SDK) and WebView2 (already on
Windows 10/11).

**Linux (Ubuntu, Pop!_OS)**:

```bash
sudo apt install build-essential pkg-config libdbus-1-dev libgtk-3-dev \
  libwebkit2gtk-4.1-dev librsvg2-dev libayatana-appindicator3-dev \
  libssl-dev libxdo-dev patchelf
```

The keychain must be unlocked: it stores API keys and the external agents token.

**macOS**: Xcode Command Line Tools (`xcode-select --install`).

## Quick start

```bash
npm install
npm run sidecar:sync
npm run protocol:generate
npm run sandbox:sync
npm run dev
```

`npm run dev` starts the full app: React UI, Rust shell (Tauri) and Python sidecar.
`npm run dev:web` starts the UI alone in a browser, without the engine.

## Connect an AI agent

1. In the app: **Settings → External agents → Enable**. This is off by default, opens no
   network port and listens only on a local socket reserved for your user account. **Keep
   the app open** while the agent works.
2. Copy the line shown for your agent. For Claude Code:
   ```bash
   claude mcp add see-the-future -- "<path to the executable>" mcp
   ```
   The screen also gives the Codex and generic JSON configurations. None contains a secret.
3. On macOS and Windows, **Install in Claude Desktop** builds a local `.mcpb` package.
4. For agents with a terminal, **Install the see command**, then try `see help` or
   `see projects list`. The Skill
   [`skills/see-the-future/SKILL.md`](skills/see-the-future/SKILL.md) tells the agent how
   to use it.

Every write needs your approval in the app and goes to a separate branch; refusing writes
nothing. You can also approve one project for an hour, set each tool to allow, ask or
deny, read the local log, and disconnect every agent in one click. Tool names and
descriptions are in English; the agent answers in your language.

An agent sends what it reads to **its own** AI provider, outside the app's control.

## Architecture

```
React UI ──invoke/events──▶ Rust shell (Tauri 2) ──JSON-RPC 2.0 (NDJSON, stdio)──▶ Python sidecar
                                   ▲                                                  │
  external agent ── stdio MCP ─▶ see-the-future mcp / see ── local socket + token ────┘
                                                                engine, storage, agent, providers
```

- **Protocol**: defined once in `packages/protocol/schema/messages.schema.json`; the
  TypeScript and Python types are generated from it.
- **Engine**: the only source of figures. It depends on numpy and pydantic only.
- **AI providers**: every call goes through `packages/providers`.
- **Texts**: the French text in the code is the key; translations live in
  `packages/i18n/locales`, checked by `npm run i18n:check`.

Contributors: the repository rules are in [`CLAUDE.md`](CLAUDE.md), the decisions in
[`docs/adr`](docs/adr) and all commands in the [French README](README.md#scripts-utiles).

## Documentation

- [User guide](docs/user-guide.en.md)
- [Security of the agent gateway](docs/V3/09-durcissement-distribution/securite.md) (French)
- [Provisional privacy policy and terms](docs/legal) (French; the French version prevails)

## License

MIT.
