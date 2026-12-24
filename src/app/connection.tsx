import { SourceStack } from './SourceStack'
import { KeyReveal } from './KeyReveal'
import { AgentMark } from './agent-mark'
import { ClaudeDesktop } from './claude-desktop'
import { antigravityCommand, mcpEndpoint } from './mcp-setup'
import { useEffect, useState } from 'react'
import type { OAuthAuthorizationDetails, OAuthGrant } from '@supabase/supabase-js'
import { api, cloud, message } from './client'
import { ActionButton, Brand, CopyButton, useAction } from './shared'

export function Consent({ id }: { id: string }) {
  const [info, set] = useState<OAuthAuthorizationDetails>(),
    [loadError, err] = useState('')
  const { run, pending, error } = useAction()
  useEffect(() => {
    cloud!.auth.oauth
      .getAuthorizationDetails(id)
      .then(({ data, error }) => {
        if (error) throw error
        if ('redirect_url' in data) window.location.assign(data.redirect_url)
        else set(data)
      })
      .catch((e) => err(message(e)))
  }, [id])
  function decide(allow: boolean) {
    run(async () => {
      const oauth = cloud!.auth.oauth
      const { error } = await (allow ? oauth.approveAuthorization(id) : oauth.denyAuthorization(id))
      if (error) throw error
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

function AgentSetup({
  endpoint,
  defaultName,
  prompt,
}: {
  endpoint: string
  defaultName: string
  prompt: string
}) {
  const [grants, list] = useState<OAuthGrant[]>()
  const [problem, setProblem] = useState('')
  const [agent, select] = useState(0)
  const [open, setOpen] = useState<boolean>()
  const { pending, error, run } = useAction()
  const agents = [
    {
      name: 'Codex',
      command:
        'codex mcp add slopless_cloud --url ' + endpoint + '\ncodex mcp login slopless_cloud',
      auth: 'Sign in to Slopless in your browser and allow access. Start a new Codex chat.',
    },
    {
      name: 'Claude Code',
      command: 'claude mcp add --transport http --scope user slopless_cloud ' + endpoint,
      auth: 'Open Claude Code and type /mcp. Choose slopless_cloud, select Authenticate and allow access in your browser.',
    },
    {
      name: 'Antigravity',
      command: antigravityCommand(endpoint),
      auth: 'Open Antigravity CLI and type /mcp. Choose slopless_cloud, select Authenticate and allow access in your browser.',
    },
  ]
  const current = agents[agent]
  useEffect(() => {
    let version = 0
    async function refresh() {
      const request = ++version
      try {
        const { data, error } = await cloud!.auth.oauth.listGrants()
        if (error) throw error
        if (request === version) {
          list(data)
          setProblem('')
          // The first check opens the steps for someone with no agent connected yet.
          setOpen((previous) => previous ?? !data.length)
        }
      } catch (e) {
        if (request === version) {
          setProblem(message(e))
          setOpen((previous) => previous ?? true)
        }
      }
    }
    if (!pending) {
      void refresh()
      window.addEventListener('focus', refresh)
    }
    return () => {
      version++
      window.removeEventListener('focus', refresh)
    }
  }, [pending])
  return (
    <div className="pad stack agents">
      <section>
        <h3>Connected agents</h3>
        {problem ? (
          <p role="alert">{problem}</p>
        ) : !grants ? (
          <p>Checking access…</p>
        ) : !grants.length ? (
          <p>No agents connected yet. Choose one below to get started.</p>
        ) : (
          <div className="agent-list">
            {grants.map(({ client }) => (
              <div key={client.id}>
                <strong>{client.name}</strong>
                <span>Authorized</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked="true"
                  aria-label={'Disconnect ' + client.name}
                  disabled={pending}
                  onClick={() => {
                    if (
                      !window.confirm(
                        'Disconnect ' +
                          client.name +
                          '? You’ll need to sign in again to reconnect.',
                      )
                    )
                      return
                    run(async () => {
                      const { error } = await cloud!.auth.oauth.revokeGrant({ clientId: client.id })
                      if (error) throw error
                      list((previous) => previous?.filter((g) => g.client.id !== client.id))
                    })
                  }}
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
          sources={agents.map(({ name, command, auth }) => ({
            name,
            icon: <AgentMark name={name} />,
            content: (
              <ol>
                <li>
                  Run in Terminal with the {name} CLI installed.
                  <div className="agent-command">
                    <code>{command}</code>
                    <CopyButton value={command} label="Copy command" />
                  </div>
                </li>
                <li>{auth}</li>
              </ol>
            ),
          }))}
        />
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
