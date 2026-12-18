import { useState } from 'react'
import { cloud } from './client'
import { CopyButton } from './shared'

function Snippet({ label, value }: { label: string; value: string }) {
  return (
    <div className="snippet">
      <code>{value}</code>
      <CopyButton key={value} value={value} label={label} />
    </div>
  )
}

export function GetStarted({
  connect,
  directions,
  gutCheck,
}: {
  connect: () => void
  directions: () => void
  gutCheck: () => void
}) {
  const [agent, select] = useState('Claude Code')
  const claude = agent === 'Claude Code'
  const url = window.location.origin + '/mcp'
  const name = cloud ? 'slopless_cloud' : 'slopless'
  const command = cloud
    ? claude
      ? 'claude mcp add --transport http ' + name + ' ' + url
      : 'codex mcp add ' + name + ' --url ' + url + '\ncodex mcp login ' + name
    : claude
      ? 'claude mcp add --transport stdio slopless -- node --import tsx src/mcp/stdio.ts'
      : 'npm run mcp:connect'
  return (
    <article className="guide connection">
      <p>
        Give {agent} a visual starting point. Slopless turns your references and{' '}
        <strong>Directions</strong> into a design brief your coding agent can read through the Model
        Context Protocol (MCP).
      </p>
      <section>
        <h3>
          <small>01</small>Set the direction
        </h3>
        <p>
          Save references to a project and name what caught your eye. “Borrow the rhythm of the
          headlines, keep our brand typeface” gives your agent room to create something original. A
          Direction captures what to favor and what to avoid across the project.
        </p>
        <p>
          Star designs you’d like to see more of. For You looks for recurring traits, like
          restrained palettes or oversized type. Briefs can suggest patterns from relevant stars.
          Your brand rules and explicit choices come first.
        </p>
        <button className="btn" onClick={directions}>
          View Directions
        </button>
        <p>
          Rate 24 designs and compare six pairs in Gut Check. Choose whether to use the results in
          your briefs. Your project instructions come first.
        </p>
        <button className="btn" onClick={gutCheck}>
          Try Gut Check
        </button>
      </section>
      <section>
        <h3>
          <small>02</small>Connect your agent
        </h3>
        <div role="group" aria-label="Coding agent">
          {['Claude Code', 'Codex'].map((a) => (
            <button key={a} className="btn" aria-pressed={agent === a} onClick={() => select(a)}>
              {a}
            </button>
          ))}
        </div>
        <p>
          With the {agent} CLI installed, run this in Terminal from{' '}
          {cloud ? 'your project folder' : 'the Slopless repository using Node 24'}.
        </p>
        <Snippet value={command} label="Copy command" />
        <p>
          {cloud
            ? claude
              ? 'Start Claude Code, open /mcp and select slopless_cloud to authenticate.'
              : 'Follow the browser sign-in prompt.'
            : 'Open a new ' +
              agent +
              ' session in this folder. This command connects directly to your local library.'}{' '}
          {cloud ? 'Review the request before granting access. ' : ''}Connected agents can read
          notes and images across all projects.
        </p>
        <div className="guide-meta">
          MCP server address{!cloud ? ' · HTTP requires a local token' : ''}
        </div>
        <Snippet value={url} label="Copy address" />
        <button className="btn" onClick={connect}>
          {cloud ? 'Manage access' : 'Manage local token'}
        </button>
      </section>
      <section>
        <h3>
          <small>03</small>Try a brief
        </h3>
        <p>
          Paste this into a new chat in {agent}. Check that the Direction matches your default. If
          the server is missing, check {claude ? '/mcp' : 'codex mcp list'} and restart the session.
        </p>
        <Snippet
          label="Copy test prompt"
          value={
            'Use ' +
            name +
            ' to call get_design_brief for a festival homepage. Name the Direction, explain what you would borrow from each available reference and suggest one design check. Leave files unchanged.'
          }
        />
        <p>
          For a real task, choose <strong>Build brief</strong>, pick your project and copy its
          prompt into the chat. After the first pass, ask for a review.
        </p>
        <Snippet
          label="Copy review prompt"
          value="Compare the implementation with the brief and our brand guidelines. Identify anything that feels generic or copied. Show which references informed the layout and typography, then propose one specific improvement before editing."
        />
      </section>
    </article>
  )
}
