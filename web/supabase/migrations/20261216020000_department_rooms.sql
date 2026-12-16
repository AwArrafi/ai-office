-- Department rooms (PRD v2 §12.15, step 2): everyone in a department may see the sub tasks of its
-- targets ("tugas inti"): title, assignee, status, progress and dates. Nothing else opens up:
-- updates, comments, files and checkpoints keep following app.can_see().
-- Division-wide targets mix departments, so other departments' rows come back without title and
-- assignee; the percentage is then still right for everybody.
create function public.target_tasks()
returns table (id bigint, target_id bigint, title text, assignee uuid, status public.task_status, progress int, start_date date, due date)
language sql stable security definer set search_path = '' as $$
  select t.id, t.target_id, case when own.ok then t.title end, case when own.ok then t.assignee end,
         t.status, t.progress, t.start_date, t.due
  from public.tasks t
  join public.targets g on g.id = t.target_id
  join public.profiles p on p.id = t.assignee
  cross join lateral (select app.my_role() = 'kadiv' or p.department_id = app.my_department() as ok) own
  -- Same rule as the "read visible targets" policy.
  where app.my_role() is not null
    and (g.department_id is null or app.my_role() = 'kadiv' or g.department_id = app.my_department())
  order by t.start_date, t.id
$$;
revoke execute on function public.target_tasks() from public, anon;
grant execute on function public.target_tasks() to authenticated;

-- The kadiv may move a member to another department (existing "leaders edit members" policy); log it.
create or replace function app.log_member() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app.log('anggota_ditambah', 'profile', null, new.id, jsonb_build_object('nama', new.name, 'peran', new.role));
    return new;
  end if;
  if new.active is distinct from old.active then
    perform app.log(case when new.active then 'anggota_diaktifkan' else 'anggota_dinonaktifkan' end, 'profile', null, new.id);
  end if;
  if new.department_id is distinct from old.department_id then
    perform app.log('anggota_dipindah', 'profile', null, new.id, jsonb_build_object(
      'dari', (select name from public.departments where id = old.department_id),
      'ke', (select name from public.departments where id = new.department_id)));
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
