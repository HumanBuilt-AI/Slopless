import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { agentLinks, connectedAgents, type ConnectedAgent } from './agent-grants'
import { AgentMark } from './agent-mark'
import { AppIcon } from './app-icon'
import type { useAgents } from './use-agents'
import { useSidebarCard } from './use-sidebar-card'
import { when } from './when'
import './side-card.css'
import './ai-tools.css'

function Status({ agent, known }: { agent: ConnectedAgent; known: boolean }) {
  const { brief, used } = agent
  if (brief)
    return (
      <p>
        Last brief{brief.project && ': '}
        {brief.project && <strong>{brief.project}</strong>}
        <small>{when(brief.at)}</small>
      </p>
    )
  // Until the lookup answers, only the connection itself is known.
  if (!known) return <p>Connected.</p>
  return (
    <p>
      Connected. No brief recorded yet.
      {used && <small>Last used {when(used)}</small>}
    </p>
  )
}

// A sidebar row that shows the connected agents at a glance.
export function AiTools({
  agents,
  brief,
  manage,
}: {
  agents: ReturnType<typeof useAgents>
  brief: () => void
  manage: () => void
}) {
  const { id, row, card, onBeforeToggle, leave } = useSidebarCard()
  const { grants, keys, activity, problem, retry } = agents
  const tools =
    grants && !problem
      ? connectedAgents(grants, activity?.used, activity?.briefs, keys ?? [])
      : undefined
  const main = tools?.[0]
  const others = tools?.slice(1).map((tool) => tool.name) ?? []

  return (
    <>
      <button type="button" className="ai-tools" ref={row} popoverTarget={id}>
        {main ? (
          <i className="agent-badge">
            <AgentMark name={main.name} />
            <i className="agent-dot" data-brief={!!main.brief} />
          </i>
        ) : (
          <AppIcon name="plug" />
        )}
        AI tools
        {main && (
          <span className="sr-only">
            {main.name} connected
            {main.brief ? ', last brief ' + when(main.brief.at) : ''}
          </span>
        )}
      </button>
      <div
        id={id}
        ref={card}
        popover="auto"
        role="group"
        aria-label="AI tools"
        className="side-card ai-card"
        onBeforeToggle={onBeforeToggle}
      >
        <h3>AI tools</h3>
        {problem ? (
          <>
            <p role="alert">Couldn’t check your tools.</p>
            <button type="button" className="btn" onClick={retry}>
              Try again
            </button>
          </>
        ) : !tools ? (
          <p>Checking your tools…</p>
        ) : !main ? (
          <>
            <p>Connect Claude, Codex or Antigravity to use your briefs.</p>
            <button type="button" className="btn" onClick={() => leave(manage)}>
              Connect a tool
            </button>
          </>
        ) : (
          <>
            <div className="ai-tool">
              <i className="agent-badge">
                <AgentMark name={main.name} />
              </i>
              <div>
                <h4>{main.name}</h4>
                <Status agent={main} known={!!activity} />
                {others.length > 0 && <p>Also connected: {others.join(', ')}</p>}
              </div>
            </div>
            <button type="button" className="btn" onClick={() => leave(brief)}>
              Use it in a project
            </button>
          </>
        )}
        {(problem || main) && (
          <button type="button" className="ai-manage" onClick={() => leave(manage)}>
            Manage connections
            <ArrowRight aria-hidden="true" />
          </button>
        )}
      </div>
    </>
  )
}

// Only a computer opens these links in the app, so touch screens and narrow windows keep copying.
const opensApps = () => matchMedia('(hover: hover) and (min-width: 640.02px)').matches

export function OpenInAgent({ names, prompt }: { names: string[]; prompt: string }) {
  const links = opensApps() ? agentLinks(names, prompt) : []
  if (!links.length) return null
  return (
    <div className="open-in">
      {links.map(({ kind, label, href }) => (
        <a key={kind} className="btn" href={href}>
          <AgentMark name={label} />
          Open in {label}
          <ArrowUpRight aria-hidden="true" />
        </a>
      ))}
      <p className="helper">
        Starts a new chat with the request typed in. Check it, then press send. If nothing opens,
        use Copy for connected agent.
      </p>
    </div>
  )
}
