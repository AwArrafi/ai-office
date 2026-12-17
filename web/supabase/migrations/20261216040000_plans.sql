-- RKA plans (PRD v2 §12.15): work that is planned but not handed out yet. No assignee, no deadline, so it never
-- counts in anyone's indicators. Starting a plan creates ordinary tasks (tasks.plan_id) with the real person and dates.
create function app.in_department(dept bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.my_role() = 'kadiv' or dept = app.my_department() or app.leads(dept), false)
$$;
grant execute on function app.in_department(bigint) to authenticated;

create table public.plans (
  id bigint generated always as identity primary key,
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null default '' check (length(description) <= 2000),
  department_id bigint not null references public.departments on delete cascade,
  target_id bigint references public.targets on delete set null,
  -- The RKA schedule: a guide only, never used to judge lateness.
  plan_start date,
  plan_end date,
  created_by uuid not null default auth.uid() references public.profiles,
  created_at timestamptz not null default now(),
  constraint plan_dates check ((plan_start is null) = (plan_end is null) and plan_end >= plan_start)
);
create index on public.plans (department_id);
alter table public.plans enable row level security;
revoke all on public.plans from anon;
create policy "department reads plans" on public.plans for select to authenticated using (app.in_department(department_id));
create policy "leaders add plans" on public.plans for insert to authenticated
  with check (created_by = auth.uid() and (app.my_role() = 'kadiv' or app.leads(department_id)));
create policy "leaders remove plans" on public.plans for delete to authenticated
  using (app.my_role() = 'kadiv' or app.leads(department_id));
-- No edits: remove and add again.
revoke insert, update on public.plans from authenticated;
grant insert (title, description, department_id, target_id, plan_start, plan_end) on public.plans to authenticated;
create trigger check_target before insert on public.plans for each row execute function app.check_task_target();

alter table public.tasks add column plan_id bigint references public.plans on delete set null;
create index on public.tasks (plan_id);
-- Runs as the caller, so a plan the caller cannot read (another department's) is refused.
create function app.check_task_plan() returns trigger language plpgsql as $$
begin
  if new.plan_id is not null and not exists (select 1 from public.plans where id = new.plan_id) then
    raise exception 'Rencana tidak ditemukan' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger check_plan before insert on public.tasks for each row execute function app.check_task_plan();
-- Only leaders start a plan; a member's own side task cannot claim one.
alter policy "members add own side tasks" on public.tasks
  with check (assignee = auth.uid() and created_by = auth.uid() and due is null and plan_id is null
              and start_date = app.today() and app.my_role() is not null);

create function app.log_plan() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app.log('rencana_dibuat', 'plan', new.id, null, jsonb_build_object('judul', new.title));
  else
    perform app.log('rencana_dihapus', 'plan', old.id, null, jsonb_build_object('judul', old.title));
  end if;
  return null;
end $$;
create trigger log_plan after insert or delete on public.plans for each row execute function app.log_plan();

-- Sub tasks of visible targets and plans, plus the plans of a target nobody started yet (planned = true, 0%, negative id).
-- Other departments' rows come without title and assignee, as before.
drop function public.target_tasks();
create function public.target_tasks()
returns table (id bigint, target_id bigint, plan_id bigint, planned boolean, title text, assignee uuid, status public.task_status, progress int, start_date date, due date)
language sql stable security definer set search_path = '' as $$
  select t.id, t.target_id, t.plan_id, false, case when own.ok then t.title end, case when own.ok then t.assignee end,
         t.status, t.progress, t.start_date, t.due
  from public.tasks t
  join public.profiles p on p.id = t.assignee
  left join public.targets g on g.id = t.target_id
  left join public.plans pl on pl.id = t.plan_id
  -- The kadiv's own tasks have no department, hence the role check.
  cross join lateral (select app.my_role() = 'kadiv' or app.in_department(p.department_id) as ok) own
  where app.my_role() is not null
    and (g.id is not null and (g.department_id is null or app.in_department(g.department_id)) or pl.id is not null and app.in_department(pl.department_id))
  union all
  select -pl.id, pl.target_id, pl.id, true, case when app.in_department(pl.department_id) then pl.title end, null::uuid,
         'Belum mulai'::public.task_status, 0, pl.plan_start, pl.plan_end
  from public.plans pl
  join public.targets g on g.id = pl.target_id
  where app.my_role() is not null and (g.department_id is null or app.in_department(g.department_id))
    and not exists (select 1 from public.tasks t where t.plan_id = pl.id)
  order by 9, 1
$$;
revoke execute on function public.target_tasks() from public, anon;
grant execute on function public.target_tasks() to authenticated;

notify pgrst, 'reload schema';
