import { studioEnabled } from './features'

// What the helper knows. Each topic answers on its own, so it can be shown word for word when
// no AI model is configured, and the whole set is given to the model when one is.
// Update the matching topic whenever a feature, label or setup step changes.
export type Topic = { id: string; title: string; also: string; text: string }

export const topics: Topic[] = [
  studioEnabled
    ? {
        id: 'studio',
        title: 'Edit a design in Studio',
        also: 'poster text conversational edit words typography preview apply undo layout',
        text: `Open a project, choose **Studio**, and open a design. Use **Edit with words** below the canvas. Try “Make the offer bigger” or “Move line 1 down 3%”. Select **Preview**, then **Apply edit** or **Cancel**. Follow up with “Move it left” to adjust the same layer. **Undo** reverses one applied request. Choose **Save revision** to keep it.

Formatting applies to the active poster unless you select all posters. The wording is shared. Use “Change line 1 to "Winter sale"” to replace a line. Text and logos embedded in the background cannot be edited independently.

Local edits stay in the browser. With **Use AI** selected, previewing sends a reduced poster image, text and layer details, your request and up to three recent requests to OpenAI. AI editing requires available spending capacity.`,
      }
    : {
        id: 'generate-artwork',
        title: 'Generate artwork with a coding agent',
        also: 'image production poster generate_artwork save_history final artwork',
        text: `Connect your coding agent to Slopless through MCP. Ask the agent to get the project brief, inspect the references and prepare the full design, including any exact wording. Ask it to show you the plan before generating.

If your account has **generate_artwork**, each generation sends the prompt and chosen references to the provider and uses a paid request. Tell the agent if you want it to save the result in **Work**. You can also copy or download the brief and use it in your own workflow.`,
      },
  // Slopless
  {
    id: 'slopless',
    title: 'What Slopless is',
    also: 'about purpose overview explain site app slop generic ai design why use',
    text: `Slopless is a library of design references plus an MCP server. You save screenshots of designs you like, say what to borrow from each, and Slopless turns them into a brief your coding agent can read before it designs anything. The point is to get work that looks like your taste instead of generic AI output.

The usual path is: save a few references, set your default Direction, preview a brief, then connect Claude, Codex or another agent.`,
  },
  {
    id: 'start',
    title: 'Getting started',
    also: 'begin first steps new setup checklist finish quick start onboarding tour replay',
    text: `Open **Get started** in the sidebar. Once setup is done, it moves to the menu behind the account button at the bottom of the sidebar. It tracks three steps:

1. **Add a reference.** Save at least one image of your own. Starter examples don't count.
2. **Set your default style.** Fill in what your default Direction should favor or avoid.
3. **Preview a brief.** Enter a task and see what your agent would receive.

**Replay the tour** in the account menu runs the guided tour again. You can hide the setup reminder and come back to it anytime. Gut Check, a profile photo and connecting an agent are optional extras.`,
  },
  {
    id: 'reference',
    title: 'Adding references',
    also: 'reference upload image screenshot save picture png jpeg paste drop file size limit add megabytes video mp4 gif clip duplicate skipped same name twice',
    text: `A reference is one saved image or short video plus your notes about it. Choose **Add reference**, or drop or paste a file anywhere in the library. Slopless accepts PNG, JPEG and WebP up to 4 MB and 24 megapixels, static SVG shapes up to 1 MB, and GIF and MP4 up to 25 MB. An MP4 can run up to 2 minutes. Videos play when you open them, and your agent sees one still frame.

A file with the same name as one already in the project is skipped. If it is a different picture, choose **Add anyway**.

Write a **Designer note** that says exactly what to borrow, such as "the narrow headline and generous margins". Specific notes do more for a brief than extra images. Only save images you have permission to use.`,
  },
  {
    id: 'purpose',
    title: 'Reference purpose',
    also: 'borrow avoid focus aspects inspiration only typography layout color imagery spacing illustration guide',
    text: `**Reference purpose** tells the agent how to use an image. Select a reference’s title to open it, then expand this section to set:

- **Focus:** Typography, Layout, Color, Imagery, Spacing or Illustration.
- **Borrow:** the part worth taking.
- **Avoid:** the part to leave behind.
- **Inspiration only:** use the idea without recreating the image.

Focus and Borrow also help Slopless decide which references suit a task.`,
  },
  {
    id: 'project',
    title: 'Projects',
    also: 'folder create rename delete move organize job client unfiled',
    text: `A project holds the references for one job. Create one with **New project** or the **+** beside **Projects** in the sidebar. Select **Projects** there to hide or show the list. References stay in their own project unless you choose them in a Direction used elsewhere.

Open a project and use the pencil beside its name to rename or delete it. When you delete one, you choose whether to keep, move or delete its references.`,
  },
  {
    id: 'direction',
    title: 'Directions',
    also: 'direction master house style default style taste preferences favor prefer avoid assign pin override difference between project',
    text: `A Direction is a reusable set of style preferences: what to favor, what to avoid, and up to 12 chosen references. A project is about one job. A Direction is about your taste and can guide many projects.

You start with one called **House style**, which is the default. It used to be called Master, and that name still works in your prompts. Open **Directions** to edit it, rename it or make another. To give a project its own, open the project and pick one under **Design direction**. Choose **Default** there to follow whatever your default becomes.`,
  },
  {
    id: 'profile',
    title: 'Spin up a profile',
    also: 'profile applies evidence folder zip collection moodboard',
    text: `**Spin up a profile** makes a Direction out of references you've saved. Open a project and choose **Spin up a profile from these references**, or start from **Directions** to mix projects. You can also bring in a folder or a .zip of images there. They're saved to a project you choose.

Slopless lists what it sees in them, sorted into notes, color, type, layout, imagery, mood and details. Each line shows the images it came from. Check up to 16 that apply, choose **Spin up a profile**, then name it. Only what you check goes in, and nothing is added to a Direction until you save.

If an image only has its colors saved, choose **Describe** to see its type, layout and mood too. That sends it to OpenAI. The profile appears under **Directions**, where you can open its lines to see the images behind them.`,
  },
  {
    id: 'point-of-view',
    title: 'Point of View',
    also: 'poster walk scroll cinematic culmination finished design direction see my direction film movie',
    text: `**Point of View** shows a design direction as one scrolling page. Open **Directions** and choose it on any direction, or select the poster on your default one. It opens on a poster made from your references. Scroll to walk past those references, with titles taken from what you wrote in your Direction, to a wall of what you keep saving. Your written Direction comes last.

Gut Check changes how the poster for your default Direction is drawn, such as its corners, color and type. You need at least three references. With reduced motion turned on, the page skips the walk and shows the wall right after the poster.`,
  },
  {
    id: 'memory',
    title: 'Design memory',
    also: 'approved decisions remember permanent forget',
    text: `Design memory holds decisions you have approved for future work, such as "Keep product photos uncropped". Find it in **Directions → Edit → Design memory**. Each Direction holds eight lines of up to 180 characters.

Only you can add to it. Agents, reviews and stars never write to memory. To forget a decision, delete the line and save.`,
  },
  {
    id: 'brief',
    title: 'Briefs',
    also: 'format code html image brief write good build task generate copy prompt any ai chat connected agent preview references chosen matches expected saved save find old earlier previous history',
    text: `A brief is the written guidance your agent reads before it designs. It combines your task, the Direction, the best matching references with your notes, and a few design checks. It also names the best way to make the piece, such as code for a website or an image for a hand-painted sign, and asks the agent to tell you if it can’t. To choose yourself, say it in the task, like "make one image, not a web page".

Choose **Build brief** and describe the task. With **Slopless picks**, you get up to three matching references from the project, and you can tap any image you want left out. A launch or product brief also gets the project's other product photos, up to 12 images in all. Slopless knows them by the word product or packaging in the title, file name or tags, or by a title that starts with your brand's name, such as Coca-Cola-Cherry. If a launch brief doesn't name the product, Slopless asks for the name before you copy. To keep a name for every brief, add a line like "Product name: One" to the project's **Brand guidelines**. With **I’ll pick**, only the images you tap go in, in that order. Images from your Direction are listed there too. They join only if you pick them, or if the project has no references yet. **Copy for connected agent** gives you a short request to paste into an agent connected to Slopless, which then gets the brief and the images itself. If Claude, Claude Code or Codex is connected, **Open in** starts a new chat in that app on your computer with the same request typed in, and you press send. **Copy for any AI chat** gives you the whole brief as plain text to use anywhere, even without a connection. Text alone doesn't include images. Attach the downloaded PDF and any required originals, or unzip Brief + assets and attach the images directly. The references, the Direction and a test prompt for your agent are folded below the brief. If you change your references or Direction, copy a fresh prompt.

Every brief you generate for a project is saved there, under **Briefs** beside **References**. Open one to copy, rename or delete it. It stays exactly as it was generated. **Use as a starting point** fills in the form again so you can change it and make a new one. A brief without a project isn't saved.`,
  },
  {
    id: 'logo',
    title: 'Your logo',
    also: 'logo too small blurry brand mark wordmark switch this is our logo possible guess use my logo',
    text: `Open a reference and turn on **This is our logo**, then save. You can also turn it on while adding one. Slopless then adds that image to briefs for its project, beside the three matches, and tells your agent to place that exact file. A small **Logo** label shows on its card.

You can mark more than one, such as a light and a dark version. An automatic brief prefers the requested version or the primary logo. Otherwise it includes up to three, newest first. With **I’ll pick**, the logo goes in only if you pick it. If nothing is marked, Slopless guesses from titles and tags and calls it a possible logo.

If a marked logo has too few pixels for the piece, the brief warns you and your agent. Replace it with a larger file or an SVG.

MCP uses a JPEG preview. Brief + assets includes the original when available. If preflight shows only a preview, attach the original yourself.`,
  },
  {
    id: 'gut',
    title: 'Gut Check',
    also: 'gut check quiz rate swipe vote preferences taste test pairs reactions',
    text: `Gut Check learns what you like while you rate designs, and there's always another one. Swipe or use the arrow keys, and every other card you'll choose between two versions. Some cards are real posters, websites and apps, with a link to where each one came from. Stop whenever you like. It's a good way to spend a few minutes while you wait on something.

Your ratings save as you go. When a clear preference shows up, it's added to your default direction, which is **House style** unless you changed it. Open **Your picks** to see what it learned and the designs that led to it, pause it or start over. Your own instructions and references always come first.`,
  },
  {
    id: 'discover',
    title: 'Discover',
    also: 'discover find inspiration search google images mobbin cosmos museum art institute for you',
    text: `Discover is where you find new references. Search Google Images, Mobbin, Cosmos or the Art Institute of Chicago, then use **+** to review an image before you save it. **For You** ranks example designs by the tags on references you've starred.

Searches go to outside services, so leave confidential details out of them. Images found in search are thumbnails. For a sharper copy, save the original yourself and upload it.`,
  },
  {
    id: 'stars',
    title: 'Stars, search and layout',
    also: 'star starred favorite search find sort grid list slash shortcut keyboard',
    text: `Select the star on a reference to keep it under **Starred**, next to **All** at the top of your Library. Stars also break ties when Slopless picks references for a brief.

Press **/** to search titles, notes and tags. Use the controls beside the search box to sort, or to switch between grid and list.`,
  },
  {
    id: 'rules',
    title: 'Design checks and reviews',
    also: 'design rules checks list guidelines review_design evidence incomplete guardrails captures verify finished page',
    text: `**Design checks**, in Directions, lists the checks Slopless can add to a brief. Each brief gets a few, based on the task. Print pieces such as posters and signs get their own set. So do digital posters and social images such as Instagram posts. If a poster will be printed, say "for print" in the task and give the paper size, such as 18 × 24 in or A3. The brief then covers page size and bleed, and shows how large each reference can print. Your own requirements come first.

After building, ask your agent to review the page with Slopless. The agent has to supply evidence. Written observations are enough, and screenshots are optional. A review that says **incomplete** is missing evidence for some checks. It doesn't mean the design failed. Your agent can mark a check as not applicable, with a reason, when the design has nothing for it to test. This is the agent reviewing its own work. For an outside view, ask for a second opinion.`,
  },
  {
    id: 'second-opinion',
    title: 'Second opinions and file checks',
    also: 'critique critic independent reviewer second opinion subagent honest feedback fresh judge measured bleed sharpness ppi resolution logo size print pdf get_critique_brief check_finished_file cost paid',
    text: `When a design is finished, your agent can start a fresh reviewer that didn't make it. The reviewer sees the finished piece, your task, your Direction and the same references. It doesn't see the designer's reasoning. It says what works and gives up to three notes, or says the piece is ready. **Fix** means something breaks the task, your Direction or the brand. **Choice** is yours to decide.

Say "get a second opinion from a fresh subagent and show me its notes as written." Prompts copied from **Build brief** already ask for it. If your app has no subagents, your agent can give you a prompt to paste in a new chat with the file attached. The review runs on your own AI plan, so Slopless adds no charge.

For print, your agent can also send the PDF to be measured. Slopless reads the bleed, how sharp each image prints and the size of your marked logo, then discards the file. Your agent can send page screenshots the same way.

Reviews are labeled by who looked. **Self-reviewed** is the agent that made it. **Second opinion** is a fresh reviewer, as reported by your agent. **Measured** is Slopless.`,
  },
  {
    id: 'account',
    title: 'Account, privacy and deleting data',
    also: 'account privacy delete profile photo password export data feedback support contact email help human bug report',
    text: `Open the account button at the bottom of the sidebar and choose **Account settings** for your profile, feedback and account controls. Your profile stays out of briefs. To remove the paintbrush from the corner, turn off **Show the AI paintbrush** under **Account settings → Account**. The same switch brings it back. The choice is kept in this browser. **Export notes and metadata** downloads your notes as JSON, without the images.

To delete everything, use **Account settings → Account → Delete account** within ten minutes of signing in. This can't be undone. For help from a person, see [support](/support) or email slopless@humanbuiltai.work. The [privacy policy](/privacy) explains what is stored.`,
  },
  {
    id: 'guest',
    title: 'Guest libraries',
    also: 'guest invitation code temporary access expire seven days',
    text: `A guest code opens a temporary library that is private to your browser. It lasts seven days or until the invitation is revoked, and holds up to 20 references. Guests can't connect agents over MCP or move a guest library into an account, so export your notes before it ends.`,
  },

  // Connecting Slopless
  {
    id: 'connect',
    title: 'Connecting an agent to Slopless',
    also: 'connect mcp setup agent link authorize sign in address url endpoint install server slopless_cloud',
    text: `In the sidebar, open **AI tools**, then **Connect a tool** or **Manage connections**. Choose your agent and copy its command. On a local copy, the sidebar has **Connect AI tools** instead. The hosted address is \`https://slopless.humanbuiltai.work/mcp\`.

After you add it, your agent opens a browser window. Sign in with the account that owns your library and choose **Allow access**. Then start a new chat and ask: "Use Slopless to list my projects and tell me which Direction is the default." If the names match your library, it works.`,
  },
  {
    id: 'claude-code',
    title: 'Slopless in Claude Code',
    also: 'claude code terminal cli command anthropic',
    text: `Run this in your terminal:

\`\`\`
claude mcp add --transport http --scope user slopless_cloud https://slopless.humanbuiltai.work/mcp
\`\`\`

Then open Claude Code, type \`/mcp\`, choose **slopless_cloud** and select **Authenticate**. \`--scope user\` makes it available in all your projects. Leave it out to add it to the current project only.`,
  },
  {
    id: 'claude-desktop',
    title: 'Slopless in Claude Desktop or on the web',
    also: 'claude desktop claude.ai web connector custom plugins app browser',
    text: `In Claude Desktop, open **Plugins → Your plugins → Add custom connector**. On the web, open Claude's connector settings and choose **Add → Custom → Web**.

Paste \`https://slopless.humanbuiltai.work/mcp\`, continue, then choose **Add** and **Connect**. Sign in and review the access before you approve. In a new chat, check that Slopless is on under **+ → Connectors**. The [guide](/docs) has example prompts.`,
  },
  {
    id: 'codex',
    title: 'Slopless in Codex',
    also: 'codex openai chatgpt cli toml',
    text: `Run these in your terminal:

\`\`\`
codex mcp add slopless_cloud --url https://slopless.humanbuiltai.work/mcp
codex mcp login slopless_cloud
\`\`\`

Allow access in the browser, then start a new chat. \`codex mcp list\` shows whether it was added.`,
  },
  {
    id: 'antigravity',
    title: 'Slopless in Google Antigravity',
    also: 'antigravity google agy gemini app zsh command not found',
    text: `In the Antigravity app:

1. Open **Plugins**, then **Installed**, and scroll to **MCP Servers**. Choose **+**, then **+ Custom**. Leave the search box empty, because Slopless isn't in the store.
2. Paste \`https://slopless.humanbuiltai.work/mcp\` as the server URL and choose **Continue**.
3. Name it **slopless_cloud**, choose **Add**, then **Authenticate**, and allow access in your browser.
4. Start a new chat.

If you use the Antigravity CLI, run this in your terminal instead. If it says **command not found: agy**, you only have the app.

\`\`\`
agy mcp add --type http slopless_cloud https://slopless.humanbuiltai.work/mcp
\`\`\`

Then type \`/mcp\` in the Antigravity CLI, choose **slopless_cloud** and authenticate.`,
  },
  {
    id: 'other-agent',
    title: 'Slopless in another agent',
    also: 'cursor vscode vs code copilot windsurf zed other client editor json manual',
    text: `Any MCP client that supports Streamable HTTP and OAuth sign-in should work. Add a remote server with the address \`https://slopless.humanbuiltai.work/mcp\` and sign in when asked. Editors keep this setting in different places, so check your editor's MCP documentation for the exact file or menu.`,
  },
  {
    id: 'tools',
    title: 'The Slopless tools',
    also: 'tools list_library get_design_brief review_design get_critique_brief check_finished_file report_reference_usage add_reference add_finished_piece what can agent do',
    text: `A connected agent gets these tools:

- \`list_library\` lists project names, reference counts and Directions.
- \`get_design_brief\` builds the brief for a task.
- \`review_design\` checks evidence from the finished page against the brief.
- \`get_critique_brief\` gives a fresh reviewer what it needs for a second opinion.
- \`check_finished_file\` measures bleed, image sharpness and logo size from a finished file.
- \`report_reference_usage\` explains which references shaped the design.
- \`add_reference\` makes a single-use upload link that lasts 15 minutes. You confirm the image yourself.
- \`add_finished_piece\` saves a finished design to Work when you ask.

You don't need to memorize these. Say "use Slopless" with your task and the agent picks the tool.`,
  },
  {
    id: 'keys',
    title: 'Connection keys',
    also: 'connection key keys token keeps disconnecting finicky dropping hourly renewal',
    text: `Codex and Antigravity renew their browser sign-in about every hour and can lose it. A connection key never needs renewing.

1. Open **AI tools**, then **Manage connections**, and choose Codex or Antigravity under **Set up an agent**.
2. Open **Does Codex keep disconnecting? Use a key** and choose **Create a key**.
3. Follow the steps shown there. Both use a terminal command. For Antigravity you can also add the key in its app.

Slopless shows a key once and can't show it again. A key reads your whole library, can prepare upload links and can have a finished file measured. It can't start paid artwork or save to Work, so use the browser sign-in for those. Anyone who has the key can use it until you switch it off under **Connected agents**. Never paste a key into a chat, including this one.`,
  },
  {
    id: 'access',
    title: 'What a connected agent can see',
    also: 'permission access revoke disconnect remove safe security see read private grant',
    text: `A connected agent can read notes, images, Directions and saved Gut Check reactions across all your projects. Naming a project narrows one request but doesn't limit the permission. Agents can't change your Directions or add a reference without you confirming it. They can add a finished piece to Work when you ask.

Briefs with images include private links to the originals for agents that can't show images. The links expire after an hour.

**AI tools** in the sidebar shows which agents are connected, and the last brief one pulled with its project. It can't tell whether a finished design followed that brief. To remove access, choose **Manage connections** there and switch the agent off.`,
  },
  {
    id: 'trouble',
    title: 'When Slopless won’t connect',
    also: 'troubleshoot problem broken error not working missing fails wrong library expired cannot find project unauthorized 401 oauth token refresh failed parse server response resources/list startup replace earlier sign-in',
    text: `Try these in order:

1. Start a new chat. Most agents load their tools when a session begins.
2. Check the server's status with \`/mcp\` in Claude Code or \`codex mcp list\` for Codex.
3. Sign in again with the account that owns your library. Wrong projects usually mean the wrong account.
4. If the sign-in link expired, start over from the agent instead of reusing the old tab.
5. Check that the address ends in \`/mcp\`.
6. If the agent says **slopless_cloud** is missing but Slopless is connected under another name, copy a fresh prompt from **Build brief**. Older prompts asked for that exact name.
7. If Codex says **OAuth token refresh failed: Failed to parse server response**, its saved sign-in may have ended. Run \`codex mcp logout slopless_cloud\`, then \`codex mcp login slopless_cloud\`, using your own server name if it differs. Leave **Replace my earlier Codex sign-ins** off, then quit Codex and start a new chat.
8. If Codex or Antigravity keeps losing its sign-in, switch it to a connection key. See **Connection keys**.

A local copy of Slopless keeps its own library, so it won't show hosted references. If you're still stuck, see [support](/support).`,
  },

  // MCP and coding agents in general
  {
    id: 'mcp',
    title: 'What an MCP server is',
    also: 'mcp model context protocol server servers meaning define stand for explain basics work',
    text: `MCP stands for Model Context Protocol. It's an open standard that lets an AI app use outside tools and information through one common connection. A service builds one MCP server, and any agent that speaks MCP can use it.

An MCP server isn't necessarily a big machine somewhere. It's a program that says "here is what I can do" and answers when asked. It can run on your laptop or on the web. Slopless is one, and it gives agents your design library.`,
  },
  {
    id: 'mcp-agents',
    title: 'How coding agents use MCP servers',
    also: 'coding agent use call tool flow host client loop decide model works together how do',
    text: `There are three parts. The **host** is the app you talk to, such as Claude Code. Inside it, a **client** manages the connection to each **server**.

1. The client asks the server which tools it has. Each comes with a name, a description and the inputs it expects.
2. You ask for something. The model reads those descriptions and decides whether a tool would help.
3. The host asks for your approval if its settings require it, then the client sends the call.
4. The server does the work and returns a result, which joins the conversation. The model reads it and carries on.

The model never runs the tool itself. It asks, and the host carries out the request.`,
  },
  {
    id: 'primitives',
    title: 'Tools, resources and prompts',
    also: 'tool resource prompt primitive difference elicitation features offers extension apps',
    text: `An MCP server can offer three things:

- **Tools** are actions the model can choose to call, such as searching or creating an issue.
- **Resources** are information that can be read, such as files or records.
- **Prompts** are ready-made requests that you start yourself, often from a menu or slash command.

Tools are the most widely supported. A server can also ask you for missing details partway through, which is called elicitation. Support for the rest varies between agents.`,
  },
  {
    id: 'transports',
    title: 'Local and remote servers',
    also: 'transport stdio http streamable sse local remote difference hosted run laptop',
    text: `A **local** server runs on your computer. The agent starts it with a command and talks to it over standard input and output, called stdio. It suits files and programs on your machine.

A **remote** server runs on the web and is reached by its address over Streamable HTTP. Nothing to install, and you usually sign in through the browser. Slopless works this way.

You may see an older type called SSE. It's deprecated, so choose HTTP when both are offered.`,
  },
  {
    id: 'auth',
    title: 'Signing in to MCP servers',
    also: 'oauth token api key bearer authentication login credentials header secret environment variable',
    text: `Remote servers often use OAuth. Your agent opens a browser, you sign in with the service and approve access, and the agent receives a token. Your password never goes to the agent, and you can revoke the access later.

Other servers use an API key. Keep keys in environment variables instead of a config file you might commit, and give each key the least access that does the job. Never paste a key into a chat, including this one.`,
  },
  {
    id: 'config',
    title: 'Where MCP servers are configured',
    also: 'config configuration file scope user project local mcp.json toml team share where list remove command',
    text: `**Claude Code** has three scopes. Local is the default and covers you in one project. User covers you in every project. Project writes a \`.mcp.json\` file that your team can share through Git. Use \`claude mcp list\` to see servers and \`claude mcp remove <name>\` to remove one.

**Codex** uses \`~/.codex/config.toml\`, or \`.codex/config.toml\` in a trusted project. Use \`codex mcp list\` to see servers.

Other editors have their own file or settings page. Keep secrets out of any file you share.`,
  },
  {
    id: 'safety',
    title: 'Using MCP servers safely',
    also: 'safe security risk trust prompt injection dangerous malicious approve permission third party',
    text: `Treat an MCP server like any software you install:

- Add servers from people you trust, and prefer the service's official one.
- A local server runs with your computer's permissions, so check the command before you add it.
- Read approval requests, especially for tools that write, delete, send or spend.
- Grant the narrowest access that works. Read-only is a good place to begin.
- Content a tool brings back can contain instructions meant to mislead the agent. This is called prompt injection. Be careful about combining private data, untrusted content and tools that can send things out.`,
  },
  {
    id: 'context',
    title: 'How many MCP servers to use',
    also: 'context window tokens slow many too much cost performance limit confused number',
    text: `Tool descriptions and results take up room in the model's context, which is the text it can consider at once. Too many tools can use up that room and make it harder to pick the right one. Some agents load tool descriptions only when needed, which helps.

Keep the servers you use, turn off the rest, and name the one you want when it matters: "Use Slopless to brief this page."`,
  },
  {
    id: 'versus',
    title: 'MCP, APIs, skills and instruction files',
    also: 'api difference versus vs skill claude.md agents.md plugin rules instructions compare cli function calling',
    text: `- An **API** is how programs talk to a service. An MCP server often wraps an API and describes it so a model can use it.
- An **instruction file**, such as \`CLAUDE.md\` or \`AGENTS.md\`, holds standing notes the agent reads for a project.
- A **skill** is a packaged set of instructions for one kind of task.
- **MCP** gives the agent live tools and data.

They work well together. Instructions tell the agent how you like things done, and MCP gives it something to do them with.`,
  },
  {
    id: 'build',
    title: 'Building your own MCP server',
    also: 'build create make write own develop sdk typescript python inspector test',
    text: `Start with an official SDK, such as the TypeScript or Python one. Choose one or two useful tasks, then write a tool for each with a clear name, a plain description and a strict input schema. The description matters most, because that is what the model reads when choosing.

Use stdio for something that runs on your own machine and Streamable HTTP for something others will reach. Test it with the MCP Inspector before you connect an agent. The [MCP documentation](https://modelcontextprotocol.io) has the current guides.`,
  },
  {
    id: 'mcp-trouble',
    title: 'Fixing an MCP server that won’t work',
    also: 'debug troubleshoot failed not showing tools missing broken error timeout logs path node general any other',
    text: `First find out which part is failing:

- **The server isn't listed.** It may be saved in another project or scope. Check the config, then restart the session.
- **It's listed but failed.** For a local server, run its command in a terminal and read the error. A missing program or wrong path is the usual cause. For a remote one, check the address.
- **It needs sign-in.** Authenticate again. A 401 or 403 error means the login or permission is the problem.
- **It's connected but unused.** Name the server and tool in your request, and check that the tool is switched on.`,
  },
  {
    id: 'prompting',
    title: 'Getting better designs from an agent',
    also: 'better results prompt tips generic looks ai improve example ask',
    text: `Give the agent something specific to stand on:

1. Name the page, who it's for and what they should do there.
2. Choose two or three references and say what to borrow from each one.
3. Ask for the brief first: "Use Slopless to brief this pricing page. Tell me what each reference contributes before you write code."
4. Build, then ask for a review at desktop and phone widths.
5. Change one thing at a time.

If the wording is final, put it in quotes, like: A street sign that says "OPEN LATE". The brief tells the agent to use only that copy and suggest any extra line separately.

When you like a decision, add it to Design memory so you only have to make it once.`,
  },
]
