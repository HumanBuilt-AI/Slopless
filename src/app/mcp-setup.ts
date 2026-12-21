export function mcpEndpoint(origin: string) {
  return origin === 'https://slopless-lake.vercel.app'
    ? 'https://slopless.humanbuiltai.work/mcp'
    : origin + '/mcp'
}

export function antigravityCommand(endpoint: string) {
  return 'agy mcp add --type http slopless_cloud ' + endpoint
}
