-- Owner-scoped read of existing research records. No telemetry is copied or backfilled.
create function public.rh_run_ledger(p_workspace_id uuid, p_run_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('run_id', r.id, 'steps', coalesce((
    select jsonb_agg(jsonb_build_object(
      'key', j.key, 'kind', j.kind, 'cycle', j.cycle, 'status', j.status, 'attempts', j.attempt,
      'charges', coalesce((
        select jsonb_agg(jsonb_build_object(
          'kind', u.kind, 'label', u.label, 'model', u.model, 'attempt', u.attempt,
          'state', u.state, 'reserved_micros', u.reserved_micros, 'actual_micros', u.actual_micros,
          'input_tokens', u.input_tokens, 'output_tokens', u.output_tokens
        ) order by u.id)
        from research.usage u where u.run_id = r.id and u.workspace_id = r.workspace_id and u.job_id = j.id
      ), '[]'::jsonb),
      'searches', coalesce((
        select jsonb_agg(jsonb_build_object('provider', s.provider, 'query', s.query, 'ok', s.ok, 'count', s.count) order by s.id)
        from research.retrievals s where s.run_id = r.id and s.job_id = j.id
      ), '[]'::jsonb),
      'sources_added', coalesce((
        select jsonb_agg(s.sid order by s.seq) from research.sources s where s.run_id = r.id and s.first_job = j.id
      ), '[]'::jsonb),
      'candidate_ids', coalesce((
        select jsonb_agg(c.id order by c.id) from research.candidates c where c.run_id = r.id
          and ((j.kind = 'synthesize' and (j.result->'candidates') ? c.id)
            or (j.kind = 'review' and j.result->>'candidate' = c.id))
      ), '[]'::jsonb),
      'changes', jsonb_strip_nulls(jsonb_build_object(
        'criteria_fixed', case when j.kind = 'plan' then (
          select jsonb_array_length(k.contract->'criteria') from research.review_contracts k
          where k.run_id = r.id and jsonb_typeof(k.contract->'criteria') = 'array'
        ) end,
        'review_status', case when j.kind = 'review' then j.result->>'status' end,
        'checks', case when j.kind = 'review' then (
          select jsonb_agg(jsonb_build_object('criterion_id', item->>'criterion_id', 'result', item->>'result') order by ord)
          from research.candidates c cross join lateral jsonb_array_elements(
            case when jsonb_typeof(c.data->'review') = 'array' then c.data->'review' else '[]'::jsonb end
          ) with ordinality as checks(item, ord)
          where c.run_id = r.id and c.id = j.result->>'candidate'
        ) end,
        'strategy_version', case when j.kind = 'adapt' then j.result->'version' end,
        'strategy_reason', case when j.kind = 'adapt' then (
          select s.reason from research.strategies s where s.run_id = r.id and s.version::text = j.result->>'version'
        ) end,
        'decision', case when j.kind = 'decide' then j.result->>'decision' end,
        'published_revision', case when j.kind = 'assemble' then j.result->'published_revision' end,
        'skipped', j.result->>'skipped'
      ))
    ) order by j.started_at nulls last, j.created_at, j.key)
    from research.jobs j where j.run_id = r.id and j.attempt > 0
  ), '[]'::jsonb))
  from research.runs r where r.id = p_run_id and r.workspace_id = p_workspace_id
$$;

revoke all on function public.rh_run_ledger(uuid, uuid) from public, anon, authenticated;
grant execute on function public.rh_run_ledger(uuid, uuid) to service_role;
