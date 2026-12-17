# Tech Pack Guardian

**Catch factory drift before it becomes 10,000 wrong jackets.**

Tech Pack Guardian is a Forge app and Rovo agent for apparel product teams. It checks every factory sample round tracked in Jira against the garment tech pack in Confluence: measurements against size-by-size tolerances, material swaps against the bill of materials, and construction notes against the construction spec. Then it drafts the next-round revision request and records the review on the tech pack.

- **Jira issue panel:** verdict, tolerance dashboard, measurements table, material and construction findings with the factory's own words, one-click revision request.
- **Confluence macro:** sample round tracker for a tech pack, with a chart of the points of measure that keep drifting round after round.
- **Rovo agent + 8 actions:** ask "what did the factory change?" in Rovo chat. Every number comes from the deterministic engine, never from the model.
- **Rovo skill and MCP server:** the same tools, reusable by other Rovo agents and by external AI clients.
- **Teamwork Graph:** who owns the spec, who contributed, which teams and work items are connected.
- **Runs on Atlassian:** no external calls, no external LLM, all data stays in your site.

Architecture: [docs/architecture.md](docs/architecture.md). Design decisions: [DECISIONS.md](DECISIONS.md).

---

## For judges: install and try it in 3 minutes

### 1. Install

1. Open the installation link from the Devpost submission and install the app on **both Jira and Confluence** on the same site. You need site admin rights, because the Teamwork Graph scopes need an admin to approve them.
2. The first time you open any Tech Pack Guardian screen, click **Allow access** so the app can act as you. It only ever does what your own Jira and Confluence permissions allow.

### 2. Create the demo data (one click)

1. In Jira, open **Apps → Tech Pack Guardian**.
2. Under **1. Try it with demo data**, pick any Jira project and any Confluence space, then click **Create demo tech pack and sample rounds**.
3. This creates, as you:
   - a Confluence tech pack page, **HB-2611 Harbor Utility Jacket · Tech Pack**: 12 points of measure × 5 sizes with tolerances (some asymmetric), an 8-line bill of materials, 7 construction rules and a revision log;
   - the **Sample round tracker** macro, already on that page;
   - two Jira issues: **Proto sample · Round 1** and **Fit sample · Round 2**, each with the factory's measurement report and factory comments.

All companies, suppliers and codes in the demo data are fictional.

### 3. Things to try

| Where | What to do | What you should see |
|---|---|---|
| Jira, the **Fit sample · Round 2** issue | Expand the **Tech Pack Guardian** panel | Verdict **Revise & resubmit**. 3 of 33 measurements out of tolerance (A1 chest M +1.4, C1 shoulder M +0.8, C2 sleeve M −0.8 against an asymmetric −0.5/+1.0 tolerance), 2 at risk, E1 not measured. Note that A1 uses the factory's later re-measurement from a comment (61.4), not the report value (61.6). |
| Panel → **Materials & construction** | Read the findings | CF zipper swapped for a generic zipper (BOM ref VZ-5WR-2W), side seams at 10 SPI vs 12, hem single needle vs double needle coverstitch, plus the factory's open question about snap buttons. |
| Panel → **Next round** | Click **Create revision request** | A new Jira issue, "Revision request · Round 3 · …", with a corrections table, linked to the sample round and the tech pack. A findings comment is posted on the sample round. Clicking again won't create a duplicate. |
| Panel → **Next round** | Click **Log review on tech pack** | A new row in the tech pack's revision log in Confluence (the page version goes up). |
| Panel → **Connections** | Open the tab | Teamwork Graph results: page owner, contributors, linked work items (only what you can see). |
| Confluence, the tech pack page | Scroll to **Sample round tracker** (seeding adds it; on other pages, edit, type `/Sample round tracker`, publish) | Both rounds with verdicts, and the drift chart: C2 sleeve failed in both rounds. |
| Rovo chat (if Rovo is enabled on your site) | Open the **Tech Pack Guardian** agent on the Round 2 issue and ask "What did the factory change from the spec?" or "Draft the revision request" | Answers grounded in the same numbers as the panel, quoting the factory. It shows the draft and creates the request only after you confirm. |
| Your own data | On any Jira issue, paste a Confluence tech pack URL into the panel | Works with any page that has a points-of-measure table (POM/Code column, tolerance column(s), one column per size, any of cm/mm/in). |

Rovo is optional: every screen works without it. Rovo isn't available on free developer sites. If Rovo is off, the **Ask Guardian** button says so.

---

## Developer setup

Requirements: Node 22.23+ and the Forge CLI 16+.

```bash
npm install
npm test            # 62 unit + integration tests (vitest), no network
npm run demo        # runs the drift engine on the demo data offline
forge lint
```

Deploy and install (needs a logged-in Forge CLI):

```bash
forge register "Tech Pack Guardian"          # only for a fresh clone; rewrites app.id
forge deploy -e development
forge install --site <your-site>.atlassian.net --product jira -e development
forge install --site <your-site>.atlassian.net --product confluence -e development
# after a scope change:
forge install --upgrade --site <your-site>.atlassian.net --product jira -e development
```

For judges' installation link: run `forge deploy -e production`, then in the Developer Console open the app, go to **Distribution**, enable sharing and copy the installation link.

Live smoke test against a real site (runs the same orchestration over REST, Teamwork Graph skipped):

```bash
ATLASSIAN_SITE=https://<site>.atlassian.net ATLASSIAN_EMAIL=<you> ATLASSIAN_API_TOKEN=<token> \
  node scripts/site-smoke.mjs check SMP-2
```

### Project layout

```
manifest.yml               Forge modules: rovo:agent, rovo:skill, rovo:mcp, 8 actions,
                           jira:issuePanel, jira:globalPage, macro, jira:entityProperty
src/core/                  deterministic engine (pure functions, no Forge imports)
  techpack.js              Confluence storage XHTML -> POMs, BOM, construction, revision log
  factoryReport.js         Jira ADF -> measurements (tables + prose), materials, statements
  construction.js          SPI, seam allowance, stitch-type vocabulary
  drift.js                 tolerance evaluation, BOM/construction findings, verdict
  revision.js              revision request (ADF), findings comment, revision-log row
src/services/              Jira, Confluence, Teamwork Graph clients and orchestration
src/actions/               Rovo action handlers (also exposed as MCP tools)
src/resolvers/             UI Kit resolvers
src/frontend/              UI Kit screens (issue panel, global page, macro)
src/seed/demoData.js       demo tech pack and sample rounds
skills/spec-drift-review/  Rovo skill (SKILL.md), reusable by other agents
prompts/agent-prompt.md    agent instructions
test/                      vitest suites + in-memory fake Atlassian site
```

## Security and data

- All product calls run as the current user (`asUser`), so the app can never show or change anything the user couldn't.
- Agent inputs are treated as untrusted: issue keys and page IDs are validated, and Rovo's deterministic context wins over model-supplied values.
- Writes happen only on explicit user action. Revision request creation is idempotent.
- No external egress, no external LLM, no app-side storage of customer content. The only state is a small issue property linking a sample round to its tech pack.

## License

MIT, see [LICENSE](LICENSE).
