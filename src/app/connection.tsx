import { SourceStack } from './SourceStack'
import { KeyReveal } from './KeyReveal'
import { AgentMark } from './agent-mark'
import { earlierGrants, groupGrants, type AgentKey } from './agent-grants'
import { ClaudeDesktop } from './claude-desktop'
import { KeySetup } from './key-setup'
import { AntigravitySteps, AntigravityTerminal } from './antigravity-setup'
import { codexKeyCommand, mcpEndpoint } from './mcp-setup'
import { useEffect, useState } from 'react'
import type { OAuthAuthorizationDetails, OAuthGrant } from '@supabase/supabase-js'
import { api, cloud, message } from './client'
import { ActionButton, Brand, CopyButton, useAction } from './shared'
import { useAgents } from './use-agents'
import { when } from './when'

export function Consent({ id }: { id: string }) {
  const [info, set] = useState<OAuthAuthorizationDetails>(),
    [loadError, err] = useState(''),
    [earlier, setEarlier] = useState<OAuthGrant[]>([]),
    [replace, setReplace] = useState(false)
  const { run, pending, error } = useAction()
  useEffect(() => {
    cloud!.auth.oauth
      .getAuthorizationDetails(id)
      .then(async ({ data, error }) => {
        if (error) throw error
        if ('redirect_url' in data) window.location.assign(data.redirect_url)
        else {
          // Without this list the request can still be approved, only not replaced.
          const { data: grants } = await cloud!.auth.oauth
            .listGrants()
            .catch(() => ({ data: null }))
          setEarlier(earlierGrants(grants || [], data.client))
          set(data)
        }
      })
      .catch((e) => err(message(e)))
  }, [id])
  function decide(allow: boolean) {
    run(async () => {
      const oauth = cloud!.auth.oauth
      if (!allow || !replace) {
        const { error } = await (allow
          ? oauth.approveAuthorization(id)
          : oauth.denyAuthorization(id))
        if (error) throw error
        return
      }
      // Leaving the page would cancel the clean-up, so redirect after it. A sign-in that could not
      // be removed stays listed in this panel and must not block the new one.
      const { data, error } = await oauth.approveAuthorization(id, { skipBrowserRedirect: true })
      if (error) throw error
      await Promise.allSettled(earlier.map((g) => oauth.revokeGrant({ clientId: g.client.id })))
      window.location.assign(data.redirect_url)
    })
  }
  return (
    <div className="center">
      <section className="panel stack">
        <Brand />
        {info ? (
          <>
            <h2>Connect {info.client.name}?</h2>
            <p>
              This app can read Directions, saved Gut Check reactions, screenshots and notes across
              your projects and prepare upload links. You confirm each upload in Slopless.
            </p>
            <p>
              Signed in as {info.user.email}. Requested permissions include {info.scope}.
            </p>
            <code>{info.redirect_uri}</code>
            {earlier.length > 0 && (
              <label className="opt">
                <input
                  type="checkbox"
                  checked={replace}
                  disabled={pending}
                  onChange={(e) => setReplace(e.target.checked)}
                />
                <span>
                  Replace my {earlier.length === 1 ? 'earlier' : earlier.length + ' earlier'}{' '}
                  {info.client.name} {earlier.length === 1 ? 'sign-in' : 'sign-ins'}
                  <small>
                    Leave this off unless you’re cleaning up. Any app, terminal or open chat still
                    using an earlier sign-in will lose access.
                  </small>
                </span>
              </label>
            )}
            <footer>
              <button className="btn" disabled={pending} onClick={() => decide(false)}>
                Deny
              </button>
              <ActionButton disabled={pending} onClick={() => decide(true)}>
                Allow access
              </ActionButton>
            </footer>
          </>
        ) : (
          !loadError && <p>Checking request…</p>
        )}
        {(loadError || error) && <p role="alert">{loadError || error}</p>}
      </section>
    </div>
  )
}

export function Connection({
  active,
  setActive,
  defaultName,
}: {
  active: boolean
  setActive: (b: boolean) => void
  defaultName: string
}) {
  const [key, token] = useState('')
  const { pending, error, run } = useAction()
  const endpoint = mcpEndpoint(window.location.origin, Boolean(cloud))
  const command =
    'codex mcp add slopless_http --url ' + endpoint + ' --bearer-token-env-var SLOPLESS_TOKEN'
  const prompt =
    'Use Slopless to call get_design_brief for a design festival homepage. Tell me which direction and references you received, and what you would borrow from each. Leave the files unchanged.'
  if (cloud) return <AgentSetup endpoint={endpoint} defaultName={defaultName} prompt={prompt} />

  const webSetup = (
    <div className="stack">
      <label>
        Streamable HTTP endpoint<code>{endpoint}</code>
      </label>

      {key ? (
        <>
          <p className="helper">
            Save this token now. Set SLOPLESS_TOKEN in the environment where you start Codex.
            Closing this window hides the token.
          </p>
          <KeyReveal label="token" value={key} disabled={pending} />
        </>
      ) : (
        <p>
          {active
            ? 'A local HTTP token is active. Revoking it leaves your project connection in place.'
            : 'Keep the web app running. Other local clients can connect with a token.'}
        </p>
      )}
      <button
        className="btn"
        disabled={pending}
        onClick={() =>
          run(async () => {
            const response = await api({ action: 'key', mode: active ? 'revoke' : 'create' })
            token(response.key || '')
            setActive(Boolean(response.key))
          })
        }
      >
        {active ? 'Revoke local token' : 'Create local token'}
      </button>
      <label>
        Codex CLI<code>{command}</code>
      </label>
      <CopyButton value={command} label="Copy setup command" />
      {error && <p role="alert">{error}</p>}
    </div>
  )
  return (
    <div className="stack pad connection">
      <section>
        <h3>
          <small>01</small>Connect once
        </h3>
        <p>
          Run this in the Slopless folder. Codex starts the server for this project whenever you
          open a new chat.
        </p>
        <div className="line">
          <code>npm run mcp:connect</code>
          <CopyButton value="npm run mcp:connect" label="Copy command" />
        </div>
      </section>
      <section>
        <h3>
          <small>02</small>Test in Codex
        </h3>
        <p>
          Open a new chat in this project and paste the prompt below. Look for{' '}
          <strong>{defaultName}</strong>, your default direction, in the response.
        </p>
        <blockquote>{prompt}</blockquote>
        <CopyButton value={prompt} label="Copy test prompt" />
      </section>
      <p className="helper">
        Connected clients can read directions, notes and screenshots across your library. You
        confirm each upload in Slopless.
      </p>
      <details>
        <summary>Connect another client over HTTP{active ? ' · Token active' : ''}</summary>
        {webSetup}
      </details>
    </div>
  )
}

const signedIn = ({ granted_at }: OAuthGrant) => when(granted_at)

function AgentSetup({
  endpoint,
  defaultName,
  prompt,
}: {
  endpoint: string
  defaultName: string
  prompt: string
}) {
  const { pending, error, run } = useAction()
  const { grants, setGrants: list, keys, activity, problem } = useAgents(!pending)
  const used = activity?.used ?? {}
  const [agent, select] = useState(0)
  const [open, setOpen] = useState<boolean>()
  const [made, setMade] = useState<Record<string, string>>({})
  const connected = Boolean(grants?.length || keys?.length)
  // The first check opens the steps for someone with no agent connected yet.
  if (open === undefined && (problem || connected || (grants && keys !== undefined)))
    setOpen(!connected)
  const agents = [
    {
      name: 'Codex',
      command:
        'codex mcp add slopless_cloud --url ' + endpoint + '\ncodex mcp login slopless_cloud',
      auth: 'Sign in to Slopless in your browser and allow access. Start a new Codex chat.',
      keyed: (key: string) => (
        <ol>
          <li>
            Run in Terminal. It replaces <strong>slopless_cloud</strong> in Codex.
            <div className="agent-command">
              <code>{codexKeyCommand(endpoint, 'slop_••••••••')}</code>
              <CopyButton value={codexKeyCommand(endpoint, key)} label="Copy command with key" />
            </div>
          </li>
          <li>Quit Codex completely, open it again and start a new chat.</li>
        </ol>
      ),
    },
    {
      name: 'Claude Code',
      command: 'claude mcp add --transport http --scope user slopless_cloud ' + endpoint,
      auth: 'Open Claude Code and type /mcp. Choose slopless_cloud, select Authenticate and allow access in your browser.',
    },
    {
      name: 'Antigravity',
      steps: <AntigravitySteps endpoint={endpoint} />,
      keyed: (key: string) => (
        <>
          <AntigravitySteps endpoint={endpoint} secret={key} />
          <AntigravityTerminal endpoint={endpoint} secret={key} />
        </>
      ),
    },
  ]
  const current = agents[agent]
  function disconnect(targets: OAuthGrant[], question: string) {
    if (!window.confirm(question + ' You’ll need to sign in again to reconnect.')) return
    run(async () => {
      for (const { client } of targets) {
        const { error } = await cloud!.auth.oauth.revokeGrant({ clientId: client.id })
        if (error) throw error
        list((previous) => previous?.filter((g) => g.client.id !== client.id))
      }
    })
  }
  function revoke({ id, name }: AgentKey) {
    if (!window.confirm('Revoke this ' + name + ' key? Any app using it loses access right away.'))
      return
    run(async () => {
      const { error } = await cloud!.from('slo_agent_keys').delete().eq('id', id)
      if (error) throw error
    })
  }
  return (
    <div className="pad stack agents">
      <section>
        <h3>Connected agents</h3>
        {problem ? (
          <p role="alert">{problem}</p>
        ) : !grants ? (
          <p>Checking access…</p>
        ) : !connected ? (
          <p>No agents connected yet. Choose one below to get started.</p>
        ) : null}
        {connected && (
          <div className="agent-list">
            {groupGrants(problem ? [] : (grants ?? []), used).map(({ name, grants: signIns }) => (
              <div key={name}>
                <div className="agent-row">
                  <strong>{name}</strong>
                  <span className={used[signIns[0].client.id] ? 'used' : undefined}>
                    {used[signIns[0].client.id]
                      ? 'Last used ' + when(used[signIns[0].client.id])
                      : 'No use recorded yet'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked="true"
                    aria-label={'Disconnect ' + name}
                    disabled={pending}
                    onClick={() =>
                      disconnect(
                        signIns,
                        signIns.length === 1
                          ? 'Disconnect ' + name + '?'
                          : 'Disconnect all ' + signIns.length + ' ' + name + ' sign-ins?',
                      )
                    }
                  />
                </div>
                {signIns.length > 1 && (
                  <details>
                    <summary>{signIns.length} sign-ins</summary>
                    <p>
                      {name} adds a sign-in each time it reconnects. One used recently may belong to
                      another app or computer.
                    </p>
                    <ul>
                      {signIns.map((grant, index) => (
                        <li key={grant.client.id}>
                          <span>
                            {used[grant.client.id]
                              ? 'Last used ' + when(used[grant.client.id])
                              : 'No use recorded yet'}
                            {index === 0 && ' (most recent)'}
                            <small>Signed in {signedIn(grant)}</small>
                          </span>
                          <button
                            type="button"
                            disabled={pending}
                            aria-label={'Disconnect ' + name + ' from ' + signedIn(grant)}
                            onClick={() =>
                              disconnect(
                                [grant],
                                'Disconnect the ' + name + ' sign-in from ' + signedIn(grant) + '?',
                              )
                            }
                          >
                            Disconnect
                          </button>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      className="btn"
                      disabled={pending}
                      onClick={() =>
                        disconnect(
                          signIns.slice(1),
                          'Keep only the most recent ' + name + ' sign-in and disconnect the rest?',
                        )
                      }
                    >
                      Keep only the most recent
                    </button>
                  </details>
                )}
              </div>
            ))}
            {keys?.map((key) => (
              <div key={key.id} className="agent-row">
                <strong>
                  {key.name} key
                  <small>Created {when(key.created)}</small>
                </strong>
                <span className={key.last_used ? 'used' : undefined}>
                  {key.last_used ? 'Last used ' + when(key.last_used) : 'Not used yet'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked="true"
                  aria-label={'Revoke ' + key.name + ' key created ' + when(key.created)}
                  disabled={pending}
                  onClick={() => revoke(key)}
                />
              </div>
            ))}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      <section>
        <h3>Set up an agent</h3>
        <SourceStack
          label="agents"
          active={agent}
          onSelect={select}
          open={Boolean(open)}
          onOpenChange={setOpen}
          sources={agents.map(({ name, command, auth, steps }) => ({
            name,
            icon: <AgentMark name={name} />,
            content: steps ?? (
              <ol>
                <li>
                  Run in Terminal with the {name} CLI installed.
                  <div className="agent-command">
                    <code>{command}</code>
                    <CopyButton value={command!} label="Copy command" />
                  </div>
                </li>
                <li>{auth}</li>
              </ol>
            ),
          }))}
        />
        {open && current.name === 'Antigravity' && <AntigravityTerminal endpoint={endpoint} />}
        {open && keys && current.keyed && (
          <KeySetup
            key={current.name}
            agent={current.name}
            steps={current.keyed}
            made={made[current.name]}
            onMade={(key) => setMade({ ...made, [current.name]: key })}
            pending={pending}
            run={run}
          />
        )}
        {open && current.name === 'Claude Code' && (
          <details>
            <summary>Using Claude Desktop?</summary>
            <ClaudeDesktop endpoint={endpoint} />
          </details>
        )}
      </section>
      <div>
        <details>
          <summary>Test in {current.name}</summary>
          <p>
            Paste this in a new chat. Look for your default direction,{' '}
            <strong>{defaultName}</strong>, in the response.
          </p>
          <blockquote>{prompt}</blockquote>
          <CopyButton value={prompt} label="Copy test prompt" />
        </details>
        <details>
          <summary>Manual setup</summary>
          <p>Use this Streamable HTTP endpoint in your MCP client and sign in to Slopless.</p>
          <code>{endpoint}</code>
          <CopyButton value={endpoint} label="Copy URL" />
        </details>
      </div>
      <p className="helper">
        Authorized agents can read directions, Gut Check reactions, notes and screenshots across
        projects. You approve each upload in Slopless.
      </p>
    </div>
  )
}
