export function mcpEndpoint(origin: string, hosted: boolean) {
  return hosted ? 'https://slopless.humanbuiltai.work/mcp' : origin + '/mcp'
}

export function antigravityCommand(endpoint: string, key?: string) {
  const header = key ? '-H "Authorization: Bearer ' + key + '" ' : ''
  return 'agy mcp add --type http ' + header + 'slopless_cloud ' + endpoint
}

// Codex has no option for a fixed key, so this adds the entry to its config file. Removing the old
// entry first keeps the file valid when the command runs twice.
export function codexKeyCommand(endpoint: string, key: string) {
  return (
    'codex mcp remove slopless_cloud && printf \'\\n[mcp_servers.slopless_cloud]\\nurl = "' +
    endpoint +
    '"\\nhttp_headers = { Authorization = "Bearer ' +
    key +
    '" }\\n\' >> ~/.codex/config.toml'
  )
}
