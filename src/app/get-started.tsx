import { ClaudeDesktop } from './claude-desktop'
import { antigravityCommand, mcpEndpoint } from './mcp-setup'
import { useState } from 'react'
import { Check, ChevronDown, ArrowRight, Heart, UserRound } from 'lucide-react'
import type { setupProgress } from '@/lib/setup'
import './setup.css'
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

type SetupProps = {
  progress: ReturnType<typeof setupProgress>
  actions: (() => void)[]
}
const titles = ['Add a reference', 'Set your default style', 'Preview a brief']
function StepMark({ done, index }: { done: boolean; index: number }) {
  return (
    <span className="setup-mark" aria-hidden="true">
      {done ? <Check /> : index + 1}
    </span>
  )
}

export function SetupReminder({ progress, actions }: SetupProps) {
  const [expanded, toggle] = useState(false)
  return (
    <section className="setup-reminder" aria-label="Setup progress">
      <button
        aria-expanded={expanded}
        onClick={(e) => {
          const panel = e.currentTarget.parentElement
          toggle(!expanded)
          if (!expanded) requestAnimationFrame(() => panel?.scrollIntoView({ block: 'nearest' }))
        }}
      >
        Finish Slopless setup <span>{progress.count}/3</span>
        <ChevronDown aria-hidden="true" />
      </button>
      <progress max={3} value={progress.count} aria-label="Steps complete" />
      {titles.map((title, i) =>
        expanded || i === progress.next ? (
          <button
            key={title}
            disabled={i === 2 && !progress.personal.length}
            onClick={actions[i]}
            aria-label={(progress.steps[i] ? 'Completed, ' : 'Setup, ') + title}
          >
            <StepMark index={i} done={progress.steps[i]} />
            {title}
          </button>
        ) : null,
      )}
    </section>
  )
}

export function GetStarted({
  progress,
  actions,
  hidden,
  dismiss,
  avatar,
  account,
  gutSaved,
  connect,
  directions,
  gutCheck,
}: SetupProps & {
  hidden: boolean
  dismiss: (hide: boolean) => void
  avatar: boolean
  account: () => void
  gutSaved: boolean
  connect: () => void
  directions: () => void
  gutCheck: () => void
}) {
  const [agent, select] = useState('Claude Code')
  const { personal, direction, steps, count, next } = progress
  const complete = next === -1
  const descriptions = [
    personal.length
      ? personal.length +
        ' personal reference' +
        (personal.length === 1 ? '' : 's') +
        ' saved. Use notes to explain what to borrow.'
      : 'Save one image of your own. Try two or three to show what you like about type, layout and color.',
    '“' +
      direction.name +
      '” is your default Direction. Set what to favor or avoid across projects. You can override it for any project.',
    steps[2]
      ? 'You’ve previewed a brief with your own reference. You can try another task anytime.'
      : personal.length
        ? 'Start with “' +
          personal[0].title +
          '” from ' +
          personal[0].project +
          '. Enter a task to see how your Direction and reference notes guide the brief.'
        : 'Add a reference to see how it shapes a brief for your coding agent.',
  ]
  const labels = [
    steps[0] ? 'Add another' : 'Add image',
    'Edit style',
    steps[2] ? 'Try again' : 'Preview brief',
  ]
  const antigravity = agent === 'Google Antigravity'
  const desktop = agent === 'Claude Desktop'
  const agents = ['Claude Code', 'Codex']
  if (cloud) agents.unshift('Claude Desktop')
  if (cloud) agents.push('Google Antigravity')
  const claude = agent === 'Claude Code'
  const url = mcpEndpoint(window.location.origin, Boolean(cloud))
  const name = desktop ? 'Slopless' : cloud ? 'slopless_cloud' : 'slopless'
  const command = antigravity
    ? antigravityCommand(url)
    : cloud
      ? claude
        ? 'claude mcp add --transport http ' + name + ' ' + url
        : 'codex mcp add ' + name + ' --url ' + url + '\ncodex mcp login ' + name
      : claude
        ? 'claude mcp add --transport stdio slopless -- node --import tsx src/mcp/stdio.ts'
        : 'npm run mcp:connect'
  return (
    <article className="guide connection">
      <div className="setup">
        <div className="setup-heading">
          <h2>{complete ? 'Slopless is set up' : 'Finish Slopless setup'}</h2>
          <span role="status">{count} of 3 complete</span>
        </div>
        <progress max={3} value={count} aria-label="Steps complete" />
        <ol>
          {titles.map((title, i) => (
            <li key={title} aria-current={i === next ? 'step' : undefined}>
              <StepMark done={steps[i]} index={i} />
              <div>
                <h3>
                  {steps[i] && <span className="sr-only">Completed, </span>}
                  {title}
                </h3>
                <p>{descriptions[i]}</p>
                {i === 1 && (
                  <button className="text-link" onClick={directions}>
                    View Directions
                  </button>
                )}
              </div>
              <button
                className={i === next ? 'btn primary' : 'btn'}
                disabled={i === 2 && !personal.length}
                onClick={actions[i]}
              >
                {labels[i]}
                {i === next && <ArrowRight aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ol>
        {!complete && (
          <button className="text-link setup-dismiss" onClick={() => dismiss(!hidden)}>
            {hidden ? 'Show setup in sidebar' : 'Hide setup from sidebar'}
          </button>
        )}
        <h2>Optional extras</h2>
        <div className="setup-extra">
          <Heart aria-hidden="true" />
          <div>
            <h3>Gut Check{gutSaved ? ' · Saved' : ''}</h3>
            <p>
              {gutSaved
                ? 'Review your preferences or change whether they appear in briefs.'
                : 'Rate 24 designs and compare six pairs. Choose whether to use your preferences in briefs.'}
            </p>
          </div>
          <button className="btn" onClick={gutCheck}>
            {gutSaved ? 'Review Gut Check' : 'Try Gut Check'}
          </button>
        </div>
        {cloud && (
          <div className="setup-extra">
            <UserRound aria-hidden="true" />
            <div>
              <h3>Profile photo{avatar ? ' · Added' : ''}</h3>
              <p>Identify your account in the sidebar. Your photo won’t affect briefs.</p>
            </div>
            <button className="btn" onClick={account}>
              {avatar ? 'Edit photo' : 'Add photo'}
            </button>
          </div>
        )}
      </div>
      <section>
        <h3>Connect your agent</h3>
        <div role="group" aria-label="Coding agent">
          {agents.map((a) => (
            <button key={a} className="btn" aria-pressed={agent === a} onClick={() => select(a)}>
              {a}
            </button>
          ))}
        </div>
        {desktop ? (
          <ClaudeDesktop endpoint={url} />
        ) : (
          <>
            <p>
              With the {agent} CLI installed, run this in Terminal from{' '}
              {cloud ? 'your project folder' : 'the Slopless repository using Node 24'}.
            </p>
            <Snippet value={command} label="Copy command" />
            <p>
              {cloud
                ? claude
                  ? 'Start Claude Code, open /mcp and select slopless_cloud to authenticate.'
                  : antigravity
                    ? 'Open Antigravity and sign in to Slopless when prompted. You can find slopless_cloud under Plugins → Installed → MCP Servers.'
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
          </>
        )}
        <button className="btn" onClick={connect}>
          {cloud ? 'Manage access' : 'Manage local token'}
        </button>
      </section>
      <section>
        <h3>Test the connection</h3>
        <p>
          Paste this into a new chat in {agent}. Check that the Direction matches your default.{' '}
          {!desktop && (
            <>
              If the server is missing, check{' '}
              {antigravity ? 'agy mcp list' : claude ? '/mcp' : 'codex mcp list'} and restart the
              session.
            </>
          )}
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
          To check your own project and task, select <strong>Copy test prompt</strong> in a
          generated brief. When you’re ready to build, use <strong>Copy prompt</strong>.
        </p>
        <Snippet
          label="Copy review prompt"
          value="Compare the implementation with the brief and our brand guidelines. Identify anything that feels generic or copied. Show which references informed the layout and typography, then propose one specific improvement before editing."
        />
      </section>
    </article>
  )
}
