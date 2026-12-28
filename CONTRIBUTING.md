# Contributing to See The Future

Thanks for helping. People and AI agents are both welcome, and the same rules apply to everyone. Issues and pull requests can be written in English or French.

## How it works

1. Fork the repository. You do not need write access.
2. Create one branch per topic, from `main`, for example `fix/duplicate-proposal` or `i18n/german-review`.
3. Make your change, with tests when behaviour changes.
4. Open a pull request against `main`.

The maintainer reviews every pull request, compares approaches, and decides what goes into the final version. A useful pull request may still be declined or only partly used. For a large change, open an issue first so you don't work for nothing. The project does not pay bounties.

You can also help without writing code: a clear bug report or a translation review is a real contribution.

## Setup

Install the tools and system packages listed under [Requirements](README.md#requirements). There is no installer yet, so you run the app from source:

```bash
git clone https://github.com/<your-account>/SEE-THE-FUTURE-OF-YOUR-PROJECT.git
cd SEE-THE-FUTURE-OF-YOUR-PROJECT
npm install
npm run sidecar:sync
npm run protocol:generate
npm run sandbox:sync
npm run dev
```

You do not need an AI provider or an API key: the engine works offline. To test with your own agent, follow [Connect an AI agent](README.md#connect-an-ai-agent).

## Rules that are not negotiable

The full list is in [`CLAUDE.md`](CLAUDE.md), in French. The ones that matter most:

- **The engine computes, the AI explains.** No simulation figure may come from an LLM, React or Rust.
- **Same seed, same result.** A change to sampling needs tests that prove it, and the first draws must stay identical when the number of runs grows.
- **Show ranges, never false precision.** A missing value is "not available", never `0`.
- **Nothing is written without the user's approval.** An external agent only writes to an `agent/…` branch, and a refusal or a timeout writes nothing.
- **The app must work offline.** Never make a cloud service mandatory.
- **AI provider calls go through `packages/providers`.** Keys live only in the system keychain.
- **The engine depends on numpy and pydantic only.**
- **Never edit generated files by hand.** Change the source, run the generator, then commit the result.

Also:

- No secrets, personal data, local databases, `.simproj` files or builds in commits. Test with example projects, not real business data.
- Record an important design decision as an ADR in [`docs/adr`](docs/adr).
- Keep the change focused. No unrelated reformatting, and explain any new dependency.
- If an AI wrote part of the change, say so. You are still responsible for checking it.

## Checks before you open a pull request

For every change:

```bash
npm run secrets:check
```

Then run the checks for the parts you touched:

| Part | Commands |
|---|---|
| UI, TypeScript | `npm run typecheck`, `npm run ui:check`, `npm test`, `npm run build:web` |
| Visible text | `npm run i18n:check`, `npm run layout:check` |
| Protocol schema | `npm run protocol:generate`, then `npm run protocol:check` |
| MCP Apps view | `npm run mcp-app:build`, then `npm run mcp-app:check` |
| Engine | `npm run engine:sync`, `npm run engine:lint`, `npm run engine:test`, `npm run catalog:check` |
| Python sidecar, agent gateway | `npm run sidecar:sync`, `npm run sidecar:lint`, `npm run sidecar:test` |
| Another Python package | `npm run <package>:sync`, `:lint`, `:test` |
| Rust | `npm run build:web`, then `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` |

GitHub Actions runs these checks on Linux, macOS and Windows, except `layout:check`, which runs on Linux only. Any change to the agent gateway must keep its security tests passing.

## What to write in the pull request

- **What** changed, and **why**.
- **How you tested it**: operating system, commands, results, and manual steps.
- **What is not finished** or what you are unsure about.
- Screenshots for visible changes. For an engine change, the seed and the results before and after.

## How pull requests are evaluated

1. It solves a real problem for someone planning a project.
2. It works, and the tests show it.
3. It respects the rules above, especially approval, reproducibility and privacy.
4. It is small and clear enough to review.

## Reporting a problem

Give your operating system, the app version or commit, the steps, what you expected and what happened. For an agent problem, add the agent's name and the tool it called.

Found a security problem? Do not post the details in a public issue. Open an issue that only asks for a private contact.

## Good places to start

- **Agents:** connect yours and report what breaks or what is badly described. Useful cases: refuse a proposal and check that nothing was written, or cut the connection while a proposal waits, send it again, and check whether it appears twice.
- **Windows and macOS:** run the app by hand. So far only Linux has been tried by hand.
- **Translations:** native review of English, Spanish, German and Brazilian Portuguese, in `packages/i18n/locales`.
- **Engine:** assumptions are currently drawn independently. A small prototype showing how a shared cause, such as weak demand, changes the P10–P90 range would help decide whether to support it. Open an issue before starting.
- **Performance:** see [issue #9](https://github.com/SnackeyesD/SEE-THE-FUTURE-OF-YOUR-PROJECT/issues/9).

By contributing, you agree that your work is published under the project's MIT [license](LICENSE).
