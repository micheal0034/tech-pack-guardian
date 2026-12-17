# Devpost submission: Tech Pack Guardian

> Draft for Michael to review and edit in his own voice before pasting into Devpost.

**Tagline:** Catch factory drift before it becomes 10,000 wrong jackets. A Rovo agent and Forge app that checks every sample round in Jira against the garment tech pack in Confluence.

**Category:** Apps for Specialized Industries (manufacturing: apparel)

**Bonus prizes:** Best Agents (Rovo/Assignable agents), Best apps with Teamwork Graph integration, Best app with Atlassian MCP

**Repository:** https://github.com/micheal0034/tech-pack-guardian

**Installation link:** https://developer.atlassian.com/console/install/2c9850be-a273-4e11-bbb5-bb7cfd99441d?signature=AYABeFf8ZF4VclHcyYdJW0Jj76oAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBcxyQXB9AbrA3%2B2uvgG1qfQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDIaxNcQ7lENBqW5guwIBEIA7hqq9yxS6Tdz9CHWFi2ZL51jXZZCA1lVoukinRWpnRykKJUksh8vfqD8JxNOdr2fIlWv47%2FTvxTLKZa0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEfMTVQJVqFwrLSsv8%2FxXMPAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDLr5kpt5Azaue0VGAgEQgDtAuNQV8zp2Dqk5uzp9qKOsCeOam3IWVM1ak56xS94MiDK8WZzH8%2BfJvc3V5%2FBrvKnsao4zsGM4fmnmPgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAQOu%2BIFu1LXoofAEOz%2BJsaYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy8GmaEivQoInIj2U8CARCAOzPnwaFDchlCHTVJeYoUOcKWmEx%2BoSOojsnNdVjLWS8gbnBVwO06Dfhj1WUSlF6ARgyxuriBhE9G288GAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIi6oJYsTsH%2FUosQ4mWsRc%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJvLSmfVN8V7ipE2UK%2Bo%2BCWX6EM%2FNLGbfgJ6%2FEFtexc4p7y0VMuSPWeqyZvTqFJtQT7YJc4Mdh6Df2LE6Xahl2VFDw%3D&product=jira&product=confluence

**Video:** _YouTube link_

**Repository:** _optional; link if published_

---

## Inspiration

I've spent years building software that turns garment sketches into tech packs, the spec documents factories sew from. The spec is never the problem. What happens after is: a factory sends a fit sample with a measurement sheet and a few comments like "used local zipper due to lead time" or "re-measured chest after pressing". A technical designer then compares that sheet, line by line, against a tech pack with a dozen points of measure across five sizes, each with its own tolerance.

Every missed deviation means another sample round (weeks of lead time plus sample and courier costs) or, worse, a defect that ships in bulk. The context needed to catch it already lives in Atlassian: the spec in Confluence, the sample rounds in Jira. Nothing connects them. Codegeist's theme, "context to ship with confidence", is exactly that gap.

## What it does

Tech Pack Guardian reads a garment tech pack from Confluence (points of measure with per-size specs and tolerances, bill of materials, construction rules, revision log) and the factory's feedback on a Jira sample-round issue (measurement tables in any layout or unit, plus comments). Then it:

- **Checks every measurement against tolerance in its direction.** Tolerances can be asymmetric. Each point is in tolerance, at risk (80% or more of tolerance used) or out of tolerance, with the exact correction ("Reduce A1 chest width (M) by 1.4 cm").
- **Uses the factory's latest word.** If the factory re-measures in a comment, that reading replaces the sheet value, and the source is shown.
- **Flags material swaps and construction changes,** quoting the factory: a generic zipper instead of the specified VZ-5WR-2W, side seams at 10 SPI instead of 12, single needle instead of coverstitch on the hem.
- **Lists missing measurements and open factory questions.**
- **Closes the loop:** one click creates the next-round revision request as a Jira issue, with a corrections table, linked to the sample round and the tech pack (never duplicated). It can post a findings comment and append the review to the tech pack's revision log in Confluence.
- **Remembers across rounds:** a Confluence macro tracks every sample round of a style and charts the points of measure that keep drifting. In the demo, the sleeve fails in both rounds.
- **Talks:** the Tech Pack Guardian Rovo agent answers "what did the factory change?", "draft the revision request" or "who owns this spec?" using the same deterministic results. It shows a draft and only creates after you confirm.
- **Knows who to involve:** the Teamwork Graph finds the tech pack's owner and contributors, the teams on its space and the work linked to the sample round.

Judges can try everything in minutes: one click on the app's Jira page creates a realistic tech pack and two factory sample rounds in their own site.

## How we built it

- **Forge, UI Kit, Node 22.** Modules: `jira:issuePanel`, `jira:globalPage`, a Confluence `macro`, `jira:entityProperty` (JQL-indexed link between rounds and tech packs), `rovo:agent`, 8 `action` modules, a `rovo:skill` and a `rovo:mcp` server.
- **A deterministic drift engine in pure JavaScript,** separate from all Forge code:
  - a header-driven parser for Confluence storage format, so column order, units, single or split tolerance columns and fractions all work;
  - an ADF extractor for Jira that reads wide and long measurement tables and inline readings like "A1 chest width M: 61.4 cm";
  - a construction vocabulary (SPI, seam allowance, stitch types, widths);
  - builders for the revision request (ADF), the findings comment and the revision-log row.
- **One orchestration layer** serves the UI resolvers and the Rovo actions, so the panel, the macro and the agent always agree.
- **Teamwork Graph** through curated queries (`confluencePageOwners`, `confluencePageContributors`, `atlassianTeamsBySpace`, `jiraWorkItemHierarchy`) via `asUser().requestTeamworkGraph`, with per-type graph scopes.
- **Runs on Atlassian:** no egress, no external LLM, no external storage. Every call runs as the user.
- **Tested:** 62 vitest tests, including an in-memory fake Atlassian site that runs seeding, analysis, revision creation, idempotency and revision-log updates end to end. A live smoke script exercises the same code against a real site.

## Challenges we ran into

- **Making the numbers trustworthy.** An LLM shouldn't do tolerance math. We split the work: the engine computes, Rovo explains and acts. The agent prompt and skill forbid any number that isn't in an action result.
- **Real-world tech packs are messy.** We moved from fixed positions to header-driven parsing, with unit conversion (cm/mm/in, fractions like 21½) and asymmetric tolerances.
- **The app reading its own comments.** Our findings comment quotes spec values, and the prose parser started reading them back as factory readings, quietly flipping failures to passes. Our tests caught it. The analyzer now skips its own comments, and a test guards it.
- **Teamwork Graph in Preview:** raw Cypher is closed to new apps, failures can come back as HTTP 200, and operation names must be prefixed. We used curated queries, made each lookup independent and surface failures as notes instead of empty results.
- **No Rovo on free developer sites.** We made sure every capability works in the UI without Rovo, and the agent adds conversation on top.

## Accomplishments that we're proud of

- A real end-to-end loop: Confluence spec → Jira factory feedback → findings → revision request → Confluence revision log.
- An agent that can't make up a measurement.
- Works on your own tech packs, not just the demo: paste any Confluence tech pack URL into the panel.
- One-click demo data so judges see value in under three minutes.
- Zero egress, permission-respecting and retry-safe writes.

## What we learned

- The value of an agent in an industry workflow comes from grounding it in deterministic, explainable results.
- Teamwork Graph curated queries make "who should approve this?" a one-call answer.
- UI Kit is now rich enough (tables, tabs, charts, lozenges) to build a polished product without Custom UI.

## What's next

- Photo evidence: attach factory sample photos and link findings to them.
- Grading checks: verify the size-to-size grade rules in the spec itself.
- PDF and spreadsheet measurement sheets as attachments.
- Automation rules: re-check and notify the spec owner when the factory comments.
- Supplier scorecards from the history of rounds per factory.
- A Marketplace listing.

## Built with

Atlassian Forge, Forge UI Kit (@forge/react), Rovo agents, Rovo actions, Rovo skills, Rovo MCP, Teamwork Graph API, Jira Cloud REST API, Confluence Cloud REST API v2, Atlassian Document Format, JavaScript, Node.js 22, node-html-parser, Vitest

---

## How it meets the technology requirement

- Forge app with `manifest.yml` and these Forge modules: `rovo:agent`, `rovo:skill`, `rovo:mcp`, 8 `action` modules, `jira:issuePanel`, `jira:globalPage`, `macro` (Confluence), `jira:entityProperty`, plus `function` modules.
- Integrates **Jira** (reads sample-round issues and comments, creates revision requests, links, comments, entity properties, JQL), **Confluence** (reads and updates tech pack pages through REST v2, macro), **Rovo** (agent, actions, skill, MCP) and **Teamwork Graph** (curated queries).
- Built from scratch during the submission period. Deployed and eligible for Runs on Atlassian.

## Bonus prize write-ups

**Best Agents (Rovo).** The Tech Pack Guardian `rovo:agent` uses 8 `action` modules: get-tech-pack, analyze-sample-round, review-style-history, find-related-context, draft-revision-request, create-revision-request, log-review-on-tech-pack and link-tech-pack. Five read-only actions are packaged as a reusable `rovo:skill` (`spec-drift-review`) that other agents can invoke as tools. Actions take Jira/Confluence context automatically, validate model-supplied inputs, run as the user and return compact, quotable JSON. CREATE is idempotent, and the agent shows a draft and asks for confirmation before creating.

**Best Teamwork Graph integration.** The app consumes the Teamwork Graph through four curated queries via `asUser().requestTeamworkGraph`, using per-type scopes (`read:graph:page:confluence`, `read:graph:issue:jira`, `read:graph:user:atlassian`, `read:graph:team:atlassian`, `read:graph:space:confluence`, `read:graph:issue-status:jira`):
- tech pack owners and contributors, used to answer "who approves this material swap?";
- teams attached to the tech pack's space;
- work items linked to the sample round.

These appear in the issue panel's Connections tab and the Confluence tracker, and the agent can call them through find-related-context.

**Best app with Atlassian MCP.** A `rovo:mcp` module exposes six tools (the five read-only ones plus create-revision-request) at `https://mcp.atlassian.com/forge/<appId>` once an admin enables it, so a sourcing manager can ask an external AI client "which of my styles have sleeve issues?" against their own Atlassian data, with their own permissions. `skills/spec-drift-review/SKILL.md` is an open, MIT-licensed skill file for third-party agents.

## Setup instructions for judges

See README.md → "For judges". In short: install on Jira and Confluence on the same site, then Jira → Apps → Tech Pack Guardian → pick a project and space → **Create demo tech pack and sample rounds** → open the Round 2 issue.
