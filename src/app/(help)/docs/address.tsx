'use client'
import { CopyButton } from '../../shared'
import { mcpEndpoint } from '../../mcp-setup'

export default function Address() {
  const url = mcpEndpoint('', true)
  return (
    <div className="endpoint">
      <code>{url}</code>
      <CopyButton value={url} label="Copy URL" />
    </div>
  )
}
