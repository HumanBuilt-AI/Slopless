# Slopless

A project-based screenshot library and MCP server for designers working with coding agents. Start with a task and choose references in order, or let Slopless suggest up to three. Named projects also show other images as separate previews.

## Run on one Mac

Use Node 24 or 26 and npm. The local app uses Node's built-in SQLite module. No account or API key is required.

```sh
npm ci
npm run dev -- --port 3217
```

Open [Slopless](http://127.0.0.1:3217). The guided tour is skippable, and **Replay the tour** in the account menu runs it again. Choose an example or upload a screenshot, identify the details you want to borrow, and try a task. The preview uses the same brief generator as the MCP server. **Copy for connected agent** prepares a request for your connected agent. **Copy for any AI chat** exports the written brief. Attach the PDF and production originals, or unzip **Brief + assets** and attach images directly. [Portable brief guide and compatibility](docs/portable-brief.md).

## Finish Slopless setup

Open **Get started** in the sidebar for the checklist. Once setup is done or hidden, it lives in the account menu at the bottom of the sidebar. Save at least one image of your own, edit your default Direction, and preview a brief that includes a personal reference. The checklist recognizes saved preferences, avoidances, approved decisions and selected references on the default Direction. Starter examples alone won't complete the personal reference step. You can hide the sidebar reminder anytime.

Reference and Direction progress comes from the library. Brief completion and dismissal stay in this browser, separately for each account or local library. These flags contain no prompt text or reference IDs. Gut Check, connecting an agent and adding a profile photo are optional.

Choose **Copy test prompt** in a generated brief to ask Claude Code or Codex to read that same task and selection without editing files. Check the library, Direction, reference names and images the agent reports receiving. Copying the prompt doesn't verify a connection.

## Directions and projects

A **direction** is a reusable set of preferences, avoidances and up to 12 selected references. You decide what each reference contributes. A **project** holds a library for a particular job. Uploads stay in their own project unless you deliberately include them in a direction used elsewhere. Connected clients have access to the account's projects and directions.

1. **Directions** starts with **House style**, which was called Master before. Older prompts that name Master still find it until you rename it. Edit it or make a different direction your default. A tour replay creates a separate draft after your first save.
2. Open any project and choose **Design direction** to pin a direction. Select **Default** to follow future changes to the workspace default.
3. In **Build brief**, a named direction applies once. The brief shows which setting won, what was selected and why. The optional project expands the search beyond your chosen examples.
4. In **Discover**, choose Google Images, Mobbin or Cosmos and submit a phrase. Open an image to preview it or use **+** to review the thumbnail with its source URL before saving. Only save images you have permission to use. For a higher-resolution copy, paste or drop a PNG or JPEG up to 4 MB.

### Spin up a profile

**Spin up a profile** turns saved references into a direction. Start from a project, or from **Directions** to mix projects, star selections, a folder or a .zip. Slopless lists what each image says about color, type, layout, imagery, mood and details, plus what repeats across them. Check up to 16 lines, name the profile and save. From a project, it's assigned to that project unless you untick it.

`src/lib/profile.ts` builds the lines in the browser from notes and descriptions that are already saved, so no model is called. Images with only measured colors can be described in the same step, which uses OpenAI. A folder or .zip is unpacked in the browser by `src/app/collection.ts`, up to 200 images at a time, and goes through the normal upload form.

Each saved line keeps the IDs of the references it came from in the direction's `learned` list. They appear with their images in the direction editor, Point of View and brief preview, and as `from_references` in the MCP response. Deleting an image removes it as evidence but keeps the line.

### Point of View

**Point of View** is one scrolling page for each direction. Open it from **Directions**, where the default direction shows its poster. It opens on a poster made from the library's own references, walks past those references in 3D to a wall of what the person keeps saving, and ends with the written direction. The walk's titles are short phrases taken from the direction's Prefer text. Chosen references lead, followed by starred ones, then one from each project in turn. Gut Check belongs to the default direction, and its suggestions change the corners, color, type and spacing of that poster. The page also points out where Gut Check and the written direction disagree.

[Desktop preview](docs/point-of-view/desktop.jpg) · [Phone preview](docs/point-of-view/phone.jpg)

Everything is worked out in the browser from saved data in `src/lib/point-of-view.ts`. No model is called and nothing new is stored. The page needs three references. With reduced motion turned on, the walk is left out and the wall follows the poster.

### Gut Check

Gut Check never runs out. Rate designs with the arrow keys or swipe left, up or right, and stop whenever you like. Single designs alternate with side-by-side choices, where only one trait differs. A single design is matched with a different one a few cards later that has the opposite trait, so nothing looks like a repeat. A layout returns only after most of the other 39 have been shown.

About a third of all cards are real designs: posters, book covers and textiles from the Library of Congress and the Art Institute of Chicago, plus website themes and apps with open licenses. Each one shows its maker and links to its source. They appear as single cards, are matched the same way and return only after about 100 others. Side-by-side choices keep the drawn designs, because those can differ in exactly one trait. Undo steps back up to 20 ratings, and Inspect opens a design at full size.

`src/lib/gut-art.ts` draws the designs as SVG in the browser from 40 tasks, 10 traits, 24 palettes and several backgrounds and typefaces. `src/lib/gut-layouts.ts` holds one layout per task from the thirteenth on. Add an entry there and a name in `src/lib/gut-deck.ts` to make more. `src/lib/gut-pairs.ts` decides which traits each layout can show. `src/lib/gut-session.ts` picks the order and scores each vote.

`src/lib/gut-photos.ts` lists the real designs with their credit, source and hand-labeled traits. To add one, save it as `public/gut/<id>.webp`, up to 1000 pixels on its longest side, and add an entry. Leave out any trait that is a close call. Use only images whose license allows it, and list the license in [Third-party notices](THIRD_PARTY_NOTICES.md).

For each matched pair, Slopless subtracts the two ratings (0, 1 or 2). A direct comparison contributes one point toward the chosen version. Ties add nothing. A trait becomes a suggestion once it leads by at least two points and by a quarter of its total. Older evidence is halved as the tally grows, so recent taste can win. Visual preferences are separate from usability priorities. Choosing vague labels, inconsistent typography or competing actions never recommends those problems.

Ratings save every few votes and when the window closes. They add up on the server through the `gut-add` action, so a stale tab cannot overwrite them. The running tally per trait and the last five winning designs for each side of it are stored in the library's Directions settings. A design is stored as the few settings it is drawn from, not as an image. **Your picks** and **Directions** show those designs beside what they taught it. Ratings from before this was added have no designs to show. Earlier 12 and 30 design rounds become the starting tally. Connected OAuth clients with read access to Directions can also read those settings. **Your picks** shows what it has learned, pauses it or starts over. Hosted previews keep changes in the browser to protect shared production settings.

What it learns belongs to the default direction, which is House style unless you change it. The summary appears in automatic briefs that use that direction, even without a project. Briefs that use another direction leave it out. The MCP response includes only the inferred suggestions in `gut_check`. Clients that read structured results also get the full written brief in `brief_text`, including the priority rules, Direction and review checks. It never expands folder scope, changes stars or adds quiz images. Explicit selections in `only` mode and `include_analysis: false` omit the summary. Task requirements, brand rules, Directions and reference notes take precedence.

The three characters on the vote buttons are in `src/app/votes.tsx`. Each is a stack of still layers from `public/votes`, moved with CSS. They look toward the pointer and react on hover and after a vote. The line under the buttons never comments on a design before one.

### Discover sources and privacy

- Set `SERPAPI_API_KEY` in the server’s private `.env.local` or hosting environment and restart. Each submitted search can use a SerpApi credit. Mobbin and Cosmos restrict Google Images to publicly indexed pages on those domains. Coverage varies.
- Typing stays local. Only the submitted search and site restriction go to SerpApi for Google Images. No private library data is included. The server loads previews from Google or SerpApi. **Paste image** requests clipboard access on click.
- **For You** ranks nine bundled designs by tags shared with starred references on this device. Starter designs remain available in onboarding. Switching sources keeps the query and reuses matching results while Discover is open. **Art Institute of Chicago** sends your query to the [museum](https://api.artic.edu/docs/) for public-domain artwork.

[Desktop preview](docs/discover/desktop.jpg) · [Phone preview](docs/discover/phone.jpg)

### Design memory

In **Directions → Edit → Design memory**, enter only decisions you want to approve for future work. Save the direction to remember them. A direction accepts eight distinct lines of up to 180 characters each. Remove a line and save again to forget it in future briefs.

These decisions apply to every project that uses this direction. Give a project its own direction to keep its decisions separate. A one-time override uses only the selected direction’s memory. Decisions are visible in previews, exported settings and MCP briefs, including when automatic image analysis is off. The MCP server cannot add decisions. Reviews, stars and reference selections never become memory automatically.

## The paintbrush helper

The paintbrush in the corner of the library answers questions about Slopless, its terms, MCP servers and coding agents. Its knowledge lives in [helper-knowledge.ts](src/lib/helper-knowledge.ts). Update the matching topic when a feature, label or setup step changes. Its character and limits are in [helper.ts](src/lib/helper.ts). A saying is allowed in one answer out of four.

- With `OPENAI_API_KEY`, signed-in questions go to `OPENAI_HELPER_MODEL` (default `gpt-6-luna`) with `store: false`. The request holds the last 12 messages, the open section and the guide. It never includes library content. Without a key, for guests, or when the model fails, the paintbrush answers with the closest topic from the guide.
- Each person can ask 20 questions in ten minutes per server instance. This slows a runaway client but isn't a spending cap. Set a budget in the OpenAI project too.
- The 3D paintbrush loads after the page settles. A still picture stands in for reduced motion and for devices without hardware graphics. **Hide the paintbrush** leaves only its head in a small round button and is remembered in the browser. **Show the AI paintbrush** in Account settings → Account (Workspace settings in local mode) turns it off completely, also per browser. The head blinks, looks toward the pointer and nods hello on hover. The still pictures in `public/paintbrush` are framed like the two views in [helper-scene.ts](src/app/helper-scene.ts), so change them together.

[scripts/characters](scripts/characters) sculpts the models. `paintbrush.py` makes the helper and `owl.py` makes the owl on the 404 page. To change the paintbrush, edit its script, then rebuild and compress the file.

```sh
pip install numpy pillow scikit-image bpy
python scripts/characters/paintbrush.py full.glb
npx @gltf-transform/cli weld full.glb weld.glb
npx @gltf-transform/cli simplify weld.glb small.glb --ratio 0.5 --error 0.0008
npx @gltf-transform/cli meshopt small.glb public/paintbrush/paintbrush.glb --level high
```

## The welcome animation

On the welcome page the paintbrush marks details in four example references and paints a cut-paper note for each. The timeline, the marks and the wording are in [paintbrush-intro.ts](src/app/paintbrush-intro.ts). Keep each note about something visible in its picture. With reduced motion the first reference shows finished and still.

The figure is a sheet of 40 pictures rendered from the 3D helper, with orange paint instead of yellow to match the strokes. After changing the helper model, render it again:

```bash
node --import tsx scripts/intro-frames.mts
```

## Your library

- Create a project with **+** beside **Projects**. Drop, paste, or choose a PNG, JPEG or WebP up to 4 MiB and 24 megapixels, static SVG shapes up to 1 MiB, or a GIF or MP4 up to 25 MiB. An MP4 can run up to 2 minutes. Source URLs are attribution only.
- A file is skipped when the project already holds one with the same name, ignoring capitals. **Add anyway** saves it when it is a different picture. References saved before file names were recorded are matched by title. Pasted screenshots that the browser names `image.png` are never skipped.
- For a GIF or MP4, the browser saves a still frame as the reference image and keeps the original beside it. Briefs, color analysis and MCP clients use the still. Hosted clips upload directly to private Supabase storage, because Vercel limits request size.
- Add a note about exactly what to borrow or avoid. Click an image in the grid, or drag it sideways, to flip it over and see its colors, note, tags and source. Choose **Open** there, or click its title, to edit the note, tags, project or analysis. Click its preview to inspect it at full size.
- A number at the end of a word is ignored when references are matched to a task, so `product1` counts as “product”. Naming `product1` in the task finds that one photo. A launch or product brief adds the project’s other product photos after the matches, up to 12 images in all. They are recognized by “product” or “packaging” in the title, file name or tags, by a title that starts with the project’s name or the marked logo’s, such as `Coca-Cola-Cherry` beside `Coca-Cola-Logo`, or by a phrase such as “product photo” in the note or description. When only the logo matches, the brief tells the agent to look for product photos in the project previews.
- If a launch or product task doesn’t name the product, the finished brief asks for the name and adds it to the task as `Product name: …`. The same line in a project’s **Brand guidelines** covers every brief. Without a name, agents are told to use one visible on the product or packaging, confirm it with you and never make one up.
- Turn on **This is our logo** on a reference to mark your brand’s own logo. Automatic briefs for that project add it beside the matches, preferring the requested version or primary logo and otherwise up to three newest, and tell the agent to place that exact file and no other version it finds. In any other project the mark has no effect. Without a marked logo, Slopless guesses from titles and tags. A marked logo that would stay sharp across less than a fifth of the piece’s short side, or under 240 px, gets a warning in the brief and a `logo_warning` over MCP. A print piece with no size is judged as US Letter.
- **Workspace** exports notes and metadata as JSON. **Clear starter examples** removes the sample entries and empty example projects. It preserves your own uploads and written preferences. To browse examples again, use **Discover** or **Show starter designs** in the direction picker. Browsing alone never adds a reference to a brief.
- The app keeps a normalized JPEG preview, up to 2,400 pixels on the long side. Local libraries also keep new still uploads verbatim. Hosted members need the private originals migration and flag. Older references and guest libraries may have only a JPEG. Back up the entire `.local/data` directory while the app is stopped to preserve the local library. Avoid committing or syncing that folder.

Local mode assumes a trusted, single-user machine. Only bind it to loopback. Other programs on the Mac can access the browser API. Do not expose this mode through a tunnel or proxy.

## Artwork

Images that an approved account asks for directly count against a daily limit of 50 for the whole installation. Apply the image allowance migration to turn them on. Every other AI request, including background Creative Loops, shares [one $10 spending limit](docs/spending.md) that covers previous charges. Apply the shared AI spending migration after creative history. That limit starts locked. API keys alone cannot enable paid work. Free previews and the written helper remain available.

Set the server-only `SLOPLESS_IMAGE_USERS` to a comma-separated list of approved Supabase user UUIDs (or `local` for a trusted local library). Configure `OPENAI_API_KEY` for GPT Image 2 or `GEMINI_API_KEY` for Nano Banana 3. Redeploy and refresh the MCP connection. Only enabled accounts see the tool. All connected clients for an enabled account can incur charges. Set provider spending limits. The client asserts approval, so keep tool confirmation enabled.

In Claude Desktop, ask for a hosted brief, inspect the images and approve a specific provider and selection before generation. The client passes `approved: true` for that call. The server rechecks the brief and sends the prompt and selected JPEGs to the provider. Both `generate` and `hybrid` return one inline WebP. Standalone generations are never archived. For hybrid designs the client composites approved assets separately. Allow 180 seconds. Check provider usage before retrying any interruption.

### Creative Loop in Claude Desktop

Refresh Slopless’s tools in Claude Desktop. Try this free prompt in a new chat.

> Use the hosted Slopless connector for Half Acre Club. Preview a creative loop for a pea shoot poster. Inspect the references, choose one botanical image and propose three distinct concepts. Use OpenAI, three concepts, one refinement, max_calls 4 and a target of 90. Call start_creative_loop with action preview only. Show me the references, plan and stop rules. Do not start a run or generate images.

A preview neither saves a run nor calls an image provider. For a real run, review the exact plan, references and provider. Approve a specific number of **attempts**. The default checkpoint is `each`, requiring fresh confirmation before each generation. Choose `final` to authorize the batch. Claude asserts those approvals. Keep connector confirmations on for an independent prompt. Check the spending decision and obtain fresh approval before starting. A free preview never authorizes spending.

1. Call `get_design_brief`, inspect the images and reuse its selection, task, `brief_id` and ordered `style_ids`. Preview `start_creative_loop` before using `action: start` and `approved: true`.
2. Use `generate_artwork` once for the next numbered attempt, including `loop_id` and `attempt`. For individual checkpoints pass `confirmed_now: true` only after the user confirms. Inspect the returned image. No automatic retries.
3. Submit evidence, scores, hard failures and keep/change notes with `review_creative_round`. Use its returned ranking and next action. Disqualified images cannot win. After the initial concepts, a passing target ends the run early. Otherwise write a revised prompt for the best eligible concept, using the same original references. This does not edit a previous output in place.
4. Show the best eligible image and explain the tradeoffs. Use `creative_loop_status` to check progress, or supply `stop_loop_id` to stop between calls. If the chat lost the images or the brief changed, stop and request a fresh plan.

One loop can be active per account for one hour. Each reservation consumes a slot before contacting the provider, even on timeout. A lost connection never authorizes a retry. The newest run replaces the previous active budget record. By default the server keeps only limits, IDs, status and numeric rankings. The agent retains the artwork and critiques in the conversation. In the default agent mode, the connected client directs each step.

Hosted setup requires the creative loop migration and the server-only `SUPABASE_SECRET_KEY`. The database denies direct access to agent and browser roles. Local mode uses the library SQLite database. Both modes use the existing image allowlist.

### Work

Open **Work** in the sidebar to compare saved attempts, download WebPs, mark a final choice, flag a concept to revisit, record your reasoning or remove an entire session. The agent ranking stays separate from your decision. Before and after uses the highest-ranked eligible source at the time of refinement.

> Preview a Slopless Creative Loop for Half Acre Club. Set save_history to true and show me what would be saved. Give each concept a name. Do not start or generate anything.

Preview is always free and saves nothing. Ask before saving. For a new approved run, repeat `save_history: true` with the plan on start. Pass `concept_name` when generating. Each reserved call, returned WebP, critique and score is recorded with the original brief, selected reference IDs and titles. Artwork is the provider output, before client-side typesetting. Add the typeset version as a finished piece. Deleting a reference or project does not delete these private snapshots. Delete the session separately after it ends. Past unsaved chats cannot be reconstructed.

**Finished pieces.** Choose **Add finished piece** to keep a final design, whether or not a loop made it. **Add finished version** on an attempt links the piece back to that attempt. A connected agent can do the same when you ask. `add_finished_piece` returns an upload address and a signed pass. The agent posts the image to `/api/finished` with the pass in `X-Upload-Pass`. A pass saves one image, lasts 15 minutes and only works for the account that asked for it. The agent needs a way to send files and network access to your Slopless address. Files can be PNG, JPEG or WebP up to 4 MB. They are stored as WebP at up to 2400 pixels. The upload never calls an image provider. No extra migration is needed.

**Copy branch prompt** returns an earlier direction to a connected agent with the original task, reference IDs, prompt and notes. It asks for a free preview with `branch_from: {loop_id, attempt}`. Review the current references and authorize a separate plan before any new spending. No credentials or approvals carry over.

**Costs.** Set optional per-image USD estimates with `SLOPLESS_OPENAI_ESTIMATE_USD` or `SLOPLESS_GEMINI_ESTIMATE_USD`. Estimates only cover returned images. Unconfigured prices remain unknown. Token counts are shown when available. Enter the actual session total from your provider manually, including charges for failed calls.

**Rollout.** Apply `supabase/migrations/20261228105328_creative_history.sql` after the loop migration before enabling history. The server uses the existing secret key and verified account ID. Agents cannot read history through the browser API. The revision-checked loop update and its archive entry commit together. A failure after a provider call never justifies an automatic retry. Local mode uses SQLite. Up to ten WebPs per session are stored as separate base64 rows (up to 4 MB each). Monitor database size.

### Autonomous generation

An opt-in [Creative Loop worker](docs/creative-worker.md) can plan, generate and review artwork after the connected client closes. Preview both provider limits before starting. Claude planning and critiques are billed separately from images. Autonomous sessions require private history, a final checkpoint and a fresh preview ID. Follow progress or stop in **Work**. The default agent workflow is unchanged.

## Connect Claude Desktop

In Claude Desktop, open **Plugins → Your plugins → Add custom connector**. Paste `https://slopless.humanbuiltai.work/mcp` and continue. Check the detected name **Slopless** and OAuth, then choose **Add → Connect**. Review access and sign in. See the [setup guide](https://slopless.humanbuiltai.work/docs), [privacy policy](https://slopless.humanbuiltai.work/privacy) and [support](https://slopless.humanbuiltai.work/support).

## Connect Claude Code and Codex

For image briefs, Slopless sends Codex the complete brief as JSON in the first MCP text block, followed by the numbered JPEGs. This keeps the images visible in direct tool calls where Codex would otherwise read only `structuredContent`. The JSON includes `brief_text`, the optional `gut_check`, reference IDs and image indexes. Other clients and text-only calls keep the standard structured response. To verify delivery, check the actual image blocks alongside the brief. The server’s `image_count` alone cannot confirm what a client forwarded.

Some clients, including the Gemini web app, may drop image blocks. Hosted briefs with images therefore end their reference list with an **Image files** section holding a signed link to each stored JPEG. Anyone with a link can open it for 60 minutes. Keep briefs that contain links out of public issues and pull requests.

**AI tools**, at the bottom of the hosted sidebar, shows the connected agents and the latest brief one pulled. **Use it in a project** opens Build brief, where **Open in Claude**, **Claude Code** or **Codex** starts a new chat on this computer with the request typed in. Those apps never send it on their own, and other agents keep **Copy for connected agent**. The brief and its project are recorded once `supabase/migrations/20261228160000_agent_briefs.sql` is applied after the `slo_agent_use` one. Until then the card says no brief is recorded. A green dot means a brief was pulled, not that the sign-in works right now.

**Connect AI tools** lists when each agent sign-in last made a request, once the `slo_agent_use` migration is applied. If the sign-in service is busy or unreachable, `/mcp` answers 503 so the agent retries. A 401 means the sign-in itself was rejected. Both are written to the server log with a status and code only.

**Connection keys** are for Codex and Antigravity, which can lose the browser sign-in when it renews each hour. Under **Set up an agent**, open **Use a key** and follow the steps. Each gets a Terminal command. The Antigravity one edits `~/.gemini/config/mcp_config.json` with Perl, which macOS includes, so it works without the `agy` CLI. The key can also be added in the app. The key is made in the browser and shown once. `slo_agent_keys` stores only its SHA-256 digest, which nobody can read back through the browser API. `/mcp` looks the digest up with `SUPABASE_SECRET_KEY` and names the key's owner in every query. A key reads the library, prepares upload links and can have a finished file measured. It can't start paid artwork or creative loops, save to Work or change anything else. Agents and guests can't create, list or revoke keys. Apply `supabase/migrations/20261229130000_agent_keys.sql` to turn this on. Until then the option stays hidden.

### Hosted library

If you saved your references in the web app, use **slopless_cloud**. The local **slopless** and **slopless_http** servers read a separate SQLite library, even when project names match. No copying or syncing is needed for hosted access.

Open **AI tools → Manage connections** in the hosted app. In [Codex MCP settings](https://developers.openai.com/codex/mcp/), add a Streamable HTTP server named `slopless_cloud` using `https://slopless.humanbuiltai.work/mcp`. Restart the connection, select **Authenticate** and sign in with the account that owns the references. You can also use the CLI commands shown in the app if your CLI supports `codex mcp login`.

For a connection scoped to this trusted checkout, run the following from the Slopless folder.

```sh
npm run mcp:connect -- --hosted https://slopless.humanbuiltai.work/mcp
```

This checks the public discovery documents before writing `.codex/config.toml`. It can add the hosted entry alongside an unmodified local entry generated by this script. For custom configurations it prints the section for manual review. Add `--print` to see the section offline without changing files. The entry contains only the endpoint. Complete OAuth in Codex after setup.

If the check reports disabled OAuth or missing dynamic registration, the deployment owner should complete [hosted pilot setup](#hosted-pilot). Signing in to the website alone does not grant Codex access. For a pre-registered client, use its manual setup instead.

In a fresh chat ask **“Use slopless_cloud to call list_library. Tell me the library type, project names and reference counts.”** Check that the result says `hosted` and matches your account. Then use **Copy for connected agent** in the hosted app. Each new brief reads the current library. If a selection has changed, copy a fresh prompt.

The server name is only a label. Copied prompts also work when the hosted server is saved as `slopless` or another name, because `expected_library` makes a local server refuse a hosted brief.

For Claude Desktop, add a custom web connector named **Slopless** with the URL `https://slopless.humanbuiltai.work/mcp` and sign in.

For the Google Antigravity app, open **Plugins → Installed → MCP Servers**, choose **+ → + Custom** and paste `https://slopless.humanbuiltai.work/mcp`. Name it `slopless_cloud`, choose **Add**, then **Authenticate**. With the Antigravity CLI, run `agy mcp add --type http slopless_cloud https://slopless.humanbuiltai.work/mcp`.

For Claude Code, run `claude mcp add --transport http slopless_cloud https://slopless.humanbuiltai.work/mcp` in the project where you want access. Run `claude mcp login slopless_cloud` or authenticate from `/mcp`. Verify the project address, client name and local callback before approving. Check `claude mcp get slopless_cloud` and run the same hosted library test above.

### Local project

From the Slopless folder after `npm ci`, run the following once.

```sh
npm run mcp:connect
npm run mcp:check
```

The first command creates an ignored, [project-scoped Codex configuration](https://developers.openai.com/codex/mcp/) in `.codex/config.toml`. It leaves existing files alone and prints the required section if a merge is necessary. Start a new chat in the trusted Slopless project. Try **“Use Slopless to get a design brief for a festival homepage. Name the direction, references and first design check. Leave the files unchanged.”** Check the result against **Build brief** in Slopless with the same task, direction and project.

The second command opens an independent MCP client and prints the actual brief to your terminal. It validates any returned JPEG images and runs a second request with images and analysis off. It can display private notes. To test a specific task and project, run `SLOPLESS_PROJECT="Studio site" npm run mcp:check -- "Design an architecture portfolio"`. Set `SLOPLESS_DIRECTION` to override the default.

The **slopless** server starts on demand over standard input and output (stdio). It reads the project's SQLite library directly without a network listener or token. The browser app can be closed when reading briefs. Start it on port 3217 for uploads. A custom port needs the same `SLOPLESS_LOCAL_PORT` in the MCP process. A custom data directory needs the same absolute `SLOPLESS_DATA_DIR` in both processes. The setup command uses your Node executable, so check its path after moving the project or changing Node installations.

To disconnect, remove the `[mcp_servers.slopless]` section from the project config and restart the chat. To configure another trusted workspace deliberately, `npm run --silent mcp:connect -- --print` prints the section with this project's absolute paths. Each connected workspace can request your whole library.

### Local HTTP for other clients

Open **Connect AI tools → Connect another client over HTTP** and create a local token. Save the token privately. Only a digest is stored. One token works across the library, and revoking it also voids pending upload links.

In a terminal with a current Codex CLI, set `SLOPLESS_TOKEN` from the displayed value. This example uses zsh's hidden input so the token does not enter shell history.

```zsh
read -rs 'SLOPLESS_TOKEN?Slopless token > '
export SLOPLESS_TOKEN
codex mcp add slopless_http --url http://127.0.0.1:3217/mcp --bearer-token-env-var SLOPLESS_TOKEN
codex
```

Keep the Next.js server running for HTTP. Token revocation leaves the separate stdio connection in place. The Codex process must inherit the variable each time it starts. A desktop app launched independently of the shell may need its own environment configuration. A CLI that cannot read current MCP configuration should be updated before setup.

### Tools and prompts

Try “Use Slopless with my House style direction to design a portfolio homepage.” Omit the name to use your default, or specify a project to use its assignment. Ask “Use Slopless to list my projects and directions” to find names. Clients with an MCP prompt picker can invoke the **slopless** prompt with a task and optional project and direction. Slash command syntax depends on the client.

| Tool                     | Inputs and result                                                                                                                                                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_library`           | No arguments. Returns project names, reference counts, direction names, the default and project assignments without notes or images.                                                                                                           |
| `get_design_brief`       | Supply `task` and optional `project` and `direction`. Omit `project` for available names and a direction-only brief. Set `include_images` to false for text only. Set `include_analysis` to false to omit observations and colors.             |
| `generate_artwork`       | Optional paid tool. Repeat the brief selection and task, then provide `brief_id`, 1–4 inspected `style_ids`, `prompt`, `provider`, `mode` and explicit user approval. See [Artwork](#artwork).                                                 |
| `review_design`          | Supply the same `task`, a render `revision` and `evidence` using the brief’s `review_plan` IDs. `captures` are optional and add [measured checks](#advanced-guardrails). Also takes `preserve` for design intent and `previous` for a recheck. |
| `get_critique_brief`     | For a fresh reviewer that did not make the design. Repeat the `task`, `project`, `direction` and reference selection. Returns the rules for an honest [second opinion](#second-opinions) with the same references.                             |
| `check_finished_file`    | Supply `task` and optional `project`. Returns an upload address and a 15-minute pass that [measures](#second-opinions) one PDF, PNG, JPEG or WebP.                                                                                             |
| `report_reference_usage` | Repeat the task, project, direction, selection, page and analysis settings from the brief. Pass its `brief_id` and a `used` array of reference IDs and influences. Returns the agent’s account of what shaped the design.                      |
| `add_reference`          | Supply `project` and optional `note` and `source_url`. The designer completes the upload using a 15-minute single-use link.                                                                                                                    |
| `add_finished_piece`     | Supply `task` and optional `project`, `note` and `made_from` (`loop_id` and `attempt`). Returns an upload address and a 15-minute pass that saves one image to [Work](#work).                                                                  |

Each brief tells the agent how to finish a review. It compares the smallest useful fix with the original, stops after two rounds of fixes unless you ask for more, and lists what changed, what it kept, what is unresolved and what it could not check. It then asks for your feedback without assuming approval. These are instructions to the agent. Slopless does not count the rounds or block a design. A [creative loop](#creative-loop-in-claude-desktop) follows its own approved limits.

### Second opinions

An agent that made a design is a poor judge of it. Each brief asks the agent to start one fresh reviewer on the finished piece and to pass on what it says, including the parts it disagrees with. The reviewer calls `get_critique_brief` for the task, direction, references and rules. It gets no account of what the designer intended. It answers with a verdict, what works and up to three notes, or none if the piece is ready. Notes marked **Fix** break the task, direction, brand or legibility. Notes marked **Choice** are yours to decide.

The reviewer runs in your own AI app and uses that plan’s allowance. Slopless makes no AI request and adds no charge. Slopless cannot start the reviewer or prove that it began fresh. Prompts copied from **Build brief** include the request, because Codex starts a subagent when you ask or a project instruction does. If the agent has no subagents, it should give you a prompt to paste in a new chat with the file attached. The same model may share the designer’s habits, so a new chat in a different AI app gives a more independent view.

`check_finished_file` measures the file itself. For print it reports the bleed when artwork reaches the trim edge, the sharpness of each placed image at its printed size, and whether the marked logo file was used and at what size. It reads the first page of a PDF, up to 4 MB. The agent posts the file to `/api/check` with the pass in `X-Upload-Pass`. Slopless discards the file after measuring it. The answer also includes `review_capture`, a small signed code that `review_design` accepts in `captures` for 60 minutes. That way an agent can send a full-size screenshot or the print PDF without pasting an image into the call. The code holds a few color and edge percentages, never the image. Vector logos and images merged into the artwork cannot be matched to the marked file, so the check says when to compare by eye.

| Label          | Who looked                                                                                                            |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| Self-reviewed  | The agent that made the design. `review_design` uses this label and adds “partly measured” when it receives captures. |
| Second opinion | A separate reviewer with fresh context, as reported by your agent.                                                    |
| Measured       | Slopless, from the file or captures it received.                                                                      |

### Reference purpose

Open a reference or add an image and expand **Reference purpose**. Choose the aspects it should guide, then describe what to **Borrow** and **Avoid**. Mention a specific region if helpful, such as “the short labels along the left edge.” **Inspiration only** tells the agent to use the idea without recreating the image. Clear the fields and deselect the choices to remove the purpose.

These choices stay with the saved image, including when it is explicitly shared through a direction. They are separate from the general designer note. Briefs include them for both matches and previews, even with analysis disabled. Each MCP entry can carry a `purpose` object with `focus`, `borrow`, `avoid` and `inspirationOnly`. Focus and Borrow inform ranking. Words from Avoid do not contribute positive keyword scores for that image. To leave out an image entirely, exclude it when building the brief.

### Choosing references

In **Build brief**, drag the image gallery in any direction, then tap the centered image to pick it. The arrow keys step through every reference and Enter picks. The **References** switch sets who chooses. **Slopless picks** finds the best matches, and tapping an image in the list leaves it out. **I’ll pick** uses only the images you tap, in that order. Each side keeps its own list when you switch. Changing project or direction clears both. Agents can still combine the two with `reference_mode: "prefer"`.

Every brief generated for a project is saved under that project's **Briefs** tab, with its text as generated, the task, the form choices and the IDs of its images. Paging or changing the analysis option updates the same copy. Later edits to references or directions leave it alone, and a deleted image keeps its title. **Use as a starting point** restores the form. Briefs without a project, and briefs an agent requests over MCP, are not saved. Agents cannot read saved briefs. Hosted libraries need the `slo_briefs` migration. Until it is applied, the tabs stay hidden and nothing is saved.

**Copy for connected agent** keeps the original task separate from the rendered brief. It includes the chosen IDs and an `expected_selection` check for the direction ID, how it was chosen, and the ordered match and preview IDs. A changed selection requires a fresh prompt. An inherited direction stays inherited. Edits to notes with the same IDs appear on the next lookup.

Keep `expected_library` (`hosted` or `local`) on follow-up brief and reference usage calls, even when paging without `expected_selection`. A mismatch stops the request before reading the library. Older prompts without this field still work. The check distinguishes storage types. OAuth determines the signed-in account.

For example, an MCP client can call `get_design_brief` with these arguments in the starter library.

```json
{
  "project": "Studio site",
  "task": "Design a festival poster",
  "reference_ids": ["example-offset", "example-forma"],
  "reference_mode": "prefer",
  "exclude_reference_ids": ["example-north"]
}
```

- A named project and the resolved direction’s deliberate picks define the available set. Omitting the project limits the search to direction picks. A missing or ambiguous selection fails with an explanation.
- Pass up to 12 ordered `reference_ids`, or use `reference_titles` for exact, case-insensitive names. Titles follow IDs when combined. `only` is the default for explicit choices. `prefer` keeps them first, then fills open places. Up to 12 exclusions can be supplied by `exclude_reference_ids` and `exclude_reference_titles`. Explicit choices never count against the preview limit.
- Automatic selection ranks direction picks by focus and text overlap, but only picks saved in the named project once that project has references of its own. Picks from other projects are then used only when named in `reference_ids` or `reference_titles`. Project matches use notes, tags, titles and observations in descending priority, with stars breaking ties. The selector reserves an open place for a relevant project match and tries to cover different requested aspects. Simple negative phrases such as “avoid bright colors” are removed from positive scoring. Use exact exclusions to keep an image out of all results.
- `matches` holds the focused references, then any marked logos with `logo: true`. `project_candidates` holds additional previews, including when there is no direct match. `project_count` counts all saves in the project. `candidate_count` counts remaining eligible previews across pages. Pass `next_offset` as `offset` until it is null. Keep the same selection arguments, omit the previous page’s `expected_selection` and optionally set `limit` from 1 to 6.
- `image_index` starts at one and counts only attached images. Missing files and deliberately omitted images have a null index and distinct `image_status` values. `include_images: false` skips image reads. Marked logos arrive at their stored size, up to 2400 px. Other focused references arrive at up to 880 px and previews at up to 360 px. For photos at up to 2400 px, pass one to three IDs in `reference_ids` with `image_detail: "full"` and `reference_mode: "only"`. Images in one brief share a 3.6 MB limit, so very large files are reduced to fit. `image_size` gives the size that was sent.
- `format` is the suggested way to make the piece: `code`, `vector`, `document`, `image`, `layered` (an image with real type on top), `named` when the task says how to make it, or `open` when nothing settles it. The written brief explains the choice and asks the agent to speak up if it can’t make that format. For generated images it tells the agent to use its own built-in generator first, then `generate_artwork` once you agree, and other connected apps only when you name them. A format named in the task always wins.
- The original task is authoritative. `medium`, `required_facts` and `exclusions` are hints extracted from recognizable phrases, quoted copy, prices, percentages, dates and dimensions. For print tasks, each reference has a `print_size` that says how large it can print. `include_analysis: false` hides observations and palettes while preserving the same ranking.
- To credit references from different pages, request one final brief using their ordered IDs and `only` before reporting usage.

### Explain what influenced the result

The MCP brief includes a `brief_id` and a list of reference IDs and titles. After completing the work, the agent can send `used` entries such as `{"id":"example-forma","influence":"Kept the title on one line above the photograph."}` for the examples it used. Send an empty array when none contributed. Each ID may appear once.

Slopless rebuilds the brief to check the selection. If it changes, request a fresh brief and reassess the matches. A successful report lists used and unused references separately. This checks attribution against the available examples. Only the agent can describe its creative decisions. Reports go back to the caller and are never saved to the library or memory.

### Review a render

Ask the agent to inspect the actual design at wide and narrow widths, try the keyboard flow and exercise a difficult state. The plan adds checks for the task, including reduced motion for animated UI. Use the brief and the designer’s intent to decide whether a pattern is a problem. A review alone gives no permission to edit.

Posters, flyers, shop signs and other print pieces get their own plan: hierarchy, viewing distance, overlap, production and facts. Slopless chooses it from the first medium named in the task, so “poster for our app” is print and “landing page for a poster shop” is not. “Digital poster for print” and “digital print poster” are print too. Print briefs add a print setup section with the paper size named in the task, bleed, resolution and file type. If no size is given, the agent is told to ask for one. A “digital poster” with no mention of print is treated as a finished image for a screen, with its own plan: hierarchy, overlap, export and facts.

Instagram posts, stories, ads and other still social images also get their own plan: hierarchy, feed, placement and facts. An interface that shows or makes posts, such as “Instagram post scheduler”, keeps the screen checks. So do videos and reels.

For example, a partial call to `review_design` might include the following observations.

```json
{
  "task": "Polish the mobile toolbar",
  "revision": "preview-1",
  "preserve": ["Frosted primary action"],
  "evidence": [
    {
      "id": "phone",
      "status": "issue",
      "observation": "Save clips at 360px",
      "fix": "Wrap the secondary controls"
    },
    {
      "id": "keyboard",
      "status": "unavailable",
      "observation": "Only a static render was supplied"
    }
  ]
}
```

After an authorized change, pass the returned `snapshot` as `previous` with the same task, a new revision and fresh evidence. Only an explicit `pass` with an observation clears an agent finding. Missing or unavailable checks prevent a `checked` result. Use `not_applicable` with a reason when the design has nothing for a check to test. It doesn’t hold back the result or clear an earlier finding, and the main visual check and facts can’t be skipped this way. Leave private content out of observations.

### Advanced guardrails

Run this from the Slopless checkout with Node 24, dependencies installed and Chrome available. Point it at your own running local preview with sample data. Change the URL and optional readiness selector to fit the page.

```sh
npm run --silent review:page -- http://127.0.0.1:3000/ --task "Review the pricing page" --ready h1
```

The command opens fresh Chrome contexts at 1440 × 900 and 390 × 844, takes viewport screenshots and measures the main content, including content below the fold. It uses the local stdio MCP server. The page can load its usual network resources. Use `TEST_BROWSER=chromium` for an installed Playwright Chromium. Add `--strict` to require a decision on every suggestion.

Read `audit.findings` for each affected width, observation, source and proposed fix. A browser reading can flag a centered badge hero with two actions, repeated three-column grids, icon cards, competing effects, identical heading levels, repeated stock phrases, continuous animation or horizontal overflow. Pixel checks identify nearly blank renders and large areas of blue and violet. These are prompts for design review. They cannot determine who made a design or whether a style is appropriate.

- **Balanced** is the default. Strong patterns such as six repeated icon cards become issues. Weaker signals stay suggestions. Using a particular font or a frosted control alone raises no issue.
- **Intentional choices** can be recorded by rule with the designer's reason. They stay visible in the report and carry forward on rechecks. Blank captures, overflow and placeholder copy cannot be waived. The server cannot verify approvals.
- **Captures** can be a `capture_code` from `check_finished_file` or a base64 `screenshot` up to 96 KiB. A code leaves out `palette_overlap_percent` when you compare with a reference. A review with no captures is accepted from observations alone, and `strictness` and `intentional` then have no effect. A recheck of a measured review needs new captures.
- **Measured results** appear under `audit.status`. The overall status stays `incomplete` without all manual evidence, even when the measured checks find nothing. The CLI exits with 1 for open issues, 2 for command errors and 0 otherwise. A review never edits the page.

Use `--input review.json` for additional `review_design` arguments. For example, a team that approved recurring grid layouts for plan comparison could use the following file.

```json
{
  "task": "Review the pricing page",
  "revision": "pricing-2",
  "strictness": "strict",
  "intentional": [{ "rule": "rhythm", "reason": "Keep plan features aligned across tiers." }],
  "evidence": []
}
```

The CLI supplies the captures. Fill `evidence` using only the IDs in the brief's `review_plan`. The separate `guardrails` keys name style rules. For a recheck, copy the last result's complete `snapshot` into `previous`, update the revision and collect fresh observations. Keep the widths, browser measurement coverage, strictness and any comparison unchanged. A manual pass cannot clear measured issues. Check `audit.removed` for signals that disappeared and `audit.findings` for those still visible, including accepted choices.

**Reference comparison.** To compare against one of the current brief's `matches`, add `compare` to the input. Repeat the project, direction, selection, paging and analysis arguments used for that brief, plus its `brief_id` and the chosen image's `id`. The task stays at the top level. Use a brief from the same library. Stale briefs, previews outside the focused selection, disabled analysis and inspiration-only images are rejected. Check the designer's Borrow and Avoid notes before interpreting the numbers.

- A color comparison returns approximate swatches, palette overlap across quantized RGB bins and changes in light and dark area.
- A layout or spacing comparison reports the share of edge contrast in the left, center and right thirds. Deltas are capture minus reference in percentage points. With no focus specified, both comparisons are available. Different crops or aspect ratios can change these values. Matching a reference more closely is never a pass condition.

**Capture handling.** Direct MCP clients may supply one or two `captures`, each with original CSS `width`, a raw base64 `screenshot` and optional `measurements` from [the browser helper](scripts/capture.ts). Use PNG or JPEG up to 96 KiB per image, at least 48 pixels per side and at most 12 megapixels. The HTTP request limit is 320 KiB. Pixel-only captures cannot check CSS, copy or interactions. Omitting captures entirely keeps the agent-only workflow.

Only submit authorized, non-sensitive pages. A capture may contain private pixels and up to 20 excerpts from headings and paragraphs. The MCP server analyzes submitted pixels with Sharp, evaluates supplied measurements and never opens a URL or file from the capture. It cannot authenticate how the client captured the page. This review stores no screenshots or reports and invokes no external model. Hosted MCP sends the inputs to your Slopless server. Your client may retain tool inputs and output.

## Image analysis

To compare the effect of including analysis, build a brief and toggle **Include image observations and colors**. Ranking stays the same so the references, notes and task stay fixed. Compare results in fresh sessions with identical inputs. This tests the effect of showing the observations. It does not test whether analysis improves retrieval.

By default, Sharp computes dominant colors, light and dark area estimates, aspect ratio and palette tags locally. For optional descriptions of the subject, composition, light, materials, type, color, mood and what is worth borrowing, set `OPENAI_API_KEY` in `.env.local` and restart. `OPENAI_MODEL` defaults to `gpt-6-luna`. If the shared spending check passes, the upload form offers an opt-in, which starts unchecked and is remembered in that browser. An image saved without one keeps its measurements, and briefs state that it has no description. Open it and choose **Describe this image** to add one later. **Describe again** replaces an OpenAI description, but never one that changed since you opened it. Only the image is sent with the analysis prompt, using structured output and `store: false`. This does not establish a zero-retention policy. Calling MCP separately shares selected notes and images with the requesting client.

## Reviewing a change

Start a branch from an up-to-date `main` and open a draft pull request. [GitHub Actions](.github/workflows/checks.yml) checks types, runs library and MCP tests, builds the app and exercises the browser flows. A second job checks both database migrations in a disposable PostgreSQL service. Neither job needs a hosted account or repository secrets.

After you connect the repository through [Vercel for GitHub](https://vercel.com/docs/git/vercel-for-github), review the branch deployment on a phone and a desktop. Keep fork protection on for this public repository. Use sample data for screenshots and preview testing. A merge to the configured production branch normally triggers a production deployment, so finish the production setup below before enabling that release path.

### Preview environment

1. Use a dedicated test Supabase project. Apply the same migrations and account restrictions as the hosted pilot. Use test accounts and disposable images only.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the Vercel **Preview** environment. Leave `SLOPLESS_ORIGIN` unset there. Enable [system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) so the app can verify the exact deployment and branch hostnames. An explicit HTTPS origin overrides both.
3. Sign in on the preview and test the reference, direction and brief flows. For a hosted MCP test, use the stable branch URL as the test provider's Site URL and complete the OAuth setup below. Use that same URL throughout the test. A successful build alone does not verify sign-in or MCP.

## Hosted pilot

For a hosted pilot, use a separate Supabase project and a stable Vercel production domain. The local library remains on the Mac. Local directions and uploads do not automatically migrate. For commercial use choose an eligible paid plan per [Vercel's Hobby terms](https://vercel.com/legal/terms).

1. [Import the repository](https://vercel.com/new/import) once using the Next.js preset, Node 24 and the repository root. Confirm the production branch and the exact HTTPS domain.
2. Apply the SQL files in [supabase/migrations](supabase/migrations) in timestamp order to an empty Supabase project. For an existing installation, apply only outstanding migrations. Keep registration closed during setup and create a confirmed email/password test account. Follow [Hosted accounts](#hosted-accounts) to open registration.
3. Set the following [Vercel production variables](https://vercel.com/docs/environment-variables) before building, or redeploy after setting them. Keep the local database and all tokens out of Git. Never expose service-role keys.

| Name                                   | Value                                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | Supabase project URL, without a trailing slash                                                         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key for that same project                                                                  |
| `SLOPLESS_ORIGIN`                      | Exact production origin such as `https://slopless.humanbuiltai.work`, without a path or trailing slash |
| `OPENAI_API_KEY`                       | Optional server-only secret for opt-in visual analysis                                                 |
| `SUPABASE_SECRET_KEY`                  | Production server only. Required for self-service account deletion. Leave unset in previews.           |

4. Set the [Supabase Site URL](https://supabase.com/docs/guides/auth/oauth-server/getting-started) to the same origin. Enable the OAuth server with authorization path `/`. Slopless handles `authorization_id` there. Use asymmetric JWT signing for `openid`. Enable [dynamic registration for MCP](https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication) or pre-register the client.
5. Sign in, create a project and upload one image. In **Connect AI tools**, use the setup commands with a current Codex CLI. The hosted entry is **slopless_cloud** and connects at the production origin plus `/mcp`. Confirm that the OAuth discovery endpoint `/.well-known/oauth-protected-resource/mcp` is reachable from your client. Test the grant and revocation against that same domain.

Before opening registration, verify hosted authorization, storage isolation and deletion with two accounts. Confirm token audience binding and revocation behavior on the chosen provider, enforce upload and analysis quotas, verify provider data terms, and test retries and failed uploads. The pilot assumes small libraries within the configured Supabase query limit. Local checks alone do not establish production readiness.

## Hosted accounts

Hosted Slopless reads the project's public Supabase Auth settings when the sign-in form opens. Existing users can sign in or request a password reset while registration is closed. **Sign up** appears when email login, new accounts and **Confirm email** are enabled. Each social button appears when its provider is enabled. Enforce access restrictions in Supabase itself. Local mode still opens the Mac library directly.

1. Set the Supabase Site URL to the exact app origin and allow the app root as a [redirect URL](https://supabase.com/docs/guides/auth/redirect-urls). Use a separate project for previews. Keep the default confirmation and password reset links using `{{ .ConfirmationURL }}`. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for delivery outside the project team. Disable link tracking so verification URLs stay intact.
2. In Auth providers enable Email and **Confirm email**. Set the provider minimum password length to at least eight characters to match the form. Enable **Allow new users to sign up** when ready for registration. Reload the sign-in page after settings change.
3. For [Google](https://supabase.com/docs/guides/auth/social-login/auth-google), create a web OAuth client with the app origin and the callback URI shown by Supabase, normally `https://<project-ref>.supabase.co/auth/v1/callback`. Enter the client ID and secret in Supabase and enable Google.
4. For [Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple), configure a Services ID associated with a Sign in with Apple App ID. Register the Supabase domain and the same callback URI as the return URL. Add the Services ID and generated client secret to Supabase and enable Apple. Renew the secret before it expires, at least every six months. Register your sending domain for Apple private relay if you send email to hidden addresses. Keep provider secrets and signing keys out of the repository and frontend.
5. Test in a fresh browser profile. Create an account, verify it, skip or complete Quick Start, sign out and sign back in. Test resend and **Forgot password?** with an actual inbox. Open the latest link in the [same browser and device](https://supabase.com/docs/guides/auth/sessions/pkce-flow) that requested it. Check both providers with new and returning accounts, including cancellation. For an MCP connection, confirm that consent still appears before any grant.

### Account settings

Open the account button at the bottom of the sidebar. Hosted profiles are private. A photo is cropped in the browser to a 192 × 192 JPEG before saving. The profile fields stay out of the reference library, exported notes, recommendations and MCP prompts. Local workspaces keep their existing controls.

Apply [account settings](supabase/migrations/20261218221151_account_settings.sql) before releasing the UI. The Slopless team can review feedback in the Supabase Table Editor under `slo_feedback`. Each submission contains an account ID, timestamp, topic and message. Authenticated users can submit feedback but cannot read the inbox.

Account deletion requires a first-party sign-in within ten minutes and typed confirmation. The server verifies the session and schema, revokes sessions, removes the account’s images through Storage and deletes the Auth user. Related database rows cascade. Storage cleanup and database deletion are separate operations. A failure may leave a partially cleared library. Sign in again to retry. Test on an isolated installation with a disposable account before enabling the production-only secret. The endpoint rejects Vercel previews.

## Verification

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run test:auth
```

The auth suite starts a separate Next.js dev server on port 3219 with dummy settings and intercepts Supabase requests in the browser. Stop any other Next.js dev server in this checkout first. It tests the browser client without sending email or contacting Apple or Google.

Run the main browser suite against a local-mode build without Supabase environment variables. It starts a separate server on port 3218 with its own test database and uses Chrome. Set `TEST_BROWSER=chromium` to use an installed Playwright Chromium instead. The suite exercises browser flows and a real MCP client round trip. [Database checks](tests/policies.sql) are for a disposable PostgreSQL database only. They simulate Supabase roles and storage functions.

## Starter material

The nine fictional site designs are examples for local evaluation. The project includes no private Taste screenshots, notes or profile data. The photographs used in the examples come from Unsplash. See the original images for [Forma](https://images.unsplash.com/photo-1487958449943-2429e8be8625), [Wildland](https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05), [Still Life](https://images.unsplash.com/photo-1549497538-303791108f95), [Tidal](https://images.unsplash.com/photo-1518837695005-2083093ee35b), [Terrain](https://images.unsplash.com/photo-1500530855697-b586d89ba3ee) and [North](https://images.unsplash.com/photo-1497366754035-f200968a6e72).

## Hosted guest invitations

Apply the guest migration **before** enabling anonymous sign-ins in Supabase Auth. Check any additional tables or buckets in the project for policies that grant unrestricted access to authenticated users. Anonymous sessions also use that role. Enable anonymous sign-ins and verify Auth rate limits in staging. Use the following SQL with the verified owner's Auth UUID, then refresh their session by signing out and back in.

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"guest_admin":true}'::jsonb
where id = '<owner-uuid>'::uuid and is_anonymous = false;
```

In Account settings → Account → Guest invitations, create an invitation for one or ten browser sessions. Copy its code or link. Anyone with either can take an available spot. The URL fragment is removed on entry. Test in a private window because the app preserves existing signed-in accounts. Guests can also choose Continue as guest and paste the code. Reopening in the same session does not take another spot. Signing out or clearing browser data disconnects the library.

Access ends after seven days or when revoked. New requests are checked immediately. An open workspace checks again on focus and every minute. Expiration stops access but does not erase files or Auth users. A new invite may restore the same anonymous user's library. Plan storage and anonymous-user cleanup before a wider rollout. The app limits uploads to 20 references per guest library (not a storage quota), disables visual AI analysis and excludes MCP. There is no guest-to-account transfer UI.

Run `npm run test:auth` for browser coverage. Run `psql -v ON_ERROR_STOP=1 -f tests/guest.sql` only against a disposable migrated database with fixture Auth UUIDs ending in 1, 2 and 3 as in the test. The test rolls back its changes.

## Copyright

Copyright © 2026 Scott Anthony Galetto. All rights reserved. Slopless is not open source. See the [license](LICENSE) and the [outside work it includes](THIRD_PARTY_NOTICES.md).
