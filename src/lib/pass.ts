import { createHmac, timingSafeEqual } from 'node:crypto'
import { Problem } from './model'

// A signed upload pass. The purpose is part of the signature, so a pass made for one
// upload is refused by every other.
const signature = (purpose: string, body: string, secret: string) =>
  createHmac('sha256', secret)
    .update(purpose + '.' + body)
    .digest()
export function sealPass(purpose: string, pass: object, secret: string) {
  const body = Buffer.from(JSON.stringify(pass)).toString('base64url')
  return body + '.' + signature(purpose, body, secret).toString('base64url')
}
export function openPass(purpose: string, token: string, secret: string): unknown {
  const [body, seal = ''] = token.split('.')
  const given = Buffer.from(seal, 'base64url')
  const expected = signature(purpose, body, secret)
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    throw new Problem(403, 'This upload pass is not valid.')
  return JSON.parse(Buffer.from(body, 'base64url').toString())
}
export const uploadMinutes = 15
export function checkExpiry(expires: number) {
  if (expires <= Date.now())
    throw new Problem(410, 'This upload pass has expired. Ask for a new one.')
}
