# Video plan: Tech Pack Guardian (target 3:30, hard limit under 5:00)

You record and narrate this yourself. These are shots and talking points, not lines to read. Speak as the person who has lived this problem.

**Before recording**
- Use a site with Rovo for shot 6. Free developer sites don't have Rovo. Run `forge site provision`, then deploy and `forge install` to that demo site, or use any site with Rovo enabled.
- Seed fresh demo data (Jira → Apps → Tech Pack Guardian), or reuse SMP-1 and SMP-2 if no revision request has been created yet.
- On the tech pack page, insert the **Sample round tracker** macro ahead of time, or do it live in shot 5.
- Browser at 1440p or 1080p, zoom 110–125%, notifications off, bookmarks bar hidden.
- Music: none, or royalty-free only. No third-party logos or trademarks on screen (the demo brands are fictional).

---

### Shot 1: The hook (0:00–0:25)
**Screen:** you on camera, or the tech pack page scrolling slowly over the points-of-measure table.

Talking points:
- Who you are, in one line: you've spent years building tools that turn garment sketches into tech packs.
- The pain: "A factory sends a fit sample and a measurement sheet. Someone compares it line by line against a dozen measurements across five sizes, each with its own tolerance. Miss one and you pay for another sample round, or ship ten thousand wrong jackets."
- "The spec lives in Confluence, the sample rounds live in Jira, and nothing connects them. So I built Tech Pack Guardian."

### Shot 2: The two sides of the problem (0:25–0:50)
**Screen:** the Confluence tech pack (POM table with Tol − / Tol + columns, BOM, construction), then the Jira Round 2 issue with the factory's measurement table and comments.

Talking points:
- Point out a real-world detail: the sleeve tolerance is asymmetric (−0.5 / +1.0).
- Read one factory comment aloud: "used a generic #5 coil zipper instead of VZ-5WR-2W due to lead time." That's how drift actually arrives: buried in a comment.

### Shot 3: The verdict in one glance (0:50–1:40)
**Screen:** expand the Tech Pack Guardian panel on the Round 2 issue.

Show and say:
- The verdict lozenge **Revise & resubmit** and the tiles: 85% in tolerance, 3 out, 2 at risk, 1 material swap, 2 construction, 1 not measured.
- Measurements tab: A1 chest M +1.4, C1 shoulder +0.8, C2 sleeve −0.8 against the asymmetric tolerance.
- Point out the A1 source says **comment**: the factory re-measured after pressing (61.4), and Guardian used the latest reading, not the sheet value.
- Toggle "Only show problems" off and on. Scroll to the tolerance-used bar chart.
- Key line: "These numbers come from a deterministic engine, not from an AI guess. Same input, same answer, every time."

### Shot 4: What the factory changed (1:40–2:05)
**Screen:** Materials & construction tab.

Talking points:
- The zipper swap, with the factory's own words quoted next to the spec.
- Side seams at 10 SPI vs 12, hem single needle vs coverstitch: "this is the stuff that comes back as returns."
- The open factory question about snap buttons doesn't get lost.

### Shot 5: Close the loop (2:05–2:45)
**Screen:** Next round tab → **Create revision request** → open the new issue → back → **Log review on tech pack** → open the Confluence page.

Talking points:
- One click: the next-round request, with a corrections table, linked to the sample and the spec. Click again and it won't duplicate.
- The findings comment on the sample round, for the factory and the team.
- The revision log row appears on the tech pack in Confluence: the spec now remembers what happened.
- Scroll to the Sample round tracker macro: the C2 sleeve failed in both rounds. "That's a pattern problem, not a sewing problem, and you only see it across rounds."

### Shot 6: Ask the agent (2:45–3:20)
**Screen:** Rovo chat on the Round 2 issue → pick **Tech Pack Guardian**.

Prompts to type (pick two):
1. "What did the factory change from the spec?"
2. "Who owns this tech pack?" (Teamwork Graph)
3. "Which measurements keep failing across rounds?"

Talking points:
- It answers with the same numbers as the panel and quotes the factory.
- It knows who owns the spec, from the Teamwork Graph.
- Mention once: the same tools are a reusable Rovo skill and an MCP server, so other agents and external AI clients can use them, with the user's own permissions.

### Shot 7: Why it matters, and close (3:20–3:40)
**Screen:** back to the panel, or you on camera.

Talking points:
- Who it's for: technical designers, product developers and sourcing managers at apparel brands, and any manufacturer whose spec lives in Confluence.
- Trust: runs entirely on Atlassian, no external AI, nothing leaves your site, respects permissions.
- Try it: one click creates a full demo in your own site.
- Closing line in your own words, for example: "Fewer sample rounds, fewer surprises in bulk. Tech Pack Guardian."

---

**Checklist for the upload**
- Under 5 minutes. Public on YouTube. Title: "Tech Pack Guardian: Codegeist 2026".
- Show the app working, not slides. Shots 3–6 must be live.
- Mention the category (Specialized Industries) and the bonus features (Rovo agent and skill, Teamwork Graph, MCP).
