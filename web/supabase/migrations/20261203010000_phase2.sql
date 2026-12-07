-- Phase 2: what the web app needs on top of the initial schema.

-- Office directory: names and roles of every active member, so the 3D office can show all desks.
-- Only names/titles/roles; tasks and reports stay behind RLS.
create function public.directory()
returns table (id uuid, name text, title text, role public.role, department_id bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.title, p.role, p.department_id
  from public.profiles p
  where p.active and app.my_role() is not null
  order by p.created_at
$$;
revoke execute on function public.directory from public, anon;
grant execute on function public.directory to authenticated;

-- The API's upsert writes every sent column in ON CONFLICT DO UPDATE, task_id included.
-- Safe: the row policy still requires the task to be the writer's own.
grant update (task_id) on public.task_updates to authenticated;
