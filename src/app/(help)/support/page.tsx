export const metadata = {
  title: 'Slopless support · HumanBuiltAI',
  description: 'Get help with sign-in, connector permissions, design briefs and account data.',
}
export default function Support() {
  return (
    <>
      <h1>Slopless support</h1>
      <p>
        Email <a href="mailto:slopless@humanbuiltai.work">slopless@humanbuiltai.work</a> for help
        with sign-in, account access, privacy or security. Describe the problem without including
        passwords, private files or upload links.
      </p>
      <p>
        If you’re signed in, you can also send a message through{' '}
        <strong>Account settings → Feedback</strong>. Your message goes to HumanBuiltAI with your
        account ID.
      </p>
      <p>
        For a public bug report,{' '}
        <a href="https://github.com/HumanBuilt-AI/Slopless/issues/new">open a GitHub issue</a>.
        Include your app version, the step that failed and a redacted error message. Keep account
        details, client work, sign-in links and upload links out of public reports.
      </p>
      <h2>Claude shows Browser or a plain S</h2>
      <p>
        Browser is a separate plugin. Open <strong>Plugins → Your plugins</strong> and look for
        Slopless. A custom connection can show a plain S. Check the URL against the{' '}
        <a href="/docs">setup guide</a> and look for five tools after connecting.
      </p>
      <h2>The sign-in link expired</h2>
      <p>
        Return to Slopless in Claude and select <strong>Connect</strong> again. Complete the newest
        browser request with the account that owns your library. Avoid reusing an older sign-in tab.
      </p>
      <h2>Claude can’t find my project</h2>
      <p>
        Check that Slopless and its library tool are enabled in Claude. In a new chat, ask Claude to
        list your Slopless projects. The hosted connector can’t see a local library. If another
        account is connected, disconnect it and sign in again.
      </p>
      <h2>A review says it’s incomplete</h2>
      <p>
        Ask Claude which checks need evidence. Supply an observation or an authorized screenshot of
        the rendered page for each missing check. Remove private information first.
      </p>
      <h2>An upload link stopped working</h2>
      <p>
        Links expire after 15 minutes and work once. Ask Claude for a new link for the same project,
        sign in to Slopless and confirm the image there.
      </p>
      <h2>Remove access or data</h2>
      <p>
        Use <strong>AI tools → Manage in Connect MCP</strong> in Slopless to revoke a grant. To
        delete the hosted account, open <strong>Account settings → Account → Delete account</strong>
        . See the <a href="/privacy">privacy policy</a> for what happens to stored data.
      </p>
    </>
  )
}
