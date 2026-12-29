import { AgentMark } from './agent-mark'
import { ClaudeDesktop } from './claude-desktop'
import { AntigravitySteps, AntigravityTerminal } from './antigravity-setup'
import { mcpEndpoint } from './mcp-setup'
import { useEffect, useRef, useState } from 'react'
import { RotateCcw, Check, ChevronDown, ArrowRight, Heart, UserRound } from 'lucide-react'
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

function SetupMeter({ steps }: { steps: boolean[] }) {
  const count = steps.filter(Boolean).length
  return (
    <svg
      className="setup-meter"
      viewBox="0 0 32 32"
      role="progressbar"
      aria-label="Steps complete"
      aria-valuemin={0}
      aria-valuemax={steps.length}
      aria-valuenow={count}
    >
      {steps.map((done, i) => (
        <circle
          key={titles[i]}
          cx="16"
          cy="16"
          r="13"
          pathLength="360"
          transform={`rotate(${i * 120 - 82} 16 16)`}
          strokeDasharray="104 256"
          data-done={done}
        />
      ))}
      {count === steps.length && <path d="M10 16l4 4 8-9" />}
    </svg>
  )
}

export function SetupReminder({ progress, actions }: SetupProps) {
  const [pinned, toggle] = useState(false)
  const [hover, preview] = useState(false)
  const complete = progress.next === -1
  const [finished, finish] = useState(complete)
  if (!complete && finished) finish(false)
  useEffect(() => {
    if (!complete) return
    const timer = setTimeout(() => finish(true), 1500)
    return () => clearTimeout(timer)
  }, [complete])
  if (finished && complete) return null
  const expanded = !complete && (pinned || hover)
  return (
    <section
      className="setup-reminder"
      aria-label="Setup progress"
      onPointerLeave={() => preview(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && expanded) {
          e.currentTarget.querySelector('button')?.focus()
          preview(false)
          toggle(false)
        }
      }}
    >
      <button
        aria-expanded={expanded}
        disabled={complete}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse' && !pinned) preview(true)
        }}
        onClick={(e) => {
          const panel = e.currentTarget.parentElement
          preview(false)
          toggle(!pinned)
          if (!pinned) requestAnimationFrame(() => panel?.scrollIntoView({ block: 'nearest' }))
        }}
      >
        <SetupMeter steps={progress.steps} />
        {complete ? 'Setup complete' : 'Finish Slopless setup'} <span>{progress.count}/3</span>
        {!complete && <ChevronDown aria-hidden="true" />}
      </button>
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

export function useSetupReplay(inGuide: boolean) {
  const [frame, setFrame] = useState<number | null>(null)
  if (!inGuide && frame !== null) setFrame(null)
  useEffect(() => {
    if (frame === null) return
    const timer = window.setTimeout(
      () => setFrame(frame === titles.length ? null : frame + 1),
      frame === titles.length ? 1500 : 1100,
    )
    return () => window.clearTimeout(timer)
  }, [frame])
  return {
    frame,
    steps: titles.map((_, i) => i < (frame ?? 0)),
    toggle: () => setFrame(frame === null ? 0 : null),
  }
}

export function SidebarReplay({ replay }: { replay: ReturnType<typeof useSetupReplay> }) {
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    panel.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <section ref={panel} className="setup-reminder" aria-label="Setup replay">
      <button onClick={replay.toggle} aria-label="Stop sidebar replay">
        <SetupMeter steps={replay.steps} />
        Stop replay{' '}
        <span>
          {replay.frame}/{titles.length}
        </span>
      </button>
      <ol className="replay-steps">
        {titles.map((title, i) => (
          <li key={title} aria-current={i === replay.frame ? 'step' : undefined}>
            <StepMark index={i} done={replay.steps[i]} />
            {replay.steps[i] && <span className="sr-only">Completed, </span>}
            {title}
          </li>
        ))}
      </ol>
    </section>
  )
}

export function GetStarted({
  replay,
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
  replay: ReturnType<typeof useSetupReplay>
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
  const replaying = complete && replay.frame !== null
  const shownSteps = replaying ? replay.steps : steps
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
  const command = cloud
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
          <h2>
            {replaying ? 'Setup replay' : complete ? 'Slopless is set up' : 'Finish Slopless setup'}
          </h2>
          <div className="setup-controls">
            <span role="status">
              <SetupMeter steps={shownSteps} />
              {replaying ? replay.frame : count} of 3 complete
            </span>
            {complete && (
              <button className="text-link setup-replay" onClick={replay.toggle}>
                <RotateCcw aria-hidden="true" />
                {replaying ? 'Stop replay' : 'Replay setup'}
              </button>
            )}
          </div>
        </div>
        <ol>
          {titles.map((title, i) => (
            <li key={title} aria-current={i === next ? 'step' : undefined}>
              <StepMark done={shownSteps[i]} index={i} />
              <div>
                <h3>
                  {shownSteps[i] && <span className="sr-only">Completed, </span>}
                  {title}
                </h3>
                <p>{descriptions[i]}</p>
                {i === 1 && (
                  <button className="text-link" disabled={replaying} onClick={directions}>
                    View Directions
                  </button>
                )}
              </div>
              <button
                className={i === next ? 'btn primary' : 'btn'}
                disabled={replaying || (i === 2 && !personal.length)}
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
            <h3>Gut Check{gutSaved ? ' · Started' : ''}</h3>
            <p>
              {gutSaved
                ? 'There are always new designs to rate. Your default direction keeps learning.'
                : 'Rate designs for as long as you like. Your default direction learns what you like.'}
            </p>
          </div>
          <button className="btn" onClick={gutCheck}>
            {gutSaved ? 'Keep rating' : 'Try Gut Check'}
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
              <AgentMark name={a} />
              {a}
            </button>
          ))}
        </div>
        {desktop ? (
          <ClaudeDesktop endpoint={url} />
        ) : antigravity ? (
          <div className="agents stack">
            <AntigravitySteps endpoint={url} />
            <AntigravityTerminal endpoint={url} />
          </div>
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
              {antigravity ? 'Plugins → Installed' : claude ? '/mcp' : 'codex mcp list'} and restart
              the session.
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
          To check your own project and task, open <strong>Test with your agent</strong> in a
          generated brief and copy the test prompt. When you’re ready to build, use{' '}
          <strong>Copy for connected agent</strong>.
        </p>
        <Snippet
          label="Copy review prompt"
          value="Compare the implementation with the brief and our brand guidelines. Identify anything that feels generic or copied. Show which references informed the layout and typography, then propose one specific improvement before editing."
        />
      </section>
    </article>
  )
}
