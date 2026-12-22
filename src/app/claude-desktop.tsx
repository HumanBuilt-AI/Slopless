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
        1. In Claude Desktop, open <strong>Plugins → Your plugins → Add custom connector</strong>.
        Or open{' '}
        <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer">
          <u>Claude Connectors ↗</u>
        </a>{' '}
        and choose <strong>Add → Custom → Web</strong>.
      </p>
      <p>
        2. Paste this server URL and select Continue. Check that the name is{' '}
        <strong>Slopless</strong> and OAuth is detected.
      </p>
      <code>{endpoint}</code>
      <CopyButton value={endpoint} label="Copy Slopless URL" />
      <p>
        3. Choose Add, then Connect. Sign in to Slopless and review access before approving. Claude
        can read notes and images across all projects.
      </p>
      <p>
        4. In a new Desktop chat, check that Slopless is enabled under{' '}
        <strong>+ → Connectors</strong>.
      </p>
      <a href="/docs" target="_blank" rel="noopener noreferrer">
        <u>Setup guide and example prompts ↗</u>
      </a>
    </section>
  )
}
