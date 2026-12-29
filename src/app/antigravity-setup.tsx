import { antigravityCommand, antigravityKeyCommand } from './mcp-setup'
import { CopyButton } from './shared'

function Command({ shown, value, label }: { shown?: string; value: string; label: string }) {
  return (
    <div className="agent-command">
      <code>{shown ?? value}</code>
      <CopyButton value={value} label={label} />
    </div>
  )
}

// Steps for the Antigravity app, which doesn't include the agy command.
// https://www.antigravity.google/docs/mcp/
export function AntigravitySteps({ endpoint, secret }: { endpoint: string; secret?: string }) {
  return (
    <ol>
      <li>
        In the Antigravity app, open <strong>Plugins → Installed</strong> and scroll to{' '}
        <strong>MCP Servers</strong>.{' '}
        {secret && (
          <>
            If Slopless is already there, open its <strong>⋮</strong> menu and choose{' '}
            <strong>Delete</strong>.{' '}
          </>
        )}
        Choose <strong>+</strong>, then <strong>+ Custom</strong>. Leave the search box empty,
        because Slopless isn’t in the store.
      </li>
      <li>
        Paste this as the <strong>Server URL</strong> and choose <strong>Continue</strong>.
        <Command value={endpoint} label="Copy URL" />
      </li>
      <li>
        Set the name to <strong>slopless_cloud</strong>.{' '}
        {secret ? (
          <>
            Choose <strong>+ Add extra header</strong>. Type <strong>Authorization</strong> as the
            header name and paste this as its value.
            <Command
              shown="Bearer slop_••••••••"
              value={'Bearer ' + secret}
              label="Copy header value"
            />
          </>
        ) : (
          <>
            Choose <strong>Add</strong>, then <strong>Authenticate</strong>, and allow access in
            your browser.
          </>
        )}
      </li>
      <li>
        {secret && (
          <>
            Choose <strong>Add</strong>.{' '}
          </>
        )}
        Start a new chat.
      </li>
    </ol>
  )
}

export function AntigravityTerminal({ endpoint }: { endpoint: string }) {
  return (
    <details>
      <summary>Using the Antigravity CLI?</summary>
      <p>
        Run this in Terminal. Then type /mcp in the CLI, choose slopless_cloud and select
        Authenticate. If Terminal says <strong>command not found: agy</strong>, you only have the
        app, so use the steps above.
      </p>
      <Command value={antigravityCommand(endpoint)} label="Copy command" />
    </details>
  )
}

export function AntigravityKey({ endpoint, secret }: { endpoint: string; secret: string }) {
  return (
    <>
      <ol>
        <li>
          On a Mac, run this in Terminal. It adds <strong>slopless_cloud</strong> to Antigravity’s
          settings, replaces any earlier Slopless entry and keeps your other servers.
          <Command
            shown="Adds slopless_cloud with slop_••••••••"
            value={antigravityKeyCommand(endpoint, secret)}
            label="Copy command with key"
          />
        </li>
        <li>Quit Antigravity completely, open it again and start a new chat.</li>
      </ol>
      <details>
        <summary>Add it in the app instead</summary>
        <AntigravitySteps endpoint={endpoint} secret={secret} />
      </details>
    </>
  )
}
