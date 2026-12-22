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
  const [key, token] = useState(''),
    [grants, list] = useState<OAuthGrant[]>([]),
    [problem, setProblem] = useState('')
  const { pending, error, run } = useAction()
  const endpoint = mcpEndpoint(window.location.origin, Boolean(cloud))
  const serverName = cloud ? 'slopless_cloud' : 'slopless_http'
  const command =
    'codex mcp add ' +
    serverName +
    ' --url ' +
    endpoint +
    (cloud ? '\ncodex mcp login ' + serverName : ' --bearer-token-env-var SLOPLESS_TOKEN')
  const prompt =
    'Use Slopless to call get_design_brief for a design festival homepage. Tell me which direction and references you received, and what you would borrow from each. Leave the files unchanged.'
  useEffect(() => {
    if (cloud)
      cloud.auth.oauth
        .listGrants()
        .then(({ data, error }) => (error ? setProblem(error.message) : list(data)))
  }, [])

  const webSetup = (
    <div className="stack">
      <label>
        Streamable HTTP endpoint<code>{endpoint}</code>
      </label>
      {!cloud && (
        <>
          {key ? (
            <>
              <p className="helper">
                Save this token now. Set SLOPLESS_TOKEN in the environment where you start Codex.
                Closing this window hides the token.
              </p>
              <code>{key}</code>
              <CopyButton value={key} label="Copy token" />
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
        </>
      )}
      <label>
        Codex CLI<code>{command}</code>
      </label>
      <CopyButton value={command} label="Copy setup command" />
      {cloud && (
        <>
          <label>
            Google Antigravity CLI<code>{antigravityCommand(endpoint)}</code>
          </label>
          <CopyButton value={antigravityCommand(endpoint)} label="Copy Antigravity command" />
          <p>
            Run this in Terminal with the Antigravity CLI installed. Open Antigravity and sign in to
            Slopless when prompted. Run <code>agy mcp list</code> to check the connection.
          </p>
        </>
      )}
    </div>
  )
  return (
    <div className="stack pad connection">
      {cloud && <ClaudeDesktop endpoint={endpoint} />}
      {cloud ? (
        <details>
          <summary>Codex, Google Antigravity and other MCP clients</summary>
          {webSetup}
        </details>
      ) : (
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
      )}
      <section>
        <h3>
          {!cloud && <small>02</small>}
          {cloud ? 'Test your connection' : 'Test in Codex'}
        </h3>
        <p>
          Open a new chat{!cloud && ' in this project'} and paste the prompt below. Look for{' '}
          <strong>{defaultName}</strong>, your default direction, in the response.
        </p>
        <blockquote>{prompt}</blockquote>
        <CopyButton value={prompt} label="Copy test prompt" />
      </section>
      {grants.map((g) => (
        <div className="line" key={g.client.id}>
          {g.client.name}
          <button
            className="btn"
            onClick={() =>
              run(async () => {
                const { error } = await cloud!.auth.oauth.revokeGrant({ clientId: g.client.id })
                if (error) throw error
                list(grants.filter((a) => a.client.id !== g.client.id))
              })
            }
          >
            Disconnect
          </button>
        </div>
      ))}
      {(problem || error) && <p role="alert">{problem || error}</p>}
      <p className="helper">
        Connected clients can read directions, notes and screenshots across your library. You
        confirm each upload in Slopless.
      </p>
      {!cloud && (
        <details>
          <summary>Connect another client over HTTP{active ? ' · Token active' : ''}</summary>
          {webSetup}
        </details>
      )}
    </div>
  )
}
