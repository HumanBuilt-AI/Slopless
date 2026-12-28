# Shared $10 AI spending limit

One production ledger covers Slopless requests across all accounts, servers, workers and sessions. It never renews. The guard covers Claude planning and critique through Vercel or Anthropic, OpenAI artwork, image analysis and helper answers, plus Gemini artwork. Other applications, independent clients, infrastructure and earlier deployments are outside this ledger.

The migration starts locked. Creative Loop previews show `spending.state`. Only `available` permits starting a run. A preview estimates no missing prices and reserves nothing. A change to the spending decision invalidates an autonomous preview. The helper uses its written guide while blocked. Local image measurements remain available. Offline installations without the shared database cannot authorize paid requests.

## Reconcile before enabling

1. Keep spending disabled. Drain outstanding work, retire earlier workers and restrict any other access to the provider credentials. Verify final usage and pending charges for all previous Slopless work through cutover, including failed, unsaved and standalone attempts. Count gateway charges once. Never infer zero from missing logs, user-entered history, elapsed time or a missing invoice.
2. A database administrator records the verified cumulative amounts in `slo_spend.budget` as integer millionths of a US dollar, rounding each sum up. Use `prior_openai`, `prior_claude` (including Gateway), and `prior_other` (including Gemini). Set `reconciled_at` and `evidence` to the cutoff and nonsecret billing record identifiers. Zero requires verification. The migration's `known_image_attempts` is a minimum count from saved history only. Never reset `held` or count held charges again.
3. Leave `slo_spend.ceilings` empty for any operation without a documented enforceable upper bound. Each row needs the full profile, a positive integer maximum in millionths of a dollar, a finite `valid_until` and supporting evidence. Cover the entire allowed input and output, image sizes, processing, routing, fees and every possible charge on a failed request. An average, per-token price alone or dashboard alert is insufficient. Bump the profile version for changes to request shape, limits, pricing or routing. Recheck terms before expiry. Do not enable when the scope cannot be isolated.
4. Only after reconciliation, verification and authorization may a database administrator set `enabled` to true. Keep provider controls in place. Each paid run still needs the normal approval. Disable immediately if a previously verified assumption changes. Do not roll back to a build without the guard while provider credentials are available.

## Verify without spending

Run this read-only query in the production SQL editor. A missing amount, missing price, paused ledger, database error or insufficient balance blocks spending. Application users cannot adjust the balance.

```sql
select enabled, known_image_attempts, prior_openai, prior_claude, prior_other, held,
       reconciled_at, (select count(*) from slo_spend.reservations) as reservations
from slo_spend.budget;

select public.slo_ai_spending(array[
 'v1:claude-plan:anthropic/claude-sonnet-4.6',
 'v1:openai-image:gpt-image-2',
 'v1:claude-review:anthropic/claude-sonnet-4.6'
], null);
```

The database locks the single budget row before each debit. The server must receive the matching unique ticket before contacting a provider. An ambiguous response, cancellation, timeout or provider failure retains the entire reservation. Deleting history never releases funds. If work competes for the last available amount, a later step may be blocked even after a successful preview. No provider retry runs on an earlier ticket.
