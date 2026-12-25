-- Item 222: "Happy with that" on a reason given at clock-out (follow-up to items 218 and 221).
--
-- A reason nobody disagrees with should not sit in front of the office. Now a line with a reason goes three ways:
--   ticked        one tap by Admin, Finance or Sales (job_reasons_ok): green on the pill, gone from Home for everyone
--   left alone    off Home by itself after 2 working days, still a note on the pill when the job is invoiced
--   asked about   stays on Home until there is a written reply, as before
-- "No materials" with a reason is never on Home: the pill notes it when nobody logged any on the whole job.
-- Never ticked away: anything with no reason, a CCEW, a Disconnect or Reconnect sheet, a job not signed off.
-- Adds two columns to job_wrapup_items and makes two of item 221's functions again. Changes no rows. No money, pay or stock.
-- Numbered below 20270303000000, which item 182's draft holds.

alter table public.job_wrapup_items add column if not exists ok_by uuid references public.profiles(id); -- second link ok: every read of these lines names the key or embeds no profiles
alter table public.job_wrapup_items add column if not exists ok_at timestamptz;
comment on column public.job_wrapup_items.ok_at is 'Item 222: someone in the office was happy with the reason.';
create index if not exists idx_job_wrapup_items_ok_by on public.job_wrapup_items (ok_by);

create or replace function public.job_reasons_ok(p_items uuid[], p_ok boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_pricing_role() or not is_active_staff() then raise exception 'Only Admin, Finance or Sales can do that.'; end if;
  update job_wrapup_items set ok_by = case when p_ok then auth.uid() end, ok_at = case when p_ok then now() end
   where id = any (p_items) and not done and reason is not null and kind in ('photos', 'report', 'materials', 'task') and (ok_at is null) = p_ok;
end $$;
revoke execute on function public.job_reasons_ok(uuid[], boolean) from public, anon;
grant execute on function public.job_reasons_ok(uuid[], boolean) to authenticated;

-- what is there and what is not (job_signoff_facts), each reason with its tick, and the office clocking someone out (item 221)
create or replace function public.job_signoff_office(p_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when o.id is null or (f.x->>'complete')::boolean then f.x else
           jsonb_set(f.x, '{rows}', (f.x->'rows') || jsonb_build_object('kind', 'signoff', 'key', 'signoff', 'state', 'amber', 'list', true,
             'reason', o.reason, 'who', b.full_name, 'at', o.ended_at, 'due', o.day, 'ask_to', o.staff_id, 'ask_name', s.full_name,
             'ask', (select jsonb_build_object('at', q.asked_at, 'by', a.full_name, 'post_id', q.post_id, 'who', w.full_name,
                              'answered', exists (select 1 from feed_comments c where c.post_id = q.post_id and c.author_id = q.person_id))
                       from job_wrapup_asks q join profiles a on a.id = q.asked_by join profiles w on w.id = q.person_id
                      where q.project_id = p_project_id and 'signoff' = any (q.about) and q.post_id is not null and q.asked_at > o.ended_at
                      order by q.asked_at desc limit 1))) end
    from (select case when y.x is null then null else jsonb_set(y.x, '{rows}', (
              select jsonb_agg(case when i.id is null then r.r
                                    when i.ok_at is null then r.r || jsonb_build_object('item_id', i.id, 'reason_at', i.answered_at)
                                    else (r.r - 'ask' - 'ask_to' - 'ask_name') || jsonb_build_object('state', 'tick', 'item_id', i.id, 'ok_by', i.ok_name) end order by r.n)
                from jsonb_array_elements(y.x->'rows') with ordinality as r(r, n)
                left join lateral (
                  select t.id, t.ok_at, l.answered_at, p.full_name as ok_name
                    from (select w.id, w.answered_at from job_wrapups w where w.project_id = p_project_id order by w.day desc, w.answered_at desc limit 1) l
                    join job_wrapup_items t on t.wrapup_id = l.id and not t.done and t.reason is not null
                    left join profiles p on p.id = t.ok_by
                   where r.r->>'state' = 'amber' and t.kind in ('photos', 'report', 'materials', 'task') and t.kind = r.r->>'kind'
                     and (t.kind <> 'task' or t.task_id = (r.r->>'task_id')::uuid) limit 1) i on true)) end as x
            from (select job_signoff_facts(p_project_id) as x) y) f
    left join lateral (select * from clock_out_overrides v
                        where v.project_id = p_project_id and v.ended_at is not null
                          and not exists (select 1 from job_wrapups w where w.project_id = v.project_id and (w.day > v.day or w.day = v.day and w.answered_at >= v.ended_at))
                        order by v.day desc, v.ended_at desc limit 1) o on true
    left join profiles b on b.id = o.by_id
    left join profiles s on s.id = o.staff_id
$$;
revoke execute on function public.job_signoff_office(uuid) from public, anon, authenticated;
grant execute on function public.job_signoff_office(uuid) to service_role;

create or replace function public.job_wrapups_missing()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_out jsonb;
  v_since date; -- the second last working day: a reason from then or earlier has had its 2 working days
begin
  if not is_pricing_role() or not is_active_staff() then raise exception 'Only Admin, Finance or Sales can see this.'; end if;
  -- given Thursday: there Thursday and Friday, gone Monday
  select d.day::date into v_since from generate_series(sydney_today() - 30, sydney_today(), interval '1 day') as d(day)
   where extract(isodow from d.day) < 6 and not exists (select 1 from public_holidays h where h.holiday_date = d.day::date)
   order by d.day desc offset 1 limit 1;
  select coalesce(jsonb_agg((f.x - 'rows') || jsonb_build_object('rows', m.rows) order by f.x->>'at' desc nulls last, f.x->>'day' desc), '[]'::jsonb) into v_out
    from projects p
    cross join lateral (select job_signoff_office(p.id) as x) f
    cross join lateral (select jsonb_agg(r order by n) as rows from jsonb_array_elements(f.x->'rows') with ordinality as e(r, n)
                         where r->>'state' in ('amber', 'cross') and (r->>'list')::boolean and not coalesce((r #>> '{ask,answered}')::boolean, false)
                           and (r->'item_id' is null or coalesce(jsonb_typeof(r->'ask'), 'null') <> 'null' -- asked, and no reply yet
                                or (r->>'kind' <> 'materials' and ((r->>'reason_at')::timestamptz at time zone 'Australia/Sydney')::date >= v_since))) m
   where p.job_number is not null and p.merged_into_project_id is null
     and (p.pipeline_stage in ('client_handover', 'ready_to_invoice')
          or (p.pipeline_stage in ('job_booked', 'job_not_complete', 'awaiting_action', 'awaiting_client_action', 'ready_to_book')
              and (exists (select 1 from job_wrapups w where w.project_id = p.id)
                   or exists (select 1 from clock_out_overrides v where v.project_id = p.id and v.ended_at is not null))))
     and m.rows is not null;
  return v_out;
end $$;
revoke execute on function public.job_wrapups_missing() from public, anon;
grant execute on function public.job_wrapups_missing() to authenticated;
