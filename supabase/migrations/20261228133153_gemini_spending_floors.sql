-- Keep a provisional lower bound separate from final reconciliation. An
-- administrator can raise this while provider statements are still changing.
alter table slo_spend.budget
  add column openai_floor bigint not null default 0 check (openai_floor >= 0),
  add constraint prior_covers_openai_floor check (prior_openai >= openai_floor),
  add constraint enabled_total_within_limit check (
    not enabled or
    prior_openai::numeric + prior_claude + prior_other + held <= 10000000
  );

-- Reject underpriced certificates even if an operator enters the average
-- image price or forgets input tokens. No certificate is issued by this
-- migration. Additional fees must be included before authorizing any call.
-- Standard token rates in USD per million, rounded up to the next cent:
-- Gemini 131072 * 1.50 + 65536 * 30, Claude 1M * 3 + max_tokens * 15.
alter table slo_spend.ceilings add constraint minimum_token_reservation check (
  maximum >= case profile
    when 'v1:gemini-image:gemini-nano-banana-3' then 2170000
    when 'v1:claude-plan:anthropic/claude-sonnet-4.6' then 3070000
    when 'v1:claude-review:anthropic/claude-sonnet-4.6' then 3030000
    else 1
  end
);
