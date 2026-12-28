# Creative Loop Phase 3

A connected MCP agent previews and starts an autonomous session. A private queue consumer or standalone Node process reads the approved work from the existing loop record. It keeps going after the client disconnects. Open **Creative history** to see the concepts, compare artwork, read critiques or stop the run. Your final pick stays separate from the director’s ranking.

## Choose the services independently

For autonomous `start_creative_loop`, choose `director_provider` (`claude` or `gemini`) for the plan and all critiques. Choose `provider` (`openai` or `gemini`) for images. Either director works with either image service. Omit `director_provider` to use the server default. Agent-led sessions omit it. A change to the approved model or image provider requires a new preview. Workers keep the approved model even if the default changes and stop if its configuration becomes unavailable.

Gemini direction uses Google’s Gemini 3.6 Flash for structured text and visual reviews. Gemini images use Nano Banana 3. Each has separate spending profiles and estimates. The preview and status expose `director_provider` and `director_requests`. Existing Claude fields remain available for Claude sessions.

## Free preview

> Use my Slopless project Half Acre Club. Get a design brief for a pea shoot subscription poster. Select one botanical reference and show it to me. Preview start_creative_loop with execution autonomous, save_history true, checkpoint final, provider gemini, director_provider gemini, one concept, no refinements, max_calls 1 and target 90. Show both provider limits, what will be shared and the estimated cost. Preview only. Do not start or generate.

A preview checks the current selection without saving or contacting either paid API. An approved single-image session can use one image request and two director requests. The pilot allows at most four image attempts and five director requests per session. The one planning request covers all concepts. Each returned image gets one critique. Charges depend on the selected providers. Optional estimates multiply configured unit prices by the maximum number of requests. Missing prices stay unknown. The [shared $10 spending guard](spending.md) applies across sessions in addition to these request counts. Paid work stays blocked until prior charges and maximum costs are verified. Set provider spending controls before enabling the pilot.

After explicit approval of the plan, sharing, saving and both charges, the agent repeats the arguments with the returned `preview_id`, `action: "start"` and `approved: true`. The ID binds the owner, previous revision, brief, original image hashes, settings and quote. It prevents a stale or duplicate start. The client still asserts user approval, so keep MCP confirmation enabled. The agent may check `creative_loop_status` or stop using `stop_loop_id`. It cannot submit scores or generation steps for an autonomous session. Existing agent-led runs remain the default.

## Vercel production

The hosted MCP server publishes the account and loop IDs after an approved start. The private slopless-creative queue consumer performs one step at a time, using the saved revision to reserve each paid request. Delivery repeats are safe. A stale message cannot advance another session. The queue expires messages after one hour. If the initial publish cannot be confirmed, check history before doing anything else. The server attempts to stop that session.

Use the existing production Supabase settings, both pilot lists, an image provider key and at least one director. Keep the lists empty in previews. For Claude via Vercel AI Gateway, use an ID such as `anthropic/claude-sonnet-4.6`. The function uses its Vercel OIDC identity and restricts routing to Anthropic. The preview discloses Gateway processing. This option requires available Gateway credits or billing. For direct Anthropic instead, configure a direct model ID and a server-only Anthropic key. Do not run a second poller for accounts on the queue.

Deploy the app and vercel.json together. Verify the free preview with a signed-in pilot account before any paid test. Watch Creative history during a separately approved run. Removing an account from a future deployment does not cancel an already approved run. Stop the session first.

## Standalone worker outside Vercel

Use the same revision as the web app, Node 24 or later, and `npm ci --include=dev` for the TypeScript runner. Use a **separate, always-on server process** for hosted runs. Deploying the Next.js website alone will not start the worker. Local SQLite testing uses simulated providers. Without the shared ledger all paid work stays blocked.

1. Apply the library, history and spending migrations, including the Gemini spending floors. Keep the web and worker environments on the same Supabase project. Keep preview environments separate.
2. Set the following server environment variables in your hosting platform. The standalone worker reads its process environment. It does not load a Next.js environment file automatically.
3. Start `npm run creative:worker` on the worker host. Enable the web allowlist only when the worker is ready. Restart the web app, refresh the MCP connection and try the free preview above.
4. Check Creative history after an explicitly approved test. The worker polls every ten seconds when idle. For an external scheduler, `npm run creative:worker -- --once` processes at most one step per configured account. Allow time for provider calls and schedule often enough to finish within the one-hour session window.

| Setting | Where | Purpose |
| --- | --- | --- |
| `SLOPLESS_IMAGE_USERS`, `SLOPLESS_AUTONOMOUS_USERS` | Both | Comma-separated account UUIDs. The pilot requires membership in both lists. Use only `local` for trusted SQLite testing. |
| `SLOPLESS_DIRECTOR_PROVIDER` | Both | Optional default, `claude` unless explicitly set to `gemini`. |
| `GEMINI_API_KEY` | Both | Required for Gemini direction even with OpenAI images. |
| `SLOPLESS_CLAUDE_MODEL` | Both | Claude model ID with vision and forced tool use, direct or through the Gateway. |
| `ANTHROPIC_API_KEY` | Worker only | Direct Claude planning and critique. |
| `OPENAI_API_KEY` or `GEMINI_API_KEY` | Both | Match the approved image providers. |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Both, hosted only | Existing project URL and server-only secret. The worker scopes all reads and writes to its configured owner. |
| `SLOPLESS_DATA_DIR` | Both, local only | Same absolute directory for the single-user SQLite library. Leave hosted settings unset. |
| `SLOPLESS_GEMINI_DIRECTOR_ESTIMATE_USD`, `SLOPLESS_CLAUDE_ESTIMATE_USD`, `SLOPLESS_OPENAI_ESTIMATE_USD`, `SLOPLESS_GEMINI_ESTIMATE_USD` | Both, optional | Average per-request estimates for the preview and history. |

Never put secret keys into a prompt, a public variable, source control or an image. The server sends the saved brief and approved references to the selected director. The director sees each generated WebP during review. The image provider receives the prompt and selected references. A refinement also includes the strongest eligible source WebP. If all prior attempts were disqualified, the worker starts a correction from the references without reusing rejected pixels. A changed or missing reference interrupts the job. Branch prompts remain agent-led in this pilot.

## Recovery and shutdown

Each paid operation reserves a revision before contacting a provider. Concurrent workers cannot both claim the same call. Failed requests, invalid critiques and claims stranded for five minutes stop the session without a paid retry. Check both provider dashboards before deciding to start a new session. Stopping a run prevents the next claim. An already reserved operation can still cost money and its late result will be discarded. Disable new admissions on the web server first, then finish or stop outstanding sessions before removing worker credentials.

Run `node --import tsx --test tests/autonomous.test.ts` to exercise disconnects, restarts, storage isolation, spending limits and interrupted work with fake providers. The browser checks live in `tests/creative-history.spec.ts`.
