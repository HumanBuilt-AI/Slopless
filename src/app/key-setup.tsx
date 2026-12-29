import { newAgentKey } from '@/lib/agent-key'
import { cloud } from './client'
import { KeyReveal } from './KeyReveal'
import { CopyButton } from './shared'

// A fixed key for apps that lose their browser sign-in when it renews.
export function KeySetup({
  agent,
  command,
  made,
  onMade,
  pending,
  run,
}: {
  agent: string
  command: (key: string) => string
  made?: string
  onMade: (key: string) => void
  pending: boolean
  run: (task: () => Promise<void>) => Promise<void>
}) {
  return (
    <details className="key-setup">
      <summary>Does {agent} keep disconnecting? Use a key</summary>
      <p>
        {agent} has to renew a browser sign-in about every hour, and sometimes loses it. A
        connection key never needs renewing.
      </p>
      {made ? (
        <>
          <ol>
            <li>
              Run in Terminal. It replaces <strong>slopless_cloud</strong> in {agent}.
              <div className="agent-command">
                <code>{command('slop_••••••••')}</code>
                <CopyButton value={command(made)} label="Copy command with key" />
              </div>
            </li>
            <li>Quit {agent} completely, open it again and start a new chat.</li>
          </ol>
          <p>
            Copy the command now. Slopless can’t show this key again after you close this window.
          </p>
          <KeyReveal label="key" value={made} />
        </>
      ) : (
        <>
          <p>
            It reads your whole library and can prepare upload links. It can’t start paid artwork or
            save to Work. Anyone who has the key can use it until you revoke it here, so keep it
            private.
          </p>
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={() =>
              run(async () => {
                const { key, digest } = await newAgentKey()
                const { error } = await cloud!
                  .from('slo_agent_keys')
                  .insert({ name: agent, digest })
                if (error) throw error
                onMade(key)
              })
            }
          >
            Create a key for {agent}
          </button>
        </>
      )}
    </details>
  )
}
