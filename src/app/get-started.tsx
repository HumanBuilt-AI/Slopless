import { ClaudeDesktop } from './claude-desktop'
import { antigravityCommand, mcpEndpoint } from './mcp-setup'
import { useEffect, useRef, useState } from 'react'
import { RotateCcw, Check, ChevronDown, ArrowRight, Heart, UserRound } from 'lucide-react'
import type { setupProgress } from '@/lib/setup'
import './setup.css'
import { cloud } from './client'
import { CopyButton } from './shared'

// Monochrome marks from https://github.com/lobehub/lobe-icons (MIT)
const agentMarks = {
  antigravity:
    'M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z',
  claude:
    'M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z',
  codex:
    'M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z',
}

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
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="white"
                fillRule="evenodd"
              >
                <path
                  d={
                    a === 'Codex'
                      ? agentMarks.codex
                      : a === 'Google Antigravity'
                        ? agentMarks.antigravity
                        : agentMarks.claude
                  }
                />
              </svg>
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
