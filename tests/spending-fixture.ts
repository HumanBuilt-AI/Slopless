import type { TestContext } from 'node:test'
import { ledger } from '../src/lib/spending'

// Used only alongside a fake provider. Production has no test switch.
export function simulateBudget(t: TestContext) {
  return t.mock.method(ledger, 'request', async (profiles: string[], ticket: string | null) =>
    ticket
      ? { state: 'reserved' as const, ticket, maximum: 100000, remaining: 9000000 }
      : { state: 'available' as const, maximum: profiles.length * 100000, remaining: 9000000 },
  )
}
