# Decisions

## What the rules and past winners told us

- **Stage 1 is pass/fail on fit:** a Forge app with a manifest and at least one Forge module, integrating Jira, Confluence, JSM, Bitbucket, Teamwork Graph or Rovo. We use Jira, Confluence, Rovo and Teamwork Graph.
- **Stage 2 weighs five criteria equally:** Technological Implementation, Design, Potential Impact, Innovation and Presentation. The Technological Implementation wording explicitly penalizes "a shallow wrapper or a single hardcoded demo path", so the engine has to work on any reasonably formatted tech pack, not just the demo.
- **Judges must be able to install it** from an install link and have it work as shown in the video. That pushed us toward one-click demo seeding and graceful behavior without Rovo.
- **A submission can win one Grand Prize plus one Bonus Prize.** Qualifying for several bonuses doesn't stack, but it widens the chances.
- **What past winners had in common (2023–2025):** a specific real problem from the builder's own domain (Compliant Workflows, FleetOps), the newest platform features (Rovo agents in most 2024–25 winners), several Atlassian products combined, zero-friction setup (FleetOps auto-creates sample data), data kept on Atlassian (Secure Notes, Frank), and visible engineering quality (tests, guardrails on AI output).

## Concept: keep "Tech Pack Guardian", sharpened

We kept the proposed concept because it scores on every criterion:

- **Impact:** the sample-round loop (proto → fit → PP → TOP) is where apparel lead time and money go. Each extra round costs weeks plus sample and courier costs. Today a technical designer compares factory measurement sheets with the spec by hand. Drift that slips through becomes bulk production defects.
- **Innovation:** we found no Marketplace or Codegeist app that reads a garment tech pack and checks factory feedback against it.
- **Domain credibility:** Michael's background (CTO of an AI sketch-to-tech-pack company) makes the pitch authentic. All code here is new. No ThreadChain code or data.
- **Specialized Industries (manufacturing)** is named in the category, which is less crowded than Software Teams.

We sharpened it in three ways:

1. **Deterministic engine plus agent, not agent alone.** Tolerance math must be exact and auditable. The engine computes. Rovo explains, drafts and acts. This answers the "shallow wrapper" concern and gives a responsible-AI story (no hallucinated measurements). It also means the app delivers full value on sites without Rovo, which matters because free developer sites don't have Rovo.
2. **Close the loop:** don't stop at findings. Create the next-round revision request (idempotent), post a findings comment, and append to the tech pack's revision log in Confluence.
3. **Cross-round memory:** the Confluence tracker shows points of measure that fail in more than one round (C2 sleeve in the demo), which a human reviewing one sheet at a time misses.

## Technical choices

| Choice | Why |
|---|---|
| UI Kit (`@forge/react`) instead of Custom UI | Native Atlassian look (Design criterion), charts built in, smaller attack surface, Runs on Atlassian eligible. |
| Header-driven table parsing | Real tech packs vary: column order, single ± or separate −/+ tolerance columns, units in headers, inch fractions. Position-based parsing would be a "single hardcoded demo path". |
| Factory data from both tables and prose | Factories send measurement sheets and then correct them in comments ("re-measured A1 after pressing: 61.4"). The latest reading wins and keeps its source. |
| Issue entity property + `jira:entityProperty` index | Lets the tracker find every round of a style with JQL and stores the idempotency key for revision requests. No external database. |
| Rovo agent + `rovo:skill` + `rovo:mcp` over the same 8 actions | One implementation qualifies for the Agents bonus ("reusable rovo:skill and rovo:action modules") and the MCP bonus, and the open SKILL.md can be reused by third-party agents. |
| Teamwork Graph through curated queries only | Raw Cypher is unavailable to new apps. Persisted queries need registration from a browser session. Curated queries (`confluencePageOwners`, `confluencePageContributors`, `atlassianTeamsBySpace`, `jiraWorkItemHierarchy`) work from Forge `asUser()` with per-type scopes. Operation names are prefixed (`techpackguardian_*`) as the API requires. Each query is independent and failures are reported as notes, never hidden. |
| No Forge LLM, no external LLM (Gemini key not used) | Rovo covers the language side. Zero egress keeps the app in Runs on Atlassian and avoids LLM cost and data-residency questions for factory data. |
| `asUser` for every call | Respects Jira and Confluence permissions. Rovo context (issue, page, account) beats model-supplied inputs. |
| Skip the app's own comments when analyzing | Found during testing: the findings comment quotes spec values, which the prose parser would otherwise read back as factory readings. |
| Node 22 runtime | Matches local tooling. The Forge CLI 16 needs Node 22.23+, so local Node was updated within the 22 line. |

## Bonus prize targets

1. **Best Agents** (primary): `rovo:agent` with 8 `action` modules, plus a reusable `rovo:skill`.
2. **Best Teamwork Graph integration:** consumes Teamwork Graph through four curated queries.
3. **Best app with Atlassian MCP:** a `rovo:mcp` module exposes 6 tools at `https://mcp.atlassian.com/forge/<appId>`, plus the open SKILL.md.
4. **Marketplace:** not pursued unless Michael decides to list it (needs his approval and a vendor account).

## Known limits (honest)

- BOM and construction detection is rule-based (substitution phrases, area and component matching, a stitch vocabulary). It catches explicit statements and leaves subtle ones to the agent's reading of the quotes returned by the actions.
- One sample size per round is treated as the primary size (from "Sample size:" in the description, else the tech pack's base size). Graded sizes are still checked when reported.
- Teamwork Graph is in Preview. Results depend on admin-granted scopes and on indexing delay for new content.
