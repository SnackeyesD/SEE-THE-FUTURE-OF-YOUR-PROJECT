# User guide — See The Future

[Français](guide-utilisateur.md) · **English**

> Version `3.0.0` (provisional). The French guide is the reference.

## 1. Install and start

1. Run the Windows installer (or the Linux AppImage) of version `3.0.0`.
2. Open See The Future. The app starts its local engine; no account is needed.
3. If the banner says the engine has stopped, open **Settings** and click **Restart**.

The app works without a network. An AI provider is only needed for natural-language help.
The language is the one of your system; change it in **Settings**, without restarting.

## 2. Get a first result in under two minutes

1. **Projects** → **Start from an example project** → pick one.
2. Follow the guided tour, or skip it: it blocks nothing.
3. Open **Assumptions** and check the values marked as estimates.
4. Open **Simulation** and start the calculation. A final run is kept; a draft never is.
5. Open **Results**: P10/P50/P90, probability of loss, break-even and sensitivity come from
   the engine, never from the AI.

An imported example is written in the language chosen at that moment. It then belongs to
you: changing the app's language later does not translate it.

## 3. Understand the figures

- **P10–P90**: 80% of the draws fall in this range; it is not a guarantee.
- **Probability of loss**: share of runs whose cumulative profit is negative.
- **Sensitivity**: a high contribution means the assumption moves the result, not that the
  assumption is certain.
- **Seed and engine version**: two runs compare only if both are identical.

**"Where does this figure come from?"** shows the provenance and the bounds. A missing
value reads "not available", never `0`.

### Calculation models

| Model | For | What limits sales |
|---|---|---|
| **Resale depot** | shop, trade, online resale | available stock |
| **Service** | agency, salon, craftsperson, consulting | capacity: positions, services per day, working days, occupancy rate |
| **Subscription** | online software, gym, paid newsletter | number of customers: arrivals, departures, optional maximum |
| **Production and food service** | café, food truck, craft brand, workshop | demand, capacity and available materials, after losses |

These options exist for every model (**Show options**):

- **Initial investment**: paid from cash in the first month and spread over profit during
  its depreciation period. Starting cash is therefore the amount **before** this purchase.
- **Gradual start**: share of demand reached in the first month, and the month it reaches
  100%.
- **Loan**: amount, annual rate and period. Received in the first month, repaid in equal
  monthly payments. Interest reduces profit; the principal only affects cash.
- **Sales paid late**: share of sales and delay in months (`1.5` for about 45 days).
  Profit stays the same, the money arrives later.
- **Sales never paid**: not the same as late sales; they reduce both profit and cash.
- **Supplier payment terms**: your purchases are paid later.

**Profitable, but short of cash** appears in **Results** when the median profit is positive
but cash falls below zero in more than 30% of simulations. It shows the funding needed.

In a production model, the lost share is a fraction (`0.06` for 6%). A lost or unsold unit
costs its materials and brings in nothing. What is made is sold in the same month.

In a subscription, the **departure rate** is monthly and written as a fraction: `0.05` for
5% of customers per month. The app warns you above `0.15`.

**Choose a model** in **Assumptions**: answer three questions, or click **Ask the AI**. The
app may answer that none fits. **Changing the model** creates a new branch: your current
scenario and its results stay as they are.

## 4. Explore without breaking the reference

- **Cockpit**: move the assumptions with sliders, then launch a final run to compare.
- **Events**: enable a shock, choose its first month and duration.
- **Branches**: duplicate a scenario to test a variant. *Undo* restores the inputs and
  invalidates the run.
- **Versions**: name a state to find it again, then restore it without losing history.

## 5. Export a report

In **Results**, export a Markdown, PDF, Excel or PowerPoint report, offline, in the app's language. It holds
the assumptions, results, branches, methodology and traceability. It contains no key, no
local path and no personal data other than the texts you typed.

The Excel workbook holds the engine's figures, month by month, without any formula: editing a
cell does not run the simulation again. The PowerPoint pitch has ten slides at most: a slide
without data is left out, and a text that is too long is cut and kept whole in the speaker
notes. If you changed the scenario after the run, the report
leaves the assumptions out and says so.

## 6. AI provider (optional)

1. **Settings** → **Providers** → add a profile.
2. The key is stored in the system keychain, never in the database.
3. Choose the role and test the connection.
4. Figures quoted by the AI are checked. If the check fails, a deterministic text is shown.

**Cloudflare Workers AI**: in the Cloudflare dashboard, **AI** → **Workers AI** → **Use REST
API**, create a token and copy the **Account ID**, then paste both in the app. **Test** lists
the models able to call tools. The free quota resets every day at 00:00 UTC.

### Connect an AI agent (Claude, Codex…)

1. **Settings** → **External agents** → enable them (off by default, no network port).
2. **Claude Desktop** (macOS, Windows): **Install in Claude Desktop**. For other agents, copy
   the line shown. It contains no secret.
3. Ask the agent "list my projects", then "give me the P10/P50/P90 of the latest run".
4. When the agent proposes a change, a window shows the details. **Accept** creates a
   separate branch; **Refuse**, or no answer within 2 minutes, writes nothing. To avoid a
   window at each step, allow this project for one hour (20 proposals at most); a banner
   lets you stop at any time. Creating a project, exporting, choosing the model and editing
   a brief you validated always need your approval.
5. **Start from an idea**: "create a bike repair project in Lyon and help me describe it".
   Values the agent estimated without a source are flagged: check them before relying on
   the results.
6. **Hear objections**: "play the customer, the banker and the competitor for my project".
   You approve the opinions before they are saved; they appear in Results and in the report,
   labelled "simulated". They are neither market research nor a bank's approval: check them
   in the field. No assumption changes, and you can delete an opinion.

The same screen sets each tool to allow, ask or deny, shows the last 100 calls (without
their content) and disconnects every agent in one click. An agent sends what it reads to
**its own** AI provider, outside the app's control.

**`see` command**: for agents with a terminal. Install it from the same screen, then run
`see help`. It is in English and has the same tools, permissions and log as the MCP server.

## 7. Data and support

- Projects, runs and versions stay on your computer. Nothing is sent automatically.
- **Settings** → export the diagnostics: a local JSON file with keys, paths, emails and
  project names masked.

## 8. Troubleshooting

| Symptom | Action |
|---|---|
| Engine stopped | It restarts by itself. Otherwise restart it in **Settings**, then export the diagnostics |
| No result | Check that a completed **final** run exists |
| Export refused | The run must be final and completed |
| Different figures | Check the seed and engine version before comparing |
| Provider failing | Test the connection, check the key in the keychain |
| Agent does not connect | Open the app and enable **Settings → External agents**; copy the configuration line again after an update |
| Technical detail in French | Some engine errors keep a French detail after the translated sentence |
