-- Access-rule tests (PRD v2.1 §3). Run with psql -v ON_ERROR_STOP=1 after auth_stub.sql and the migration.
-- Every check prints "ok: ..."; the first failure stops the run with "FAIL: ...".
\set QUIET on
set client_min_messages = notice;

create schema t;
grant usage on schema t to authenticated, anon;
create function t.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
create function t.n(q text) returns bigint language plpgsql as $$
declare n bigint;
begin execute format('select count(*) from (%s) x', q) into n; return n; end $$;
create function t.affected(q text) returns int language plpgsql as $$
declare n int;
begin execute q; get diagnostics n = row_count; return n; end $$;
create function t.refused(q text, msg text) returns void language plpgsql as $$
declare refused boolean := false;
begin
  begin execute q; exception when others then refused := true; end;
  if not refused then raise exception 'FAIL (should be refused): %', msg; end if;
  raise notice 'ok: % (refused)', msg;
end $$;
grant execute on all functions in schema t to authenticated, anon;

-- People: kadiv, department IT (kadep A, staff A1, A2), department Umum (kadep B, staff B1).
\set kadiv  '00000000-0000-0000-0000-000000000001'
\set kadepA '00000000-0000-0000-0000-00000000000a'
\set staffA1 '00000000-0000-0000-0000-0000000000a1'
\set staffA2 '00000000-0000-0000-0000-0000000000a2'
\set kadepB '00000000-0000-0000-0000-00000000000b'
\set staffB1 '00000000-0000-0000-0000-0000000000b1'
\set newbie '00000000-0000-0000-0000-0000000000a3'

insert into auth.users (id) values (:'kadiv'), (:'kadepA'), (:'staffA1'), (:'staffA2'), (:'kadepB'), (:'staffB1'), (:'newbie');
insert into departments (name) values ('Departemen IT'), ('Departemen Umum');
insert into profiles (id, name, role, department_id) values
  (:'kadiv', 'Budi', 'kadiv', null),
  (:'kadepA', 'Sari', 'kadep', 1), (:'staffA1', 'Andi', 'staff', 1), (:'staffA2', 'Rina', 'staff', 1),
  (:'kadepB', 'Wati', 'kadep', 2), (:'staffB1', 'Eko', 'staff', 2);
insert into tasks (title, assignee, created_by, due) values
  ('Tugas A1', :'staffA1', :'kadiv', app.today() + 5),   -- id 1
  ('Tugas B1', :'staffB1', :'kadiv', app.today() + 5),   -- id 2
  ('Tugas kadep A', :'kadepA', :'kadiv', app.today() + 5), -- id 3
  ('Tugas A1 kedua', :'staffA1', :'kadiv', app.today() + 9); -- id 4

-- ------------------------------------------------ kadep A
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from profiles') = 3, 'kadep sees only the 3 people of their department');
select t.ok(t.n('select * from departments') = 1, 'kadep sees only their department');
select t.ok(t.n('select * from tasks') = 3, 'kadep sees tasks of their department (incl. their own), not department B');
select t.ok(t.n('select * from tasks where id = 2') = 0, 'kadep cannot read a department B task');
select t.ok(t.affected($$insert into tasks (title, assignee, due) values ('Baru', '00000000-0000-0000-0000-0000000000a1', app.today() + 3)$$) = 1, 'kadep gives a task to their staff');
select t.refused($$insert into tasks (title, assignee, due) values ('X', '00000000-0000-0000-0000-0000000000b1', app.today() + 3)$$, 'kadep gives a task to department B staff');
select t.refused($$insert into tasks (title, assignee, due) values ('X', '00000000-0000-0000-0000-000000000001', app.today() + 3)$$, 'kadep gives a task to the kadiv');
select t.ok(t.affected('update tasks set due = due + 2 where id = 1') = 1, 'kadep moves the deadline of their staff''s task');
select t.ok(t.affected('update tasks set due = due + 2 where id = 2') = 0, 'kadep cannot move a department B deadline');
select t.ok(t.affected('update tasks set due = due + 2 where id = 3') = 0, 'kadep cannot move the deadline of their own task');
select t.refused('update tasks set created_by = auth.uid() where id = 1', 'kadep rewrites who created a task');
select t.ok(t.affected($$insert into profiles (id, name, role, department_id) values ('00000000-0000-0000-0000-0000000000a3', 'Baru', 'staff', 1)$$) = 1, 'kadep adds staff to their department');
select t.refused($$insert into profiles (id, name, role, department_id) values ('00000000-0000-0000-0000-0000000000a3', 'X', 'kadep', 1)$$, 'kadep adds another kadep');
select t.ok(t.affected('update profiles set role = ''kadiv'', department_id = null where id = auth.uid()') = 0, 'kadep cannot promote themself');

-- ------------------------------------------------ staff A1
\set who :staffA1
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from profiles') = 1, 'staff sees only themself');
select t.ok(t.n('select * from tasks') = 3, 'staff sees only their own 3 tasks');
select t.ok(t.affected('update tasks set due = due + 30') = 0, 'staff cannot change deadlines');
select t.ok(t.affected('update tasks set progress = 100') = 0, 'staff cannot set progress directly');
select t.refused($$insert into tasks (title, assignee, due) values ('X', auth.uid(), app.today() + 1)$$, 'staff creates a task');
select t.ok(t.affected($$insert into tasks (title, assignee) values ('Bantu pasang printer', auth.uid())$$) = 1, 'staff adds a side task for themself (no deadline)');
select t.refused($$insert into tasks (title, assignee) values ('X', '00000000-0000-0000-0000-0000000000a2')$$, 'staff adds a side task for a colleague');
select t.refused($$insert into tasks (title, assignee, start_date) values ('X', auth.uid(), app.today() - 10)$$, 'staff back-dates a side task');
select t.ok(t.affected($$update tasks set due = app.today() + 3 where title = 'Bantu pasang printer'$$) = 0, 'staff cannot give their side task a deadline');
select t.ok(t.affected($$insert into task_updates (task_id, note, progress, status) select id, 'Printer terpasang', 50, 'Dikerjakan' from tasks where title = 'Bantu pasang printer'$$) = 1, 'staff reports progress on their side task');
select t.ok(t.affected($$insert into task_updates (task_id, note, progress, status) values (1, 'Mulai kerja', 40, 'Dikerjakan')$$) = 1, 'staff reports progress on their task');
select t.ok((select progress = 40 and status = 'Dikerjakan' from tasks where id = 1), 'task follows the daily update');
select t.ok(t.affected($$update task_updates set note = 'Mulai mengerjakan', ai_assisted = true where task_id = 1$$) = 1, 'staff saves an AI-assisted note');
select t.ok(t.affected($$insert into task_updates (task_id, note, progress, status) values (1, 'Revisi', 60, 'Dikerjakan')
  on conflict (task_id, date) do update set note = excluded.note, progress = excluded.progress$$) = 1, 'saving again the same day replaces today''s update');
select t.ok((select count(*) = 1 and max(progress) = 60 from task_updates where task_id = 1), 'still one update for today, now 60%');
select t.ok(t.affected($$insert into task_updates (task_id, note, progress, status) values (1, 'Lewat API', 70, 'Dikerjakan')
  on conflict (task_id, date) do update set task_id = excluded.task_id, note = excluded.note, progress = excluded.progress, status = excluded.status$$) = 1, 'API-style upsert (all columns) works for the assignee');
select t.ok(t.n('select * from public.directory()') = 7, 'staff sees the office directory (names only)');
select t.ok(t.n($$select * from public.directory() where gender = 'l'$$) = 7, 'directory includes gender (defaults to l)');
select t.ok(t.affected($$insert into task_updates (task_id, note, progress, status) values (4, 'Beres', 50, 'Selesai')$$) = 1, 'staff marks a task done');
select t.ok((select progress = 100 and status = 'Selesai' from tasks where id = 4), 'done means 100%');
select t.refused($$insert into task_updates (task_id, note, progress, status) values (2, 'X', 10, 'Dikerjakan')$$, 'staff reports on someone else''s task');
select t.refused($$insert into task_updates (task_id, date, note, progress, status) values (1, app.today() - 1, 'X', 10, 'Dikerjakan')$$, 'staff back-dates an update');
select t.refused($$insert into task_updates (task_id, note, progress, status) values (1, '  ', 10, 'Dikerjakan')$$, 'empty progress note');
select t.ok(t.affected($$insert into daily_reports (note) values ('Rapat jam 10')$$) = 1, 'staff sends today''s report');
select t.refused($$update daily_reports set ai_draft = 'palsu'$$, 'staff writes the AI draft themself');
select t.ok(t.affected($$update daily_reports set final_text = 'Versi yang sudah dicek' where date = app.today()$$) = 1, 'staff saves their checked version of the AI draft');
select t.refused($$insert into daily_reports (staff_id, note) values ('00000000-0000-0000-0000-0000000000a2', 'X')$$, 'staff sends a report for someone else');
select t.ok(t.affected($$insert into ai_jobs (kind, target, report_id) select 'rapikan_laporan', auth.uid(), id from daily_reports$$) = 1, 'staff asks AI to tidy their report');
select t.refused($$insert into ai_jobs (kind, target, period_start, period_end) values ('rekap_anggota', '00000000-0000-0000-0000-0000000000a2', app.today() - 7, app.today())$$, 'staff asks a recap of a colleague');
select t.ok(t.affected($$insert into ai_jobs (kind, target) values ('perbaiki_catatan', auth.uid())$$) = 1, 'staff asks AI help with their own note');
select t.refused($$insert into ai_jobs (kind, target) values ('perbaiki_catatan', '00000000-0000-0000-0000-0000000000a2')$$, 'staff asks AI help in a colleague''s name');
select t.refused($$update ai_jobs set status = 'selesai', result = 'palsu'$$, 'staff writes an AI result');
select t.refused($$insert into activity_logs (action, object_type) values ('palsu', 'x')$$, 'staff writes the activity log');
select t.ok(t.n($$select * from activity_logs where action = 'laporan_dikirim'$$) = 1, 'report submission is logged and visible to the staff');
select t.ok(t.affected($$insert into task_links (task_id, title, url) values (1, 'Laporan AP', 'https://drive.google.com/x')$$) = 1, 'staff attaches a link to their task');
select t.refused($$insert into task_links (task_id, title, url) values (1, 'X', 'javascript:alert(1)')$$, 'staff stores a javascript: link');
select t.refused($$insert into task_links (task_id, title, url) values (2, 'X', 'https://x.com')$$, 'staff attaches a link to someone else''s task');
select t.refused($$insert into task_links (task_id, title, url, added_by) values (1, 'X', 'https://x.com', '00000000-0000-0000-0000-0000000000a2')$$, 'staff adds a link in a colleague''s name');
select t.refused($$update task_links set url = 'https://jahat.com'$$, 'staff edits a link');
select t.ok(t.n($$select * from activity_logs where action = 'lampiran_ditambah'$$) = 1, 'adding a link is logged');

-- ------------------------------------------------ staff A2 (same department, other person)
\set who :staffA2
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from daily_reports') = 0, 'staff cannot read a colleague''s report');
select t.ok(t.n('select * from task_updates') = 0, 'staff cannot read a colleague''s progress');
select t.ok(t.n('select * from activity_logs where subject <> auth.uid()') = 0, 'staff cannot read a colleague''s activity');
select t.ok(t.n('select * from task_links') = 0, 'staff cannot read a colleague''s links');

-- ------------------------------------------------ kadep B (other department)
\set who :kadepB
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from daily_reports') = 0, 'kadep B cannot read department A reports');
select t.ok(t.n('select * from task_updates') = 0, 'kadep B cannot read department A progress');
select t.ok(t.n('select * from task_links') = 0 and t.affected('delete from task_links') = 0, 'kadep B cannot read or remove department A links');
select t.ok(t.n('select * from profiles') = 2, 'kadep B sees only their own department');
select t.refused($$insert into ai_jobs (kind, target, period_start, period_end) values ('rekap_anggota', '00000000-0000-0000-0000-0000000000a1', app.today() - 7, app.today())$$, 'kadep B asks a recap of department A staff');
-- Report id 1 belongs to staff A1; pointing a job for B1 at it would leak it through the AI result.
select t.refused($$insert into ai_jobs (kind, target, report_id) values ('rapikan_laporan', '00000000-0000-0000-0000-0000000000b1', 1)$$, 'kadep B smuggles a department A report into a job');

-- ------------------------------------------------ kadep A again: reads their staff, deactivates one
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from daily_reports') = 1, 'kadep reads their staff''s report');
select t.ok(t.n('select * from task_updates') = 3, 'kadep reads their staff''s progress (incl. a side task)');
select t.ok(t.n('select * from task_links') = 1, 'kadep sees their staff''s links');
select t.ok(t.affected($$insert into task_links (task_id, title, url) values (1, 'Catatan kadep', 'http://intranet/doc')$$) = 1, 'kadep attaches a link to their staff''s task');
select t.ok(t.affected($$delete from task_links where title = 'Laporan AP'$$) = 1, 'kadep removes a staff link');
select t.ok(t.n($$select * from activity_logs where action = 'lampiran_dihapus'$$) = 1, 'removing a link is logged');
select t.ok(t.affected($$insert into ai_jobs (kind, target, period_start, period_end) values ('rekap_anggota', '00000000-0000-0000-0000-0000000000a1', app.today() - 7, app.today())$$) = 1, 'kadep asks a recap of their staff');
select t.ok(t.affected($$update profiles set active = false where id = '00000000-0000-0000-0000-0000000000a2'$$) = 1, 'kadep deactivates a staff member');

\set who :staffA2
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from profiles') = 0 and t.n('select * from tasks') = 0, 'a deactivated account sees nothing');
select t.ok(t.n('select * from public.directory()') = 0, 'a deactivated account gets no directory');

-- ------------------------------------------------ kadiv
\set who :kadiv
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from profiles') = 7, 'kadiv sees everyone');
select t.ok(t.n('select * from tasks') = 6, 'kadiv sees every task (incl. a side task)');
select t.ok(t.affected('update tasks set due = due + 1 where id = 3') = 1, 'kadiv moves the kadep''s deadline');
select t.ok(t.n($$select * from activity_logs where action in ('tenggat_diubah', 'status_diubah', 'tugas_dibuat', 'anggota_ditambah', 'anggota_dinonaktifkan', 'ai_diminta')$$) >= 6, 'deadline, status, task, member and AI events are logged');

-- ------------------------------------------------ anonymous visitor
reset role; set request.jwt.claim.sub = '';
set role anon;
select t.refused('select * from tasks', 'anonymous visitor reads tasks');
select t.refused('select * from profiles', 'anonymous visitor reads people');
select t.refused('select * from public.directory()', 'anonymous visitor reads the directory');
reset role;
\echo 'ALL RLS TESTS PASSED'
