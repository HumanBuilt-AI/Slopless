export const metadata = {
  title: 'Slopless privacy policy · HumanBuiltAI',
  description:
    'How the hosted Slopless library and its Claude connector handle your account, references, requests and uploads.',
}
export default function Privacy() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p>Last updated December 29, 2026</p>
      <p>
        HumanBuiltAI operates the hosted Slopless library and its connector. This policy covers{' '}
        <a href="/">slopless.humanbuiltai.work</a> and requests to its MCP server. A separate local
        installation keeps its own library.
      </p>
      <h2>What we collect and why</h2>
      <p>
        <strong>Account.</strong> We use your email, account ID, sign-in provider and session
        information to authenticate you and control access. You can add a display name and photo.
        Your browser stores session information and local preferences so you can stay signed in and
        resume work.
      </p>
      <p>
        <strong>Library.</strong> We store projects, images, source links, notes, tags, saved
        preferences, Directions, briefs you build in Slopless and analysis results to organize
        references, recommend designs and build briefs. Use only material you have permission to
        share. When original storage is enabled, new still images retain the uploaded file,
        including embedded metadata. The app assembles brief downloads on your device. Review files
        and project guidelines before sharing them. Copies you share outside Slopless remain with
        the recipient.
      </p>
      <p>
        <strong>Support.</strong> In-app feedback includes your account ID, message, topic and
        submission time. We use it to investigate problems and respond to requests. Public GitHub
        issues are visible to others.
      </p>
      <h2>When you connect Claude</h2>
      <p>
        Approving access lets Claude request project and Direction names, reference counts, notes,
        preferences, project guidelines, analysis and selected images across your hosted library. A
        project choice narrows a request but does not limit the account permission. Claude receives
        tool results and handles them under its own policies.
      </p>
      <p>
        A brief with images also includes a private link to each normalized JPEG preview. A link
        works without signing in and expires after 60 minutes, so avoid sharing a chat that contains
        one. We record when each connected agent last made a request, when it last pulled a brief
        and which project that brief was for. You can see this under <strong>AI tools</strong>.
      </p>
      <p>
        You can also create a connection key for an agent. It gives the same read access to your
        library until you revoke it. We store a one-way fingerprint of the key, its name and when it
        was created and last used. The key itself is shown to you once and never stored by Slopless.
      </p>
      <p>
        Slopless processes the arguments Claude sends, such as a task, reference choices, review
        observations and optional captures. The connector does not fetch your chat history or save
        review captures or reference usage reports to your library. Generated briefs are saved only
        if you choose to keep them. A prepared upload stores a temporary ticket with the project and
        any supplied note or source. You choose and confirm the file in Slopless before it is saved.
        A finished file or screenshot sent to be measured is read once and discarded. No AI provider
        receives it from Slopless.
      </p>
      <p>
        <strong>Work.</strong> Approved generation sends your prompt and chosen images to OpenAI or
        Google. By default, Slopless keeps only the latest loop’s identifiers, limits, status and
        ranking. If you choose to save a session to Work, we also keep the brief, reference names
        and IDs, prompts, generated images, reviews, usage, costs and decisions in your account.
        Each snapshot remains until you delete that session or account, even if you remove a project
        or reference. Copying a branch prompt includes saved content. Review it before sharing.
        Finished pieces you add, or ask a connected agent to add, are kept the same way with their
        title and note.
      </p>
      <p>
        <strong>Background runs.</strong> When you approve an autonomous session, Slopless saves it
        in Work. Anthropic receives your brief, selected references and generated artwork for
        planning and visual review. When the preview lists Vercel AI Gateway, Vercel also processes
        those inputs to connect to Claude. OpenAI or Google receives the generation prompts,
        selected references and any generated image chosen for editing. Closing the app leaves the
        run active. Stop it in Work to prevent further requests. A request already sent may still be
        billed.
      </p>
      <h2>Services that process data</h2>
      <p>
        <strong>Vercel and Supabase</strong> provide hosting, authentication, database and file
        storage. These services may process technical data such as IP addresses, timestamps, browser
        information and request logs to operate and protect the service. If you choose a third-party
        sign-in provider, it handles that sign-in.
      </p>
      <p>
        <strong>OpenAI.</strong> Where optional image descriptions are available, choosing one sends
        the image and analysis instructions to OpenAI. If you choose it during an upload, that
        browser keeps it on for later uploads until you turn it off. Slopless requests that the
        response not be stored by the API. Provider safety logs may still apply. Basic palette
        extraction runs on the Slopless server.
      </p>
      <p>
        <strong>The paintbrush helper.</strong> When you ask the paintbrush a question in a
        signed-in account, the recent messages in that chat and the name of the section you have
        open go to OpenAI to write the answer. Slopless requests that the response not be stored by
        the API. The helper cannot read your library, and Slopless does not save the chat. It clears
        when you reload the page. Avoid including confidential information in questions.
      </p>
      <p>
        <strong>Discover.</strong> External image searches send the submitted query and any site
        filter to SerpApi for Google Images, or the query to the Art Institute of Chicago for museum
        searches. Avoid entering confidential information in external searches.
      </p>
      <p>
        <strong>Umami.</strong> We measure page visits and actions such as sign-ups, search source,
        saved references, Gut Check progress and successful connector initialization. The site
        excludes URL queries and fragments from page tracking. Search events identify the source
        without sending the search text.
      </p>
      <h2>Retention and deletion</h2>
      <p>
        We keep your hosted library until you remove items or delete your account. Account details
        and linked feedback remain until account deletion. Upload tickets work once for 15 minutes.
        Expired tickets may remain until a later cleanup. Guest access expires after seven days
        unless revoked earlier. Expiration alone does not delete guest data.
      </p>
      <p>
        Use <strong>AI tools → Manage connections</strong> to revoke a connection. To delete the
        account, sign in again and use <strong>Account settings → Account → Delete account</strong>{' '}
        within ten minutes. Successful deletion removes hosted images, the sign-in account and
        associated database records. Separately stored backups, technical logs and analytics follow
        the providers’ retention schedules. Copies already shared with Claude, downloaded or posted
        publicly must be managed separately.
      </p>
      <h2>Contact HumanBuiltAI</h2>
      <p>
        For questions about your data or to request access, correction or deletion, email{' '}
        <a href="mailto:slopless@humanbuiltai.work">slopless@humanbuiltai.work</a> or use{' '}
        <strong>Account settings → Feedback</strong> in Slopless. See <a href="/support">support</a>{' '}
        for help. Never include passwords, tokens or private links.
      </p>
    </>
  )
}
