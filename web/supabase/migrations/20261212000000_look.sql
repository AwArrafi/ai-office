-- Appearance template, picked by each person for themself (2D card avatar + 3D office figure).
-- null = not picked yet; the app then uses a default based on gender.
alter table public.profiles add column look text check (look in (
  'pria-rapi', 'pria-kacamata', 'pria-ikal', 'pria-botak',
  'jilbab-navy', 'jilbab-pink', 'wanita-panjang', 'wanita-sebahu'));

drop function public.directory();
create function public.directory()
returns table (id uuid, name text, title text, role public.role, department_id bigint, gender text, look text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.title, p.role, p.department_id, p.gender, p.look
  from public.profiles p
  where p.active and app.my_role() is not null
  order by p.created_at
$$;
revoke execute on function public.directory from public, anon;
grant execute on function public.directory to authenticated;

-- Staff have no update right on profiles (they could change their own role), so the only
-- way to change one's look is this function, which touches nothing but the caller's own look.
create function public.set_my_look(new_look text) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set look = new_look where id = auth.uid() and active
$$;
revoke execute on function public.set_my_look from public, anon;
grant execute on function public.set_my_look to authenticated;

notify pgrst, 'reload schema';
