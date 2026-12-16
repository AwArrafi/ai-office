-- A kadep may temporarily lead other departments besides their own (PRD v2 §12.15).
-- Only the kadiv sets it (existing "kadiv manages departments" policy).
alter table public.departments add column acting_head uuid references public.profiles;

-- Does the current user lead this department as a kadep: their own, or one they are acting head of?
create function app.leads(dept bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.my_role() = 'kadep'
    and (dept = app.my_department()
         or exists (select 1 from public.departments d where d.id = dept and d.acting_head = auth.uid())), false)
$$;
grant execute on function app.leads(bigint) to authenticated;

-- Every rule that compared with app.my_department() for a kadep now asks app.leads().
create or replace function app.can_see(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select target = auth.uid() and app.my_role() is not null
      or app.my_role() = 'kadiv'
      or exists (select 1 from public.profiles p where p.id = target and app.leads(p.department_id))
$$;
create or replace function app.can_assign(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.my_role() = 'kadiv'
      or exists (select 1 from public.profiles p
                 where p.id = target and p.role = 'staff' and p.active and app.leads(p.department_id))
$$;

alter policy "leaders add members" on public.profiles
  with check (app.my_role() = 'kadiv' and role <> 'kadiv' or role = 'staff' and app.leads(department_id));
-- A kadep may move staff between the departments they lead.
alter policy "leaders edit members" on public.profiles
  using (id <> auth.uid() and (app.my_role() = 'kadiv' or role = 'staff' and app.leads(department_id)))
  with check (app.my_role() = 'kadiv' and role <> 'kadiv' or role = 'staff' and app.leads(department_id));

alter policy "read visible targets" on public.targets
  using (app.my_role() is not null
         and (department_id is null or app.my_role() = 'kadiv' or department_id = app.my_department() or app.leads(department_id)));
alter policy "leaders add targets" on public.targets
  with check (created_by = auth.uid() and (app.my_role() = 'kadiv' or app.leads(department_id)));
alter policy "leaders remove targets" on public.targets
  using (app.my_role() = 'kadiv' or app.leads(department_id));

create or replace function public.target_tasks()
returns table (id bigint, target_id bigint, title text, assignee uuid, status public.task_status, progress int, start_date date, due date)
language sql stable security definer set search_path = '' as $$
  select t.id, t.target_id, case when own.ok then t.title end, case when own.ok then t.assignee end,
         t.status, t.progress, t.start_date, t.due
  from public.tasks t
  join public.targets g on g.id = t.target_id
  join public.profiles p on p.id = t.assignee
  cross join lateral (select app.my_role() = 'kadiv' or p.department_id = app.my_department() or app.leads(p.department_id) as ok) own
  -- Same rule as the "read visible targets" policy.
  where app.my_role() is not null
    and (g.department_id is null or app.my_role() = 'kadiv' or g.department_id = app.my_department() or app.leads(g.department_id))
  order by t.start_date, t.id
$$;

-- Everyone sees all rooms in the office, so the department names are open to every active member.
alter policy "read own or all departments" on public.departments using (app.my_role() is not null);
alter policy "read own or all departments" on public.departments rename to "members read departments";

create function app.log_acting_head() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.log('kadep_sementara_diatur', 'department', new.id, coalesce(new.acting_head, old.acting_head),
                  jsonb_build_object('departemen', new.name, 'aktif', new.acting_head is not null));
  return null;
end $$;
create trigger log_acting_head after update of acting_head on public.departments
  for each row when (new.acting_head is distinct from old.acting_head) execute function app.log_acting_head();

notify pgrst, 'reload schema';
