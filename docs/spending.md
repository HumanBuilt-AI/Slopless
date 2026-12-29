# Shared $10 AI spending limit

One production ledger covers Slopless requests across all accounts, servers, workers and sessions. It never renews. The guard covers Gemini planning and critique through Google, Claude planning and critique through Vercel or Anthropic, image analysis, helper answers, and artwork made by background Creative Loops. Other applications, independent clients, infrastructure and earlier deployments are outside this ledger.

The migration starts locked. Creative Loop previews show `spending.state`. Only `available` permits starting a run. A preview estimates no missing prices and reserves nothing. A change to the spending decision invalidates an autonomous preview. The helper uses its written guide while blocked. Local image measurements remain available. Offline installations without the shared database cannot authorize paid requests.

## Images asked for directly

Artwork that an account in `SLOPLESS_IMAGE_USERS` requests through `generate_artwork` does not use this ledger. It counts against `slo_spend.image_allowance`, which allows 50 images a day across the whole installation and resets at midnight UTC. Failed requests count. Accounts outside that list, guests and signed-out visitors never get the tool.

A database administrator can change the limit. Zero turns these images off.

```sql
update slo_spend.image_allowance set daily = 100;
```

## Reconcile before enabling

1. Keep spending disabled. Drain outstanding work, retire earlier workers and restrict any other access to the provider credentials. Verify final usage and pending charges for all previous Slopless work through cutover, including failed, unsaved and standalone attempts. Count gateway charges once. Never infer zero from missing logs, user-entered history, elapsed time or a missing invoice.
2. A database administrator records the verified cumulative amounts in `slo_spend.budget` as integer millionths of a US dollar, rounding each sum up. Use `prior_openai`, `prior_claude` (including Gateway), and `prior_other` (including Gemini). Set `reconciled_at` and `evidence` to the cutoff and nonsecret billing record identifiers. Zero requires verification. The migration's `known_image_attempts` is a minimum count from saved history only. Never reset `held` or count held charges again.
3. Leave `slo_spend.ceilings` empty for any operation without a documented enforceable upper bound. Each row needs the full profile, a positive integer maximum in millionths of a dollar, a finite `valid_until` and supporting evidence. Cover the entire allowed input and output, image sizes, processing, routing, fees and every possible charge on a failed request. An average, per-token price alone or dashboard alert is insufficient. Bump the profile version for changes to request shape, limits, pricing or routing. Recheck terms before expiry. Do not enable when the scope cannot be isolated.
4. Only after reconciliation, verification and authorization may a database administrator set `enabled` to true. Keep provider controls in place. Each paid run still needs the normal approval. Disable immediately if a previously verified assumption changes. Do not roll back to a build without the guard while provider credentials are available.

Gemini direction uses `v1:gemini-plan:gemini-3.6-flash` and `v1:gemini-review:gemini-3.6-flash`. Both require their own verified ceilings before use. A Gemini image reservation cannot authorize a director request. The example below covers Claude directing Gemini artwork.

## Gemini pilot

For the one-image test use Gemini, one concept, no refinements and one Claude review. Obtain a new preview and approval for this provider. Do not reuse a prior OpenAI approval. Leave other profiles without certificates.

While charges are still posting, keep the ledger disabled and the unreconciled amounts null. Record a conservative minimum for earlier OpenAI usage in `openai_floor` with the source and date in `evidence`. Include a cent for rounding when only a two-decimal dashboard is available. Raise the floor if more usage appears. Reconcile `prior_openai` at or above that floor. It includes the floor exactly once. The database rejects enabling a balance above $10 including earlier charges and outstanding reservations.

The December 28, 2026 migration rejects certificates below these token allowances. Each allowance uses the entire model input limit and rounds up to a cent.

| Operation                                                                                      | Standard rate calculation in USD per million tokens | Minimum reservation |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------: |
| [Gemini Nano Banana 3](https://aistudio.google.com/docs/models/gemini-nano-banana-3#pricing)   | 131,072 inputs × 1.50 plus 65,536 outputs × 30      |               $2.17 |
| [Claude Sonnet 4.6](https://vercel.com/ai-gateway/models/anthropic/claude-sonnet-4.6) planning | 1,000,000 inputs × 3 plus 4,096 outputs × 15        |               $3.07 |
| Claude review                                                                                  | 1,000,000 inputs × 3 plus 1,500 outputs × 15        |               $3.03 |

These checks alone cannot authorize requests. Verify the dedicated credentials, late charges, paid access, routing, retries, cache pricing, thinking tokens, fees and taxes. Check [Google billing](https://aistudio.google.com/docs/billing) and [Gateway billing](https://vercel.com/docs/ai-gateway/pricing) before funding. Count any required new payments against the same $10 limit, including unused prepaid credit and processing fees. Avoid double counting usage covered by a prepayment. Keep auto-reloads off. Keep the ledger locked if either the cash outlay or the total service cost is uncertain.

## Verify without spending

Run this read-only query in the production SQL editor. A missing amount, missing price, paused ledger, database error or insufficient balance blocks spending. Application users cannot adjust the balance.

```sql
select enabled, known_image_attempts, openai_floor, prior_openai, prior_claude, prior_other, held,
       reconciled_at, (select count(*) from slo_spend.reservations) as reservations
from slo_spend.budget;

select public.slo_ai_spending(array[
 'v1:claude-plan:anthropic/claude-sonnet-4.6',
 'v1:gemini-image:gemini-nano-banana-3',
 'v1:claude-review:anthropic/claude-sonnet-4.6'
], null);
```

The database locks the single budget row before each debit. The server must receive the matching unique ticket before contacting a provider. An ambiguous response, cancellation, timeout or provider failure retains the entire reservation. Deleting history never releases funds. If work competes for the last available amount, a later step may be blocked even after a successful preview. No provider retry runs on an earlier ticket.
