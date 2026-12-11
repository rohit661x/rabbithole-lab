-- An explicitly opted-in, private launch becomes eligible only when a report is frozen.
-- Both referenced inputs (the normalized request and the published report revision) are
-- already immutable. Store their fingerprint and pointer, without copying the payload.
create table research.forward_predictions (
  run_id uuid primary key,
  revision integer not null,
  frozen_at timestamptz not null default clock_timestamp(),
  due_at timestamptz not null,
  snapshot_sha256 text not null check (snapshot_sha256 ~ '^[0-9a-f]{64}$'),
  foreign key (run_id, revision) references research.reports (run_id, revision)
);
create index forward_predictions_due on research.forward_predictions (due_at, run_id);
create trigger append_only before update or delete on research.forward_predictions
  for each row execute function research.append_only();

create table research.adoption_signals (
  run_id uuid not null references research.forward_predictions,
  candidate_id text not null,
  action text not null check (action in ('test_plan_opened','copied','exported','pursuing')),
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (run_id, candidate_id, action)
);
create trigger append_only before update or delete on research.adoption_signals
  for each row execute function research.append_only();

-- rh_publish_report inserts the revision before changing run status in the same transaction.
-- A forced terminal transition without a final report has no published predictions to freeze.
create function research.freeze_forward_prediction() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare rep research.reports;
begin
  select * into rep from research.reports where run_id = new.id order by revision desc limit 1;
  if rep.run_id is not null and rep.report #>> '{execution,status}' = new.status
      and new.report_completeness <> 'none' then
    insert into research.forward_predictions (run_id, revision, due_at, snapshot_sha256)
    values (new.id, rep.revision, ((new.created_at at time zone 'UTC') + interval '6 months') at time zone 'UTC',
      encode(sha256(convert_to(jsonb_build_object('request', new.request, 'report', rep.report)::text, 'UTF8')), 'hex'));
  end if;
  return new;
end $$;
create trigger freeze_forward_prediction after update of status on research.runs
  for each row when (
    old.status is distinct from new.status and new.status in ('completed','stopped','failed','cancelled')
    and new.request->'forward_evaluation_opt_in' = 'true'::jsonb
  ) execute function research.freeze_forward_prediction();

-- Scope every read/write by the verified workspace. A missed lookup reveals nothing about
-- whether a run exists for another account. Only candidates in the frozen report qualify.
create function public.rh_list_adoption(p_workspace_id uuid, p_run_id uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select jsonb_agg(jsonb_build_object('candidate_id', s.candidate_id,
    'action', s.action, 'recorded_at', research.iso(s.recorded_at)) order by s.recorded_at, s.candidate_id, s.action)
    from research.adoption_signals s where s.run_id = r.id), '[]'::jsonb)
  from research.runs r where r.id = p_run_id and r.workspace_id = p_workspace_id
    and r.request->'forward_evaluation_opt_in' = 'true'::jsonb
$$;

create function public.rh_record_adoption(p_workspace_id uuid, p_run_id uuid, p_candidate_id text, p_action text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare s research.adoption_signals;
begin
  if p_action is null or p_action not in ('test_plan_opened','copied','exported','pursuing') then return null; end if;
  if not exists (
    select 1 from research.forward_predictions f
    join research.runs r on r.id = f.run_id
    join research.reports rep using (run_id, revision)
    cross join lateral jsonb_array_elements(rep.report->'candidates') as candidate(data)
    where r.workspace_id = p_workspace_id and r.id = p_run_id and candidate.data->>'id' = p_candidate_id
      and (p_action <> 'test_plan_opened' or jsonb_typeof(candidate.data->'proposed_test') = 'object')
  ) then return null; end if;
  insert into research.adoption_signals (run_id, candidate_id, action) values (p_run_id, p_candidate_id, p_action)
    on conflict do nothing;
  select * into strict s from research.adoption_signals
    where run_id = p_run_id and candidate_id = p_candidate_id and action = p_action;
  return jsonb_build_object('candidate_id', s.candidate_id, 'action', s.action, 'recorded_at', research.iso(s.recorded_at));
end $$;

alter table research.adoption_signals enable row level security;
alter table research.forward_predictions enable row level security;
revoke all on research.adoption_signals, research.forward_predictions from public, anon, authenticated;
revoke all on function research.freeze_forward_prediction() from public, anon, authenticated;
revoke all on function public.rh_list_adoption(uuid, uuid), public.rh_record_adoption(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.rh_list_adoption(uuid, uuid), public.rh_record_adoption(uuid, uuid, text, text)
  to service_role;
grant select on research.adoption_signals, research.forward_predictions to service_role;
