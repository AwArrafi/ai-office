-- SEKALI PAKAI (7 Des 2026): susun ulang database setelah koreksi hierarki (Divisi/Kadiv di atas Departemen/Kadep).
-- MENGHAPUS semua tabel aplikasi dan isinya (tugas, laporan, departemen, log), lalu membuat ulang dari migrasi.
-- Akun login (auth.users) TIDAK dihapus. Profil Pak Handrik dibuat ulang sebagai Kadiv.
-- Hapus file ini setelah dijalankan.

drop function if exists public.directory();
drop table if exists public.activity_logs, public.ai_jobs, public.daily_reports, public.task_updates, public.tasks, public.profiles, public.divisions, public.departments cascade;
drop schema if exists app cascade;
drop type if exists public.role, public.task_status, public.ai_job_kind, public.ai_job_status cascade;

-- AI Office v2: schema, access rules (RLS) and activity log. PRD v2.1 §3, §4.1, §7.
-- Roles: kadiv sees everything; kadep sees their department; staff sees only their own rows.
-- Accounts are created by leaders through a server route (Phase 2); there is no public sign-up.

create schema if not exists app;

create type public.role as enum ('kadiv', 'kadep', 'staff');
create type public.task_status as enum ('Belum mulai', 'Dikerjakan', 'Terkendala', 'Selesai');
create type public.ai_job_kind as enum ('rapikan_laporan', 'rekap_anggota');
create type public.ai_job_status as enum ('menunggu', 'diproses', 'selesai', 'gagal');

-- The office works on Jakarta time; "today" decides which daily report a write belongs to.
create function app.today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Jakarta')::date
$$;

-- ---------------------------------------------------------------- tables

create table public.departments (
  id bigint generated always as identity primary key,
  name text not null unique check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (length(trim(name)) > 0),
  title text not null default '',
  role public.role not null,
  department_id bigint references public.departments,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  -- The kadiv sits above departments; everyone else belongs to exactly one.
  constraint department_matches_role check ((role = 'kadiv') = (department_id is null))
);

create table public.tasks (
  id bigint generated always as identity primary key,
  title text not null check (length(trim(title)) between 1 and 200),
  description text not null default '',
  assignee uuid not null references public.profiles,
  created_by uuid not null default auth.uid() references public.profiles,
  start_date date not null default app.today(),
  due date not null,
  -- Follow the latest task_update (set by trigger); leaders may also set them directly.
  status public.task_status not null default 'Belum mulai',
  progress int not null default 0 check (progress between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint due_after_start check (due >= start_date)
);
create index on public.tasks (assignee);

-- One progress entry per task per day, written by the assignee.
create table public.task_updates (
  id bigint generated always as identity primary key,
  task_id bigint not null references public.tasks on delete cascade,
  author uuid not null default auth.uid() references public.profiles,
  date date not null default app.today(),
  note text not null check (length(trim(note)) > 0),
  progress int not null check (progress between 0 and 100),
  status public.task_status not null check (status <> 'Belum mulai'),
  created_at timestamptz not null default now(),
  unique (task_id, date)
);

-- One report per staff per day: the general note plus the AI draft and the final text.
create table public.daily_reports (
  id bigint generated always as identity primary key,
  staff_id uuid not null default auth.uid() references public.profiles,
  date date not null default app.today(),
  note text not null default '',
  ai_draft text,      -- written by the server only (column grants below)
  final_text text,    -- the staff's edited version of the draft
  submitted_at timestamptz not null default now(),
  unique (staff_id, date)
);

create table public.ai_jobs (
  id bigint generated always as identity primary key,
  kind public.ai_job_kind not null,
  requested_by uuid not null default auth.uid() references public.profiles,
  target uuid not null references public.profiles,
  report_id bigint references public.daily_reports on delete cascade,
  period_start date,
  period_end date,
  status public.ai_job_status not null default 'menunggu',
  result text,
  error text,
  model text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  constraint report_job_has_report check (kind <> 'rapikan_laporan' or report_id is not null),
  constraint recap_job_has_period check (kind <> 'rekap_anggota' or (period_start is not null and period_end >= period_start))
);

create table public.activity_logs (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles,
  subject uuid references public.profiles,  -- whose work this is about; decides who may read it
  action text not null,
  object_type text not null,
  object_id bigint,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.activity_logs (subject, created_at desc);

-- ---------------------------------------------------------------- access helpers
-- security definer so policies can read profiles without recursing into profiles' own RLS.

create function app.my_role() returns public.role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create function app.my_department() returns bigint
language sql stable security definer set search_path = '' as $$
  select department_id from public.profiles where id = auth.uid() and active
$$;

-- May the current user read this person's work?
create function app.can_see(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select target = auth.uid() and app.my_role() is not null
      or app.my_role() = 'kadiv'
      or (app.my_role() = 'kadep'
          and exists (select 1 from public.profiles p where p.id = target and p.department_id = app.my_department()))
$$;

-- May the current user give this person tasks and set their deadlines?
-- Kadiv: anyone. Kadep: staff of their own department.
create function app.can_assign(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.my_role() = 'kadiv'
      or (app.my_role() = 'kadep'
          and exists (select 1 from public.profiles p
                      where p.id = target and p.role = 'staff' and p.active and p.department_id = app.my_department()))
$$;

create function app.task_assignee(task bigint) returns uuid
language sql stable security definer set search_path = '' as $$
  select assignee from public.tasks where id = task
$$;

grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;

-- ---------------------------------------------------------------- row level security

alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.task_updates enable row level security;
alter table public.daily_reports enable row level security;
alter table public.ai_jobs enable row level security;
alter table public.activity_logs enable row level security;

-- Nothing for anonymous visitors.
revoke all on all tables in schema public from anon;

create policy "read own or all departments" on public.departments for select to authenticated
  using (app.my_role() = 'kadiv' or id = app.my_department());
create policy "kadiv manages departments" on public.departments for all to authenticated
  using (app.my_role() = 'kadiv') with check (app.my_role() = 'kadiv');

create policy "read visible people" on public.profiles for select to authenticated
  using (app.can_see(id));
-- Kadiv adds kadep or staff anywhere; kadep adds staff to their own department.
create policy "leaders add members" on public.profiles for insert to authenticated
  with check (
    app.my_role() = 'kadiv' and role <> 'kadiv'
    or app.my_role() = 'kadep' and role = 'staff' and department_id = app.my_department()
  );
create policy "leaders edit members" on public.profiles for update to authenticated
  using (id <> auth.uid() and (app.my_role() = 'kadiv' or app.my_role() = 'kadep' and role = 'staff' and department_id = app.my_department()))
  with check (app.my_role() = 'kadiv' and role <> 'kadiv' or role = 'staff' and department_id = app.my_department());

create policy "read visible tasks" on public.tasks for select to authenticated
  using (app.can_see(assignee));
create policy "leaders create tasks" on public.tasks for insert to authenticated
  with check (app.can_assign(assignee) and created_by = auth.uid());
-- Staff never update tasks directly: progress comes from task_updates, deadlines from leaders.
create policy "leaders edit tasks" on public.tasks for update to authenticated
  using (app.can_assign(assignee)) with check (app.can_assign(assignee));
create policy "leaders delete tasks" on public.tasks for delete to authenticated
  using (app.can_assign(assignee));

create policy "read visible updates" on public.task_updates for select to authenticated
  using (app.can_see(app.task_assignee(task_id)));
-- Only the assignee, only for today (no back-dating), and editable only on the same day.
create policy "assignee reports today" on public.task_updates for insert to authenticated
  with check (author = auth.uid() and app.task_assignee(task_id) = auth.uid() and date = app.today());
create policy "assignee edits today" on public.task_updates for update to authenticated
  using (author = auth.uid() and date = app.today())
  with check (author = auth.uid() and app.task_assignee(task_id) = auth.uid() and date = app.today());

create policy "read visible reports" on public.daily_reports for select to authenticated
  using (app.can_see(staff_id));
create policy "staff writes own report today" on public.daily_reports for insert to authenticated
  with check (staff_id = auth.uid() and date = app.today());
create policy "staff edits own report today" on public.daily_reports for update to authenticated
  using (staff_id = auth.uid() and date = app.today())
  with check (staff_id = auth.uid() and date = app.today());

create policy "read visible jobs" on public.ai_jobs for select to authenticated
  using (requested_by = auth.uid() or app.can_see(target));
create policy "request jobs for visible people" on public.ai_jobs for insert to authenticated
  with check (
    requested_by = auth.uid() and app.can_see(target) and status = 'menunggu'
    -- the report must belong to the target, or the job result would leak a report the requester cannot read
    and (report_id is null or exists (select 1 from public.daily_reports r where r.id = report_id and r.staff_id = target))
  );
-- Job progress and results are written by the server with the service key (bypasses RLS).

create policy "read visible activity" on public.activity_logs for select to authenticated
  using (app.can_see(coalesce(subject, actor)));
-- No insert policy: rows come only from the triggers below.

-- Column-level limits on top of the row rules.
revoke insert, update on public.daily_reports from authenticated;
grant insert (note, final_text) on public.daily_reports to authenticated;
grant update (note, final_text, submitted_at) on public.daily_reports to authenticated;
revoke insert, update on public.ai_jobs from authenticated;
grant insert (kind, target, report_id, period_start, period_end) on public.ai_jobs to authenticated;
revoke insert, update, delete on public.activity_logs from authenticated;
-- Column grants do nothing while a table-wide grant exists, so revoke first, then list what may change.
revoke update on public.tasks from authenticated;
grant update (title, description, assignee, start_date, due, status, progress) on public.tasks to authenticated;
revoke update on public.profiles from authenticated;
grant update (name, title, role, department_id, active) on public.profiles to authenticated;
revoke update on public.task_updates from authenticated;
grant update (note, progress, status) on public.task_updates to authenticated;

-- ---------------------------------------------------------------- triggers

-- Done means 100%, 100% means done.
create function app.normalize_update() returns trigger language plpgsql as $$
begin
  if new.status = 'Selesai' or new.progress >= 100 then
    new.status := 'Selesai';
    new.progress := 100;
  end if;
  return new;
end $$;
create trigger normalize before insert or update on public.task_updates
  for each row execute function app.normalize_update();

-- The task shows the latest daily update.
create function app.apply_update() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks set progress = new.progress, status = new.status, updated_at = now() where id = new.task_id;
  return null;
end $$;
create trigger apply after insert or update on public.task_updates
  for each row execute function app.apply_update();

create function app.touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger touch before update on public.tasks for each row execute function app.touch();

-- Activity log, written from data (not from what the UI claims).
create function app.log(action text, object_type text, object_id bigint, subject uuid, detail jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.activity_logs (actor, subject, action, object_type, object_id, detail)
  values (auth.uid(), subject, action, object_type, object_id, detail)
$$;
revoke execute on function app.log from authenticated;

create function app.log_task() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app.log('tugas_dibuat', 'task', new.id, new.assignee, jsonb_build_object('judul', new.title, 'tenggat', new.due));
  elsif tg_op = 'DELETE' then
    perform app.log('tugas_dihapus', 'task', old.id, old.assignee, jsonb_build_object('judul', old.title));
    return old;
  else
    if new.due is distinct from old.due then
      perform app.log('tenggat_diubah', 'task', new.id, new.assignee, jsonb_build_object('dari', old.due, 'ke', new.due));
    end if;
    if new.status is distinct from old.status then
      perform app.log('status_diubah', 'task', new.id, new.assignee, jsonb_build_object('dari', old.status, 'ke', new.status));
    end if;
    if new.assignee is distinct from old.assignee then
      perform app.log('tugas_dialihkan', 'task', new.id, new.assignee, jsonb_build_object('dari', old.assignee));
    end if;
  end if;
  return new;
end $$;
create trigger log_task after insert or update or delete on public.tasks
  for each row execute function app.log_task();

create function app.log_report() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app.log('laporan_dikirim', 'daily_report', new.id, new.staff_id);
  end if;
  return new;
end $$;
create trigger log_report after insert on public.daily_reports
  for each row execute function app.log_report();

create function app.log_job() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.log('ai_diminta', 'ai_job', new.id, new.target, jsonb_build_object('jenis', new.kind));
  return new;
end $$;
create trigger log_job after insert on public.ai_jobs
  for each row execute function app.log_job();

create function app.log_member() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app.log('anggota_ditambah', 'profile', null, new.id, jsonb_build_object('nama', new.name, 'peran', new.role));
  elsif new.active is distinct from old.active then
    perform app.log(case when new.active then 'anggota_diaktifkan' else 'anggota_dinonaktifkan' end, 'profile', null, new.id);
  end if;
  return new;
end $$;
create trigger log_member after insert or update on public.profiles
  for each row execute function app.log_member();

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

-- Profil Kadiv pertama dari satu-satunya akun login yang ada.
insert into public.profiles (id, name, title, role)
select id, 'Pak Handrik', 'Kepala Divisi', 'kadiv' from auth.users
where (select count(*) from auth.users) = 1;

notify pgrst, 'reload schema';
select name, title, role from public.profiles;
