# Architecture

```mermaid
flowchart LR
  subgraph Atlassian["Atlassian Cloud (Runs on Atlassian, no egress)"]
    subgraph Confluence
      TP["Tech pack page<br/>POM + tolerances, BOM,<br/>construction, revision log"]
      MAC["Macro: Sample round tracker"]
    end
    subgraph Jira
      SR["Sample round issues<br/>factory measurement tables + comments"]
      PANEL["Issue panel: Tech Pack Guardian"]
      HOME["Global page: setup, demo data,<br/>style review"]
      PROP[("Issue entity property<br/>techpackGuardian (JQL-indexed)")]
      RR["Revision request issue<br/>(next round)"]
    end
    subgraph Rovo
      AGENT["rovo:agent<br/>Tech Pack Guardian"]
      SKILL["rovo:skill<br/>spec-drift-review"]
      MCP["rovo:mcp<br/>external AI clients"]
    end
    TWG[("Teamwork Graph<br/>curated queries")]

    subgraph Forge["Forge functions (Node 22)"]
      RES["UI resolvers"]
      ACT["8 Rovo actions"]
      ORCH["Guardian orchestration"]
      subgraph Core["Deterministic drift engine (pure JS, unit-tested)"]
        P1["Tech pack parser<br/>(storage XHTML)"]
        P2["Factory report extractor<br/>(ADF tables + prose)"]
        D["Drift analysis<br/>tolerance, BOM, construction"]
        W["Revision request + log builders"]
      end
    end
  end

  PANEL --> RES
  HOME --> RES
  MAC --> RES
  AGENT --> ACT
  SKILL --> ACT
  MCP --> ACT
  RES --> ORCH
  ACT --> ORCH
  ORCH --> Core
  ORCH -- "asUser REST" --> TP
  ORCH -- "asUser REST" --> SR
  ORCH --> PROP
  ORCH -- "create + link" --> RR
  ORCH -- "append row" --> TP
  ORCH -- "requestTeamworkGraph (asUser)" --> TWG
```

## Request flow (issue panel or agent)

1. Resolve which tech pack the sample round belongs to: the `techpackGuardian` issue property, else a Confluence link in the description, else a remote link.
2. Read the page (Confluence v2, storage format) and parse it by table headers into POMs with per-size specs and asymmetric tolerances, BOM lines, construction checks (SPI, seam allowance, stitch type, widths) and the revision log.
3. Read the issue description and all comments (ADF), skipping the app's own findings comments. Extract measurement tables (wide or long layout, any unit), inline readings ("A1 chest width M: 61.4 cm"), "materials used" tables and statements. A later reading overrides an earlier one.
4. Compare: each reading against spec ± tolerance in its direction (PASS / AT_RISK at 80% or more of tolerance / FAIL), POMs not measured at the sample size, substitutions that name a BOM component or code, construction statements that contradict a requirement for the same area, and open factory questions.
5. Present (UI) or return a compact JSON result (agent). Writes happen only on explicit user action: create the revision request (idempotent), post a findings comment, or log the review on the tech pack.

## Why the numbers never come from the LLM

The agent calls actions that run the deterministic engine and returns its results with quotes and sources. The prompt and skill forbid stating any number that isn't in an action result. The same engine powers the UI, so the panel and the agent always agree.
