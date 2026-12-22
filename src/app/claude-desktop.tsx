import { CopyButton } from './shared'

export function ClaudeDesktop({ endpoint }: { endpoint: string }) {
  return (
    <section className="stack">
      <h3>Claude Desktop</h3>
      <p>
        <strong>Slopless by HumanBuilt AI</strong> gives Claude your saved design references, notes
        and style preferences so it can build a brief for your project.
      </p>
      <p>
        1. Open{' '}
        <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer">
          <u>Claude Connectors ↗</u>
        </a>{' '}
        with the account you use in Desktop. Choose <strong>Add → Custom → Web</strong>. The Browser
        plugin is separate.
      </p>
      <p>
        2. Name the connector <strong>Slopless</strong> and paste this server URL.
      </p>
      <code>{endpoint}</code>
      <CopyButton value={endpoint} label="Copy Slopless URL" />
      <p>
        3. Select Continue, then Connect if prompted. Sign in to Slopless and review access before
        approving. Claude can read notes and images across all projects.
      </p>
      <p>
        4. In a new Desktop chat, check that Slopless is enabled under{' '}
        <strong>+ → Connectors</strong>.
      </p>
    </section>
  )
}
