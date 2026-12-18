-- An RKA line is the department's core work ("tugas inti"), no separate layer above it (PRD v2 §12.15).
-- Tasks now belong to an RKA line (tasks.plan_id); the targets table stays as it was, but the app no longer uses it.

-- Leaders may link an existing task to an RKA line. The check runs as the caller, so another department's line is refused.
drop trigger if exists check_plan on public.tasks;
create trigger check_plan before insert or update of plan_id on public.tasks
  for each row execute function app.check_task_plan();
grant update (plan_id) on public.tasks to authenticated;

-- A tugas inti with tasks that have no RKA line yet, or with nothing at all under it, becomes an RKA line itself.
-- A division-wide one becomes a line per department that has such tasks. Safe to run again.
do $$
declare r record; line bigint;
begin
  for r in
    select g.id, g.title, g.start_date, g.end_date, g.created_by, coalesce(g.department_id, p.department_id) as dept
    from public.targets g
    left join public.tasks t on t.target_id = g.id and t.plan_id is null
    left join public.profiles p on p.id = t.assignee
    where coalesce(g.department_id, p.department_id) is not null
      and (t.id is not null or not exists (select 1 from public.plans x where x.target_id = g.id)
                           and not exists (select 1 from public.tasks x where x.target_id = g.id))
    group by g.id, coalesce(g.department_id, p.department_id)
  loop
    insert into public.plans (title, department_id, target_id, plan_start, plan_end, created_by)
    values (r.title, r.dept, r.id, r.start_date, r.end_date, r.created_by) returning id into line;
    update public.tasks t set plan_id = line
    from public.targets g, public.profiles p
    where t.target_id = r.id and t.plan_id is null and g.id = r.id and p.id = t.assignee
      and coalesce(g.department_id, p.department_id) = r.dept;
  end loop;
end $$;
