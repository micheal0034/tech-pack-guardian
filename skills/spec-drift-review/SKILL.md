---
name: spec-drift-review
description: Review a garment factory sample round against its tech pack. Use when someone asks whether a proto, fit, PP or TOP sample matches spec, what the factory changed, which measurements are out of tolerance, or wants a revision request for the next sample round.
compatibility: Jira and Confluence on the same Atlassian site. Tech pack page needs a points-of-measure table with tolerance and size columns.
license: MIT
allowed-tools: get-tech-pack analyze-sample-round review-style-history find-related-context draft-revision-request
---

# Spec drift review

Use this skill to check a sample round (a Jira issue holding the factory's measurement report and comments) against its tech pack (a Confluence page).

## Steps

1. Call `analyze-sample-round` with the Jira issue key, or with no input when the user is on the issue.
   - `ok: false` with "No tech pack is linked": ask for the Confluence tech pack URL.
   - Otherwise read `verdict`, `outOfTolerance`, `atRisk`, `bomDeviations`, `constructionDeviations`, `notMeasured` and `factoryQuestions`.
2. Report the verdict first, then a table of `outOfTolerance` rows: POM, name, size, spec, measured, delta, tolerance.
3. List each BOM and construction deviation with the factory's own words from `quote`.
4. If the user asks what the spec says, call `get-tech-pack`.
5. If the user asks about trends or recurring problems, call `review-style-history` and highlight `recurringProblems` with more than one failure.
6. If the user asks who owns the spec or who should approve a change, call `find-related-context`. It reads the Atlassian Teamwork Graph. Only name people it returns.
7. To prepare the next round, call `draft-revision-request` and show `draftMarkdown`. It creates nothing.

## Rules

- Every number must come from a tool result. Never invent measurements, tolerances, suppliers or people.
- Tolerances can be asymmetric (for example -0.5/+1.0). A measurement is out of tolerance when the delta exceeds the tolerance in its direction. "At risk" means 80% or more of the tolerance is used.
- Use the unit the tools return (usually cm).
