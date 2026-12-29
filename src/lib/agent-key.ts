// A recognizable prefix tells a connection key from a browser sign-in, and lets secret scanners
// spot one that leaks.
export const agentKey = /^slop_[\w-]{43}$/

// Made in the browser. Only the digest is sent, so nobody else ever holds the key.
export async function newAgentKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const key =
    'slop_' +
    btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  const digest = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
  return { key, digest }
}
