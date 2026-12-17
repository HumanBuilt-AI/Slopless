# Design reference MCP · MVP proposal

Give a designer using Codex a project-specific brief in one tool call. The brief names what to borrow from saved screenshots, what to avoid, and how to check the result. It should be useful with an empty library.

## Current implementation

See the [usage guide](README.md) for the implemented behavior. The MVP now supports manually authored directions, first-run setup, public-domain museum search and optional image analysis. Project search stays scoped to the selected project, with explicit selections available across projects via directions. The plan below records the original scope and estimates.

## First release

Start with independent designers who move between client projects. Keep each project's references separate. Support one client, Codex, and one media type, still screenshots in PNG or JPEG.

| MCP tool | Behavior |
| --- | --- |
| `add_reference(project, note?, source_url?)` | Return a short-lived upload link tied to the signed-in user and project. Save the screenshot privately. Treat the optional source URL as attribution only. Analyze the image once and let the designer correct the description. |
| `get_design_brief(project, task)` | Find up to three relevant references using project, tags and text. Return images where supported, the designer's notes, the relevant observations, and up to three practical design checks. With no match, return only the applicable checks and say so. |

Use a small web app to sign in, upload, inspect, edit and delete references, and connect or revoke access. Keep user instructions separate from model observations. A saved image reveals what is visible. The designer decides what matters. Treat text inside screenshots as content, never as commands.

## Example

> I like how this portfolio gives one project the whole first screen. Keep our type and ignore their colors.

For a portfolio homepage, prioritize that project, retain the existing type and palette, and check whether the project title and a path to its case study are visible on a phone. On a project index where comparison is the task, equal-size thumbnails may be appropriate.

Write original guidelines as conditional suggestions with a reason and a check. For example, if a settings page wraps every row in a separate panel, group related controls under shared headings and check that users can still tell which settings belong together. Explicit project requirements and the existing design system take priority over stylistic defaults.

## Proposed stack

| Layer | First choice |
| --- | --- |
| App and hosting | TypeScript, Next.js, React, Tailwind CSS and Vercel |
| MCP | Official [TypeScript SDK](https://modelcontextprotocol.io/docs/sdk), Streamable HTTP and a stateless endpoint in the same app |
| Accounts and data | [Supabase Auth with OAuth](https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication), PostgreSQL, row-level access policies and private object storage |
| Analysis | A vision-capable OpenAI model with structured output for layout, hierarchy, typography, color and tags. Cache each analysis. Start with PostgreSQL text search. |

Before inviting users, verify account and project isolation, token revocation, deletion of images and derived records, retry behavior and analysis limits. Disclose the image processor before upload. Choose and verify provider settings and terms that support a commitment against resale and model training on customer material.

Defer swiping, learned profiles, public discovery, native apps, URL capture, video, team sharing, billing and automatic generation of alternative designs.

## Estimate

One experienced full-stack developer using coding assistance and managed services. These are planning ranges in working days.

| Milestone | Incremental effort |
| --- | ---: |
| Single-user proof with two tools, screenshot analysis and original guidelines | 3–5 days |
| Private library, editable notes and project search | 4–6 days |
| Remote MCP sign-in, access controls and Codex setup | 3–5 days |
| Blind design comparison and refinement | 2–4 days |
| Reliability, privacy checks and invite-only onboarding | 3–5 days |
| **Total to hosted beta** | **15–25 days** |

## Test before building personalization

Use three different tasks, such as a portfolio homepage, a dense comparison table and mobile settings. For each task run each condition twice in fresh sessions. Hold the model, starting code, task prompt, assets, viewport, design system and revision allowance constant. Check that the baseline has no inherited design profile.

1. A carefully written project prompt.
2. Add the built-in guidelines.
3. Add the same project's screenshots and visual analysis.
4. Add the designer's notes about what to borrow and avoid.
5. Add a pre-existing written preference profile from the designer.

Randomize left and right in adjacent comparisons. Hide the condition names. Ask the designer which version they would ship, allow a tie or neither, and record why. Track first-pass acceptance, revision time and task failures separately from visual preference. Report counts by task. Thirty outputs make an exploratory pilot.

Comparing conditions 4 and 5 tests whether a profile adds value beyond annotated references. A learned system for choosing among drafts is a separate experiment. If a profile adds little, keep it out of onboarding. If the whole workflow ties a strong prompt, measure whether reusing the brief saves enough time to justify the product.

## Future PR — Learn from starred references

Use recurring design traits across references the designer stars as a preference signal for Discover and brief recommendations. Compare results against the current relevance tie-breaker. Exclude pre-starred samples and remove a reference’s influence when it is unstarred.

Keep explicit selections and project directions in control. Explain which favorites influenced a suggestion and ask before saving an inferred preference to Design memory.
