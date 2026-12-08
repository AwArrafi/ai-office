-- Gender, so the 3D office can draw women and men differently. 'l' = laki-laki, 'p' = perempuan.
alter table public.profiles add column gender text not null default 'l' check (gender in ('l', 'p'));

-- The directory's return type changes, so it has to be dropped and created again (grants included).
drop function public.directory();
create function public.directory()
returns table (id uuid, name text, title text, role public.role, department_id bigint, gender text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.title, p.role, p.department_id, p.gender
  from public.profiles p
  where p.active and app.my_role() is not null
  order by p.created_at
$$;
revoke execute on function public.directory from public, anon;
grant execute on function public.directory to authenticated;

notify pgrst, 'reload schema';
