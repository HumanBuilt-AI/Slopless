import Address from './address'
export const metadata = {
  title: 'Use Slopless with Claude · HumanBuiltAI',
  description:
    'Connect your Slopless library to Claude, build a design brief and review a rendered design.',
}
export default function Guide() {
  return (
    <>
      <h1>Use Slopless with Claude</h1>
      <p>
        Give Claude a few examples of what you like and explain why. Slopless turns your saved
        references, notes and design preferences into a brief Claude can use to design and review a
        page.
      </p>
      <h2>Start with a reference</h2>
      <p>
        <a href="/">Sign in to Slopless</a> with a hosted account. Save a screenshot you have
        permission to share. Add a note like “Borrow the narrow headline and generous margins, but
        keep our colors.” A Direction is a set of preferences and examples you can reuse across
        projects.
      </p>
      <h2>Connect Claude Desktop</h2>
      <ol>
        <li>
          Open <strong>Plugins → Your plugins → Add custom connector</strong>. On the web, open{' '}
          <a href="https://claude.ai/customize/connectors">Claude Connectors</a> and choose{' '}
          <strong>Add → Custom → Web</strong>.
        </li>
        <li>
          Paste the server URL and select <strong>Continue</strong>.<Address />
        </li>
        <li>
          Check that Claude detects <strong>Slopless</strong> and <strong>OAuth</strong>. If the
          form asks for a name, enter Slopless. Choose <strong>Add</strong>, then{' '}
          <strong>Connect</strong>.
        </li>
        <li>
          Sign in with the account that owns your library. Review access before approving. Claude
          can request notes and images across all your projects.
        </li>
        <li>
          In a new chat, check that Slopless is enabled under <strong>+ → Connectors</strong>. Try
          the prompt below.
        </li>
      </ol>
      <blockquote>
        Use Slopless to list my projects and tell me which Direction is the default. Leave my
        library unchanged.
      </blockquote>
      <p>
        Compare the result with your library. If you see the wrong projects,{' '}
        <a href="/support">check the account you connected</a>.
      </p>
      <h2>Try a real design task</h2>
      <blockquote>
        Use Slopless to brief a festival homepage. Explain what each reference contributes to the
        type, spacing or layout. Start with text only.
      </blockquote>
      <blockquote>
        Review the desktop and phone versions against the brief. Tell me which checks you could
        verify and which still need evidence.
      </blockquote>
      <blockquote>
        Now start a fresh subagent for a second opinion on the finished design. Show me its notes as
        written, even if you disagree.
      </blockquote>
      <h2>What the tools do</h2>
      <dl>
        <dt>list_library</dt>
        <dd>Returns project names, reference counts and Direction assignments.</dd>
        <dt>get_design_brief</dt>
        <dd>
          Builds a brief for a task. Ask for a specific project or Direction, or use the default.
          Set <code>include_images</code> to false for text only.
        </dd>
        <dt>report_reference_usage</dt>
        <dd>Returns Claude’s explanation of which references informed a design decision.</dd>
        <dt>review_design</dt>
        <dd>
          Checks observations against the brief. Screenshots are optional. Claude must supply
          evidence. The tool cannot open a browser.
        </dd>
        <dt>get_critique_brief</dt>
        <dd>
          Gives a fresh reviewer the task, Direction, references and rules for a second opinion on a
          finished design. The reviewer runs in your own AI app. Slopless adds no charge.
        </dd>
        <dt>check_finished_file</dt>
        <dd>
          Measures bleed, image sharpness and logo size from an exported file. Slopless discards the
          file afterward. Claude needs a way to send files.
        </dd>
        <dt>add_reference</dt>
        <dd>
          Creates a single-use upload link for an existing project. You have 15 minutes to choose
          and confirm an image in Slopless. The link alone saves no image.
        </dd>
        <dt>add_finished_piece</dt>
        <dd>
          Saves one finished image to your private Work page when you ask for it. Claude needs a way
          to send files. Otherwise, choose <strong>Add finished piece</strong> in Work.
        </dd>
      </dl>
      <h2>Manage access</h2>
      <p>
        Turn off individual tools in Claude’s Slopless settings or choose{' '}
        <strong>Disconnect</strong> to remove the connection. You can also revoke access in Slopless
        under <strong>AI tools → Manage connections</strong>. See{' '}
        <a href="/privacy">what data is shared</a> or <a href="/support">get help</a>.
      </p>
      <img
        className="help-painters"
        src="/cast/painters.webp"
        alt=""
        width={771}
        height={822}
        loading="lazy"
      />
    </>
  )
}
