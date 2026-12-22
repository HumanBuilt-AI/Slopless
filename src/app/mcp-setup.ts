export function mcpEndpoint(origin: string, hosted: boolean) {
  return hosted ? 'https://slopless.humanbuiltai.work/mcp' : origin + '/mcp'
}

export function antigravityCommand(endpoint: string) {
  return 'agy mcp add --type http slopless_cloud ' + endpoint
}
