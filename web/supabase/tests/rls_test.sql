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
select t.ok(t.n('select * from departments') = 2, 'kadep sees the names of all departments (rooms in the office)');
select t.ok(t.affected('update departments set acting_head = auth.uid() where id = 2') = 0, 'kadep cannot make themself acting head');
select t.ok(t.n('select * from tasks') = 3, 'kadep sees tasks of their department (incl. their own), not department B');
select t.ok(t.n('select * from tasks where id = 2') = 0, 'kadep cannot read a department B task');
select t.ok(t.affected($$insert into tasks (title, assignee, due) values ('Baru', '00000000-0000-0000-0000-0000000000a1', app.today() + 3)$$) = 1, 'kadep gives a task to their staff');
select t.refused($$insert into tasks (title, assignee, due) values ('X', '00000000-0000-0000-0000-0000000000b1', app.today() + 3)$$, 'kadep gives a task to department B staff');
select t.refused($$insert into tasks (title, assignee, due) values ('X', '00000000-0000-0000-0000-000000000001', app.today() + 3)$$, 'kadep gives a task to the kadiv');
select t.refused('update tasks set due = due + 2 where id = 1', 'kadep moves a deadline that is already set');
select t.ok(t.affected('update tasks set due = due, start_date = start_date where id = 1') = 1, 'saving a task without changing its dates still works');
select t.ok(t.affected('update tasks set due = due + 2 where id = 2') = 0, 'kadep cannot move a department B deadline');
select t.ok(t.affected('update tasks set due = due + 2 where id = 3') = 0, 'kadep cannot move the deadline of their own task');
select t.refused('update tasks set created_by = auth.uid() where id = 1', 'kadep rewrites who created a task');
select t.ok(t.affected($$insert into profiles (id, name, role, department_id) values ('00000000-0000-0000-0000-0000000000a3', 'Baru', 'staff', 1)$$) = 1, 'kadep adds staff to their department');
select t.refused($$insert into profiles (id, name, role, department_id) values ('00000000-0000-0000-0000-0000000000a3', 'X', 'kadep', 1)$$, 'kadep adds another kadep');
select t.ok(t.affected('update profiles set role = ''kadiv'', department_id = null where id = auth.uid()') = 0, 'kadep cannot promote themself');
select t.ok(t.affected($$insert into holidays (date, name) values ('2026-12-25', 'Natal')$$) = 1, 'kadep adds an office holiday');
select t.ok(t.affected($$insert into absences (person, start_date, end_date, kind) values ('00000000-0000-0000-0000-0000000000a1', app.today() - 3, app.today() - 2, 'sakit')$$) = 1, 'kadep records sick leave for their staff');
select t.refused($$insert into absences (person, start_date, end_date, kind) values ('00000000-0000-0000-0000-0000000000b1', app.today(), app.today(), 'izin')$$, 'kadep records leave for department B staff');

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
select t.refused($$update task_updates set note = 'Diganti' where task_id = 1$$, 'staff rewrites an update they already sent');
select t.ok(t.affected($$insert into task_updates (task_id, note, progress, status) values (1, 'Revisi', 60, 'Dikerjakan')$$) = 1, 'a second update the same day');
select t.ok((select array_agg(note order by id) = array['Mulai kerja', 'Revisi'] from task_updates where task_id = 1) and (select progress = 60 from tasks where id = 1), 'both updates stay, the task follows the newest');
select t.ok(t.n('select * from public.directory()') = 7, 'staff sees the office directory (names only)');
select t.ok(t.n($$select * from public.directory() where gender = 'l'$$) = 7, 'directory includes gender (defaults to l)');
select public.set_my_look('pria-kacamata');
select t.ok(t.n($$select * from public.directory() where look is not null$$) = 1
  and t.n($$select * from public.directory() where look = 'pria-kacamata' and id = '00000000-0000-0000-0000-0000000000a1'$$) = 1, 'staff picks their own look; nobody else''s changes');
select t.refused($$select public.set_my_look('alien')$$, 'unknown look template');
select t.refused($$update profiles set look = 'pria-botak' where id = '00000000-0000-0000-0000-0000000000a1'$$, 'staff edits their profile row directly');
select t.ok(t.affected($$insert into task_updates (task_id, note, progress, status) values (4, 'Beres', 50, 'Selesai')$$) = 1, 'staff marks a task done');
select t.ok((select progress = 100 and status = 'Selesai' from tasks where id = 4), 'done means 100%');
select t.refused($$insert into task_updates (task_id, note, progress, status) values (2, 'X', 10, 'Dikerjakan')$$, 'staff reports on someone else''s task');
select t.refused($$insert into task_updates (task_id, date, note, progress, status) values (1, app.today() - 1, 'X', 10, 'Dikerjakan')$$, 'staff back-dates an update');
select t.refused($$insert into task_updates (task_id, note, progress, status, created_at) values (1, 'X', 10, 'Dikerjakan', now() - interval '5 hours')$$, 'staff picks the time of an update');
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
select t.ok(t.affected($$insert into storage.objects (bucket_id, name) values ('lampiran', '1/r1/laporan.pdf')$$) = 1, 'staff uploads a file to their task folder');
select t.refused($$insert into storage.objects (bucket_id, name) values ('lampiran', '2/r1/x.pdf')$$, 'staff uploads into someone else''s task folder');
select t.refused($$insert into storage.objects (bucket_id, name) values ('lampiran', 'lepas/x.pdf')$$, 'staff uploads outside any task folder');
select t.ok(t.affected($$update storage.objects set name = '1/r1/ganti.pdf'$$) = 0, 'staff cannot overwrite or rename a file');
select t.ok(t.affected($$insert into task_links (task_id, title, file_path, size) values (1, 'laporan.pdf', '1/r1/laporan.pdf', 1000)$$) = 1, 'staff lists the file on their task');
select t.refused($$insert into task_links (task_id, title, file_path, size) values (1, 'x.pdf', '2/r1/x.pdf', 10)$$, 'a file row pointing into another task''s folder');
select t.refused($$insert into task_links (task_id, title, url, file_path, size) values (1, 'x', 'https://x.com', '1/r1/x.pdf', 10)$$, 'a row that is both link and file');
select t.refused($$insert into task_links (task_id, title, file_path, size) values (1, 'besar.pdf', '1/r1/besar.pdf', 20000000)$$, 'a file over 10 MB');
select t.ok(t.n('select * from holidays') = 1, 'staff reads the holiday list');
select t.refused($$insert into holidays (date, name) values ('2026-12-26', 'Libur palsu')$$, 'staff adds a holiday');
select t.ok(t.affected('delete from holidays') = 0, 'staff cannot remove a holiday');
select t.ok(t.affected($$insert into absences (start_date, end_date, kind, note) values (app.today(), app.today() + 1, 'izin', 'Urusan keluarga')$$) = 1, 'staff requests their own leave');
select t.refused($$insert into absences (person, start_date, end_date, kind) values ('00000000-0000-0000-0000-0000000000a2', app.today(), app.today(), 'izin')$$, 'staff records leave for a colleague');
select t.refused($$insert into absences (start_date, end_date, kind, added_by) values (app.today(), app.today(), 'izin', '00000000-0000-0000-0000-00000000000a')$$, 'staff records leave in the kadep''s name');
select t.refused($$insert into absences (start_date, end_date, kind) values (app.today(), app.today() - 1, 'izin')$$, 'leave ending before it starts');
select t.refused($$insert into absences (start_date, end_date, kind) values (app.today(), app.today() + 90, 'cuti')$$, 'leave longer than 60 days');
select t.refused($$insert into absences (start_date, end_date, kind) values (app.today(), app.today(), 'bolos')$$, 'unknown leave type');
select t.refused($$update absences set kind = 'cuti'$$, 'staff edits a leave entry');
select t.ok(t.n('select * from absences') = 2, 'staff sees their leave, incl. the one the kadep recorded');
select t.ok(t.affected($$delete from absences where kind = 'sakit'$$) = 0, 'staff cannot remove leave the kadep recorded');
select t.ok(t.n($$select * from activity_logs where action = 'izin_dicatat'$$) = 1
  and t.n($$select * from activity_logs where action = 'izin_diajukan'$$) = 1, 'recording and requesting leave are logged');
select t.ok((select status = 'diajukan' from absences where kind = 'izin') and (select status = 'disetujui' from absences where kind = 'sakit'),
  'own request waits for approval; the kadep''s entry is approved at once');
select id as reqid from absences where kind = 'izin' \gset
select t.refused(format('select public.decide_absence(%s, true)', :reqid), 'staff approves their own request');
select t.refused($$update absences set status = 'disetujui'$$, 'staff approves by editing the row');
select t.ok(t.affected($$insert into absences (start_date, end_date, kind) values (app.today() + 5, app.today() + 6, 'cuti')$$) = 1
  and t.affected($$delete from absences where kind = 'cuti'$$) = 1, 'staff withdraws a pending request');

-- ------------------------------------------------ staff A2 (same department, other person)
\set who :staffA2
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from daily_reports') = 0, 'staff cannot read a colleague''s report');
select t.ok(t.n('select * from task_updates') = 0, 'staff cannot read a colleague''s progress');
select t.ok(t.n('select * from activity_logs where subject <> auth.uid()') = 0, 'staff cannot read a colleague''s activity');
select t.ok(t.n('select * from task_links') = 0, 'staff cannot read a colleague''s links');
select t.ok(t.n($$select * from storage.objects$$) = 0 and t.affected('delete from storage.objects') = 0, 'staff cannot read or remove a colleague''s files');
select t.ok(t.n('select * from absences') = 0, 'staff cannot read a colleague''s leave');

-- ------------------------------------------------ kadep B (other department)
\set who :kadepB
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from daily_reports') = 0, 'kadep B cannot read department A reports');
select t.ok(t.n('select * from task_updates') = 0, 'kadep B cannot read department A progress');
select t.ok(t.n('select * from task_links') = 0 and t.affected('delete from task_links') = 0, 'kadep B cannot read or remove department A links');
select t.ok(t.n($$select * from storage.objects$$) = 0 and t.affected('delete from storage.objects') = 0, 'kadep B cannot read or remove department A files');
select t.ok(t.n('select * from profiles') = 2, 'kadep B sees only their own department');
select t.ok(t.n('select * from absences') = 0 and t.affected('delete from absences') = 0, 'kadep B cannot read or remove department A leave');
select t.refused(format('select public.decide_absence(%s, true)', :reqid), 'kadep B approves a department A request');
select t.ok(t.affected($$delete from holidays where date = '2026-12-25'$$) = 1, 'any kadep may remove an office holiday');
select t.ok(t.n($$select * from activity_logs where action = 'libur_dihapus'$$) = 1, 'removing a holiday is logged');
select t.refused($$insert into ai_jobs (kind, target, period_start, period_end) values ('rekap_anggota', '00000000-0000-0000-0000-0000000000a1', app.today() - 7, app.today())$$, 'kadep B asks a recap of department A staff');
-- Report id 1 belongs to staff A1; pointing a job for B1 at it would leak it through the AI result.
select t.refused($$insert into ai_jobs (kind, target, report_id) values ('rapikan_laporan', '00000000-0000-0000-0000-0000000000b1', 1)$$, 'kadep B smuggles a department A report into a job');

-- ------------------------------------------------ kadep A again: reads their staff, deactivates one
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from daily_reports') = 1, 'kadep reads their staff''s report');
select t.ok(t.n('select * from task_updates') = 4, 'kadep reads their staff''s progress (incl. a side task)');
select t.ok(t.n('select * from task_links') = 2, 'kadep sees their staff''s links and files');
select t.ok(t.affected($$insert into task_links (task_id, title, url) values (1, 'Catatan kadep', 'http://intranet/doc')$$) = 1, 'kadep attaches a link to their staff''s task');
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
set role authenticated;
select t.ok(t.n($$select * from task_links where title = 'Catatan kadep'$$) = 1, 'staff reads what their kadep attached to their task');
select t.ok(t.affected($$delete from task_links where title = 'Catatan kadep'$$) = 0, 'staff cannot remove their kadep''s attachment');
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.affected($$delete from task_links where title = 'Laporan AP'$$) = 1, 'kadep removes a staff link');
-- comments on a progress update
select id as upd from task_updates where task_id = 1 order by id limit 1 \gset
select t.ok(t.affected(format('insert into update_comments (update_id, body) values (%s, ''Tolong lengkapi datanya'')', :upd)) = 1, 'kadep comments on their staff''s update');
select t.refused(format('insert into update_comments (update_id, body) values (%s, ''  '')', :upd), 'an empty comment');
select t.refused($$update update_comments set body = 'diubah'$$, 'editing a comment');
reset role; set request.jwt.claim.sub = :'staffA1'; set role authenticated;
select t.ok(t.n('select * from update_comments') = 1, 'staff reads the comment on their update');
select t.ok(t.affected(format('insert into update_comments (update_id, body) values (%s, ''Siap Bu'')', :upd)) = 1, 'staff replies on their own update');
select t.refused(format('insert into update_comments (update_id, body, author) values (%s, ''Palsu'', %L)', :upd, :'kadepA'), 'staff comments in their kadep''s name');
select t.ok(t.affected($$delete from update_comments where body = 'Tolong lengkapi datanya'$$) = 0, 'staff cannot remove their kadep''s comment');
reset role; set request.jwt.claim.sub = :'staffA2'; set role authenticated;
select t.ok(t.n('select * from update_comments') = 0, 'staff cannot read comments on a colleague''s update');
select t.refused(format('insert into update_comments (update_id, body) values (%s, ''X'')', :upd), 'staff comments on a colleague''s update');
reset role; set request.jwt.claim.sub = :'kadepB'; set role authenticated;
select t.ok(t.n('select * from update_comments') = 0, 'kadep B cannot read department A comments');
select t.refused(format('insert into update_comments (update_id, body) values (%s, ''X'')', :upd), 'kadep B comments in department A');
reset role; set request.jwt.claim.sub = :'kadiv'; set role authenticated;
select t.ok(t.affected(format('insert into update_comments (update_id, body) values (%s, ''Bagus'')', :upd)) = 1, 'kadiv comments anywhere');
select t.ok(t.n('select * from update_comments') = 3, 'kadiv reads the whole thread');
reset role; set request.jwt.claim.sub = :'kadepA'; set role authenticated;
select t.ok(t.affected($$delete from update_comments where body = 'Tolong lengkapi datanya'$$) = 1, 'kadep removes their own comment');
select t.ok(t.affected('delete from update_comments') = 0, 'kadep cannot remove other people''s comments');
select t.ok(t.n($$select * from activity_logs where action = 'komentar_ditambah'$$) = 3
  and t.n($$select * from activity_logs where action = 'komentar_dihapus'$$) = 1, 'comments are logged');
select t.ok(t.n($$select * from activity_logs where action = 'lampiran_dihapus'$$) = 1, 'removing a link is logged');
select t.ok(t.n($$select * from storage.objects$$) = 1, 'kadep can download their staff''s file');
select t.ok(t.affected($$delete from storage.objects where name = '1/r1/laporan.pdf'$$) = 1, 'kadep removes a staff file');
select t.ok(t.affected($$insert into ai_jobs (kind, target, period_start, period_end) values ('rekap_anggota', '00000000-0000-0000-0000-0000000000a1', app.today() - 7, app.today())$$) = 1, 'kadep asks a recap of their staff');
select public.decide_absence(:reqid, true);
select t.ok((select status = 'disetujui' and decided_by = auth.uid() from absences where id = :reqid), 'kadep approves their staff''s request');
select t.refused(format('select public.decide_absence(%s, false)', :reqid), 'deciding an already decided request');
select t.ok(t.n($$select * from activity_logs where action = 'izin_disetujui'$$) = 1, 'approving leave is logged');
select t.ok(t.affected($$insert into absences (start_date, end_date, kind) values (app.today(), app.today(), 'dinas')$$) = 1, 'kadep requests their own leave');
select t.ok((select status = 'diajukan' from absences where kind = 'dinas'), 'a kadep''s own request waits for the kadiv');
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
select t.ok(t.affected($$insert into storage.objects (bucket_id, name) values ('sampul', 'laporan')$$) = 1, 'kadiv stores the report cover');
select t.refused($$insert into storage.objects (bucket_id, name) values ('sampul', 'lain.jpg')$$, 'a cover under another name');
select t.ok(t.affected($$update storage.objects set owner_id = auth.uid()::text where bucket_id = 'sampul'$$) = 1, 'kadiv replaces the report cover');
select public.decide_absence((select id from absences where kind = 'dinas'), false);
select t.ok((select status = 'ditolak' from absences where kind = 'dinas'), 'kadiv decides a kadep''s request');
select t.ok(t.affected($$insert into absences (start_date, end_date, kind) values (app.today(), app.today(), 'cuti')$$) = 1, 'kadiv records their own leave');
select t.ok((select status = 'disetujui' from absences where kind = 'cuti'), 'the kadiv''s own leave needs no approval');
select t.ok(t.n('select * from tasks') = 6, 'kadiv sees every task (incl. a side task)');
select t.refused('update tasks set due = due + 1 where id = 3', 'not even the kadiv moves a deadline that is already set');
select t.ok(t.affected($$update tasks set due = app.today() + 30 where title = 'Bantu pasang printer' and due is null$$) = 1, 'a leader gives a side task its first deadline');
select t.refused($$update tasks set due = null where title = 'Bantu pasang printer'$$, 'clearing a deadline');
select t.ok(t.n($$select * from activity_logs where action in ('tenggat_diubah', 'status_diubah', 'tugas_dibuat', 'anggota_ditambah', 'anggota_dinonaktifkan', 'ai_diminta')$$) >= 6, 'deadline, status, task, member and AI events are logged');

-- ------------------------------------------------ targets & checkpoints (PRD §12.3)
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.refused('update tasks set start_date = start_date - 3 where id = 1', 'kadep moves the start date of a task with a deadline');
select t.ok(t.n($$select * from activity_logs where action = 'tenggat_diubah'$$) = 1, 'the first deadline of a side task is logged');
select t.refused($$insert into tasks (title, assignee, start_date, due) values ('X', '00000000-0000-0000-0000-0000000000a1', app.today() + 1, app.today())$$, 'start date after the deadline');
select t.ok(t.affected($$insert into targets (title, period, start_date, end_date, department_id) values ('Digitalisasi arsip', 'tahun', '2027-01-01', '2027-12-31', 1)$$) = 1, 'kadep sets a target for their department');
select t.refused($$insert into targets (title, period, start_date, end_date, department_id) values ('X', 'bulan', '2027-01-01', '2027-01-31', 2)$$, 'kadep sets a target for department B');
select t.refused($$insert into targets (title, period, start_date, end_date) values ('X', 'tahun', '2027-01-01', '2027-12-31')$$, 'kadep sets a division-wide target');
select t.refused($$insert into targets (title, period, start_date, end_date, department_id) values ('X', 'tahun', '2027-12-31', '2027-01-01', 1)$$, 'target ending before it starts');
select id as tgt from targets \gset
select t.refused($$update profiles set department_id = 2 where id = '00000000-0000-0000-0000-0000000000a1'$$, 'kadep moves their staff to department B');
select t.ok(t.affected(format('update tasks set target_id = %s where id = 1', :tgt)) = 1, 'kadep links their staff''s task to the target');
select t.ok(t.affected($$insert into checkpoints (task_id, title, due) values (1, 'Gedung A', app.today() + 1), (1, 'Gedung B', app.today() + 3)$$) = 2, 'kadep adds checkpoints to their staff''s task');
select t.ok((select progress = 0 from tasks where id = 1), 'a task with checkpoints takes its progress from them');
select id as cp1 from checkpoints where title = 'Gedung A' \gset

\set who :kadepB
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from target_tasks()') = 0, 'kadep B cannot see sub tasks of a department A target');
select t.ok(t.n('select * from targets') = 0 and t.affected('delete from targets') = 0, 'kadep B cannot see or remove department A targets');
select t.refused(format('update tasks set target_id = %s where id = 2', :tgt), 'kadep B links a task to a department A target');
select t.ok(t.n('select * from checkpoints') = 0, 'kadep B cannot see department A checkpoints');
select t.refused($$insert into checkpoints (task_id, title, due) values (1, 'X', app.today())$$, 'kadep B adds a checkpoint to department A work');
select t.refused(format('select public.tick_checkpoint(%s, true)', :cp1), 'kadep B ticks a department A checkpoint');

\set who :staffA1
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from targets') = 1, 'staff sees their department''s target');

\set who :staffA2
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
-- (deactivated above: first nothing, then active again)
select t.ok(t.n('select * from target_tasks()') = 0, 'a deactivated account sees no sub tasks');
reset role; update profiles set active = true where id = :'staffA2'; set role authenticated;
select t.ok((select count(*) = 1 and bool_and(title is not null and assignee = '00000000-0000-0000-0000-0000000000a1') from target_tasks()), 'staff sees a colleague''s sub task under their department''s target');
select t.ok(t.n('select * from tasks where id = 1') = 0 and t.n('select * from task_updates where task_id = 1') = 0 and t.n('select * from checkpoints where task_id = 1') = 0, 'the task itself, its updates and checkpoints stay closed to the colleague');

\set who :staffA1
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.refused($$insert into checkpoints (task_id, title, due) values (1, 'X', app.today())$$, 'staff adds a checkpoint to an assigned task');
select t.ok(t.affected($$insert into checkpoints (task_id, title, due) select id, 'Kabel', app.today() from tasks where title = 'Bantu pasang printer'$$) = 1, 'staff adds a checkpoint to their own side task');
select t.refused($$update checkpoints set done_at = now()$$, 'staff ticks by editing the row');
select public.tick_checkpoint(:cp1, true);
select t.ok((select progress = 50 and status = 'Dikerjakan' from tasks where id = 1), 'ticking 1 of 2 checkpoints = 50%');
select t.ok(t.affected($$insert into task_updates (task_id, note, progress, status) values (1, 'Hampir', 90, 'Dikerjakan')$$) = 1
  and (select progress = 50 from tasks where id = 1), 'a progress update cannot override the checkpoint count');
select public.tick_checkpoint((select id from checkpoints where title = 'Gedung B'), true);
select t.ok((select progress = 100 and status = 'Selesai' from tasks where id = 1), 'all checkpoints ticked = done');
select t.ok(t.affected($$insert into task_updates (task_id, note, progress, status) values (1, 'Susulan', 100, 'Selesai')$$) = 1
  and (select progress = 100 and status = 'Selesai' from tasks where id = 1), 'an update on a finished task keeps it done');
select public.tick_checkpoint(:cp1, false);
select t.ok((select progress = 50 and status = 'Dikerjakan' from tasks where id = 1), 'unticking reopens the task');
select t.ok(t.affected('delete from checkpoints where task_id = 1') = 0, 'staff cannot remove checkpoints of an assigned task');
select t.ok(t.n($$select * from activity_logs where action = 'checkpoint_selesai'$$) = 2
  and t.n($$select * from activity_logs where action = 'checkpoint_dibatalkan'$$) = 1, 'ticking and unticking are logged');

\set who :kadiv
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.affected($$insert into targets (title, period, start_date, end_date) values ('Target divisi', 'tahun', '2027-01-01', '2027-12-31')$$) = 1, 'kadiv sets a division-wide target');
select t.ok(t.n('select * from checkpoints where task_id = 1 and done_at is not null') = 1 and t.affected('delete from checkpoints where done_at is not null') = 0, 'not even the kadiv removes a ticked checkpoint');
select t.ok(t.affected(format('delete from targets where id = %s', :tgt)) = 1, 'kadiv removes a department target');
select t.ok((select target_id is null from tasks where id = 1), 'removing a target keeps its tasks');
update tasks set target_id = (select id from targets where title = 'Target divisi') where id in (1, 2);
select t.ok(t.n('select * from target_tasks() where title is not null') = 2, 'kadiv sees every sub task of a division-wide target');
select t.ok(t.affected($$update profiles set department_id = 2 where id = '00000000-0000-0000-0000-0000000000a1'$$) = 1, 'kadiv moves a member to another department');
select t.ok(t.n($$select * from activity_logs where action = 'anggota_dipindah'$$) = 1, 'moving a member is logged');
update profiles set department_id = 1 where id = '00000000-0000-0000-0000-0000000000a1';

\set who :staffA2
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok((select count(*) = 2 and count(title) = 1 and count(assignee) = 1 from target_tasks()), 'in a division-wide target, another department''s sub task shows only its progress');

-- ------------------------------------------------ acting head: kadep A also leads department 2
\set who :kadiv
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.affected($$update departments set acting_head = '00000000-0000-0000-0000-00000000000a' where id = 2$$) = 1, 'kadiv makes kadep A acting head of department 2');
select t.ok(t.n($$select * from activity_logs where action = 'kadep_sementara_diatur'$$) = 1, 'setting an acting head is logged');

\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from tasks where id = 2') = 1, 'acting head sees department 2 tasks');
select t.ok(t.affected('update tasks set description = description where id = 2') = 1, 'acting head may edit department 2 tasks');
select t.ok(t.affected($$insert into targets (title, period, start_date, end_date, department_id) values ('Infra', 'tahun', '2027-01-01', '2027-12-31', 2)$$) = 1, 'acting head adds a department 2 target');
select t.ok(t.affected($$update profiles set department_id = 2 where id = '00000000-0000-0000-0000-0000000000a1'$$) = 1, 'a kadep moves staff between the departments they lead');
select t.ok(t.affected($$update profiles set department_id = 1 where id = '00000000-0000-0000-0000-0000000000a1'$$) = 1, 'and back');
select t.refused($$update profiles set role = 'kadep' where id = '00000000-0000-0000-0000-0000000000b1'$$, 'acting head promotes a department 2 staff');
select t.ok((select bool_and(title is not null) from target_tasks()), 'acting head sees department 2 sub tasks in full');

\set who :kadepB
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from tasks where id = 1') = 0, 'kadep B still cannot see department 1');
select t.ok(t.affected('update departments set acting_head = null where id = 2') = 0, 'kadep B cannot remove the acting head');

\set who :kadiv
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
update departments set acting_head = null where id = 2;
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from tasks where id = 2') = 0, 'access ends when the acting head is removed');

-- ------------------------------------------------ RKA plans (PRD §12.15)
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.affected($$insert into plans (title, department_id, plan_start, plan_end) values ('Server', 1, '2026-01-01', '2026-03-31'), ('Laptop', 1, null, null)$$) = 2, 'kadep adds plans without assignee or deadline');
select t.refused($$insert into plans (title, department_id) values ('X', 2)$$, 'kadep adds a plan to department B');
select t.refused($$insert into plans (title, department_id, plan_start, plan_end) values ('X', 1, '2026-03-01', '2026-01-01')$$, 'plan ending before it starts');
select t.refused($$insert into plans (title, department_id, plan_start) values ('X', 1, '2026-03-01')$$, 'plan with half a schedule');
select id as plan from plans where title = 'Server' \gset
insert into targets (title, period, start_date, end_date, department_id) values ('Pengadaan', 'tahun', '2026-01-01', '2026-12-31', 1);
insert into plans (title, department_id, target_id) select 'Kabel', 1, id from targets where title = 'Pengadaan';
select t.ok((select count(*) = 1 and bool_and(title = 'Kabel' and progress = 0) from target_tasks() where planned), 'an unstarted plan counts as a 0% sub task of its target');
select t.ok(t.affected(format($$insert into tasks (title, assignee, start_date, due, plan_id) values ('Server', '00000000-0000-0000-0000-0000000000a1', app.today(), app.today() + 60, %1$s), ('Server', '00000000-0000-0000-0000-0000000000a2', app.today(), app.today() + 60, %1$s)$$, :plan)) = 2, 'kadep starts a plan for two people');
select t.ok(t.n(format('select * from target_tasks() where plan_id = %s and not planned', :plan)) = 2, 'the started tasks show up under the plan');

select t.ok(t.affected(format('update tasks set plan_id = %s where id = 1', :plan)) = 1, 'kadep links an existing task to a plan');
update tasks set plan_id = null where id = 1;

\set who :staffA2
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.affected(format('update tasks set plan_id = %s', :plan)) = 0, 'staff cannot link tasks to a plan');
select t.ok(t.n('select * from plans') = 3, 'staff reads the plans of their department');
select t.refused($$insert into plans (title, department_id) values ('X', 1)$$, 'staff adds a plan');
select t.ok(t.affected('delete from plans') = 0, 'staff cannot remove plans');
select t.ok(t.affected($$update plans set title = 'X'$$) = 0, 'staff cannot edit plans');
select t.refused(format($$insert into tasks (title, assignee, plan_id) values ('X', auth.uid(), %s)$$, :plan), 'staff starts a plan as a side task');
select t.ok(t.affected($$insert into tasks (title, assignee) values ('Sampingan biasa', auth.uid())$$) = 1, 'ordinary side tasks still work');

\set who :kadepB
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from plans') = 0 and t.affected('delete from plans') = 0, 'kadep B cannot see or remove department A plans');
select t.ok(t.affected($$update plans set plan_start = '2026-01-01', plan_end = '2026-02-01'$$) = 0, 'kadep B cannot edit department A plans');
select t.refused(format($$insert into tasks (title, assignee, due, plan_id) values ('X', '00000000-0000-0000-0000-0000000000b1', app.today() + 1, %s)$$, :plan), 'kadep B starts a department A plan');
select t.refused(format('update tasks set plan_id = %s where id = 2', :plan), 'kadep B links their task to a department A plan');

\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.affected($$update plans set plan_start = '2026-05-01', plan_end = '2026-06-30' where title = 'Laptop'$$) = 1, 'kadep fills in the schedule of a plan later');
select t.ok(t.affected($$update plans set plan_end = '2026-12-31' where title = 'Laptop'$$) = 0 and t.affected($$update plans set plan_start = null, plan_end = null where title = 'Laptop'$$) = 0, 'a schedule is fixed once set');
select t.refused($$update plans set plan_start = '2026-05-01' where title = 'Kabel'$$, 'filling in half a schedule');
select t.refused($$update plans set department_id = 2 where title = 'Kabel'$$, 'kadep moves a plan to another department');
select t.refused(format('delete from plans where id = %s', :plan), 'kadep removes a plan that has tasks');
select t.refused($$insert into tasks (title, assignee, start_date, due, plan_id) select 'Terlalu awal', '00000000-0000-0000-0000-0000000000a1', plan_start - 1, app.today() + 5, id from plans where title = 'Laptop'$$, 'a task starting before its RKA schedule');
select t.ok(t.affected($$insert into tasks (title, assignee, start_date, due, plan_id) select 'Pas jadwal', '00000000-0000-0000-0000-0000000000a1', plan_start, app.today() + 5, id from plans where title = 'Laptop'$$) = 1, 'a task starting on its RKA schedule');
select t.ok(t.affected($$delete from plans where title = 'Kabel'$$) = 1, 'kadep removes a plan nobody worked on');
select t.ok(t.affected('delete from tasks') = 0, 'kadep cannot delete tasks');
reset role;
select t.ok(t.n($$select * from activity_logs where action = 'rka_tugas_diubah'$$) = 2, 'linking a task to a plan and back is logged');
select t.refused('delete from departments where id = 1', 'removing a department with work under it');
select t.ok(t.n($$select * from activity_logs where action = 'rencana_dibuat'$$) = 3 and t.n($$select * from activity_logs where action = 'rencana_dihapus'$$) = 1
            and t.n($$select * from activity_logs where action = 'rencana_diubah'$$) = 1, 'adding, editing and removing plans is logged');
-- Leave nothing behind for the sub task counts below.
delete from tasks where title in ('Server', 'Sampingan biasa', 'Pas jadwal'); delete from plans; delete from targets where title = 'Pengadaan';

-- ------------------------------------------------ justification for late work
reset role;
-- Past dates only go in without a signed-in user, like in the SQL Editor.
set request.jwt.claim.sub = '';
insert into tasks (title, assignee, created_by, start_date, due) values ('Telat', :'staffA1', :'kadepA', app.today() - 5, app.today() - 1);
insert into checkpoints (task_id, title, due, created_by) select id, 'Telat 1', app.today() - 2, :'kadepA' from tasks where title = 'Telat';
\set who :staffA1
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.refused($$select public.tick_checkpoint((select id from checkpoints where title = 'Telat 1'), true)$$, 'ticking a late checkpoint without a justification');
select t.refused($$insert into justifications (task_id, checkpoint_id, note) select task_id, id, 'x' from checkpoints where title = 'Telat 1'$$, 'a one-letter justification');
select t.refused($$insert into justifications (task_id, note) values (4, 'Belum telat kok')$$, 'justifying work that is not late');
select t.ok(t.affected($$insert into justifications (task_id, checkpoint_id, note) select task_id, id, 'Menunggu barang datang' from checkpoints where title = 'Telat 1'$$) = 1, 'staff justifies their late checkpoint');
select t.refused($$insert into justifications (task_id, checkpoint_id, note) select task_id, id, 'Alasan kedua' from checkpoints where title = 'Telat 1'$$, 'a second justification for the same checkpoint');
select t.refused($$update justifications set note = 'Diganti'$$, 'editing a justification');
select t.refused($$delete from justifications$$, 'deleting a justification');
select t.refused($$select public.tick_checkpoint((select id from checkpoints where title = 'Telat 1'), true)$$, 'finishing a late task through its last checkpoint without a task justification');
select t.ok(t.affected($$insert into justifications (task_id, note) select id, 'Menunggu barang datang' from tasks where title = 'Telat'$$) = 1, 'staff justifies their late task');
select public.tick_checkpoint((select id from checkpoints where title = 'Telat 1'), true);
select t.ok((select status = 'Selesai' from tasks where title = 'Telat'), 'with both justifications the late task is done');
\set who :kadepB
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from justifications') = 0, 'kadep B cannot read department A justifications');
select t.refused($$insert into justifications (task_id, note) select id, 'Bukan urusanku' from tasks where id = 2$$, 'kadep B justifies department A work');
reset role;
select t.ok(t.n($$select * from activity_logs where action = 'justifikasi_ditulis'$$) = 2, 'justifications are logged');
select t.refused($$delete from checkpoints where title = 'Telat 1'$$, 'removing a justified checkpoint');
delete from tasks where title = 'Telat';

-- ------------------------------------------------ justification for an RKA line past its schedule
insert into plans (title, department_id, plan_start, plan_end, created_by) values
  ('RKA lewat', 1, app.today() - 60, app.today() - 1, :'kadepA'), ('RKA jalan', 1, app.today() - 60, app.today(), :'kadepA'),
  ('RKA tanpa jadwal', 1, null, null, :'kadepA');
\set who :staffA1
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.refused($$insert into justifications (plan_id, note) select id, 'Vendor mundur' from plans where title = 'RKA lewat'$$, 'staff justifies an RKA line');
\set who :kadepB
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
reset role; select id as lateplan from plans where title = 'RKA lewat' \gset
set role authenticated;
select t.refused(format($$insert into justifications (plan_id, note) values (%s, 'Bukan urusanku')$$, :lateplan), 'kadep B justifies a department A RKA line');
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.refused($$insert into justifications (plan_id, note) select id, 'Belum lewat kok' from plans where title = 'RKA jalan'$$, 'justifying an RKA line on its last day');
select t.refused($$insert into justifications (plan_id, note) select id, 'Belum ada jadwal' from plans where title = 'RKA tanpa jadwal'$$, 'justifying an RKA line without a schedule');
select t.refused(format($$insert into justifications (plan_id, task_id, note) values (%s, 1, 'Dua sekaligus')$$, :lateplan), 'one justification for a line and a task');
select t.refused($$insert into justifications (note) values ('Tidak untuk apa pun')$$, 'a justification for nothing');
select t.ok(t.affected(format($$insert into justifications (plan_id, note) values (%s, 'Vendor mundur')$$, :lateplan)) = 1, 'kadep justifies their late RKA line');
select t.refused(format($$insert into justifications (plan_id, note) values (%s, 'Alasan kedua')$$, :lateplan), 'a second justification for the same RKA line');
select t.refused($$update justifications set note = 'Diganti'$$, 'editing an RKA justification');
select t.refused(format('delete from plans where id = %s', :lateplan), 'removing a justified RKA line');
\set who :staffA1
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from justifications where plan_id is not null') = 1, 'staff reads the justification of their department''s RKA');
\set who :kadepB
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n('select * from justifications') = 0, 'kadep B cannot read department A RKA justifications');
reset role;
select t.ok(t.n($$select * from activity_logs where action = 'justifikasi_rka' and detail->>'judul' = 'RKA lewat'$$) = 1, 'an RKA justification is logged');
delete from justifications where plan_id is not null; delete from plans;

-- ------------------------------------------------ dates that cannot be worked around, and tasks saved in one go
\set who :staffA1
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
insert into tasks (title, assignee, due) values ('Sampingan celah', auth.uid(), null);
select t.refused($$insert into checkpoints (task_id, title, due) select id, 'Kemarin', app.today() - 1 from tasks where title = 'Sampingan celah'$$, 'a checkpoint dated in the past');
insert into checkpoints (task_id, title, due) select id, x, app.today() from tasks, unnest(array['Beres', 'Telat', 'Belum']) x where tasks.title = 'Sampingan celah';
reset role; set request.jwt.claim.sub = ''; update checkpoints set due = app.today() - 1 where title = 'Telat';
set request.jwt.claim.sub = :'who'; set role authenticated;
select t.ok(t.affected($$delete from checkpoints where title = 'Telat'$$) = 0, 'staff cannot remove their overdue checkpoint');
select t.ok(t.affected($$delete from checkpoints where title = 'Belum'$$) = 1, 'staff still removes one that is not due yet');
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.affected($$delete from checkpoints where title = 'Telat'$$) = 0, 'nor can their kadep');
select t.refused($$update tasks set due = app.today() - 1 where title = 'Sampingan celah'$$, 'giving a side task a deadline in the past');
select t.refused($$insert into tasks (title, assignee, start_date, due) values ('Lampau', '00000000-0000-0000-0000-0000000000a1', app.today() - 9, app.today() - 1)$$, 'a new task with a deadline in the past');
select t.ok(t.affected($$update tasks set due = app.today() where title = 'Sampingan celah'$$) = 1, 'a deadline of today is fine');
reset role; set request.jwt.claim.sub = ''; update tasks set start_date = app.today() - 5, due = app.today() - 2 where title = 'Sampingan celah';
set request.jwt.claim.sub = :'who'; set role authenticated;
select t.ok(t.affected($$insert into checkpoints (task_id, title, due) select id, 'Susulan', due from tasks where title = 'Sampingan celah'$$) = 1, 'a late task can still get a checkpoint on its deadline');
select t.ok(t.affected($$update tasks set description = 'x' where title = 'Sampingan celah'$$) = 1, 'a late task can still be edited');

select public.create_tasks(array['00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2']::uuid[], 'Bareng', '', app.today(), app.today() + 5, null,
  jsonb_build_array(jsonb_build_object('title', 'Satu', 'due', app.today() + 1), jsonb_build_object('title', 'Dua', 'due', app.today() + 2)));
select t.ok(t.n($$select * from checkpoints c join tasks k on k.id = c.task_id where k.title = 'Bareng'$$) = 4, 'two people each get the task with both checkpoints');
select t.refused($$select public.create_tasks(array['00000000-0000-0000-0000-0000000000a1']::uuid[], 'Gagal', '', app.today(), app.today() + 5, null, '[{"title": "", "due": "2099-01-01"}]')$$, 'a task with a broken checkpoint');
select t.ok(t.n($$select * from tasks where title = 'Gagal'$$) = 0, 'and nothing of it is saved');
select public.create_tasks(array['00000000-0000-0000-0000-0000000000a1']::uuid[], 'Polos', '', app.today(), app.today() + 5, null, '[]');
select t.ok(t.n($$select * from tasks where title = 'Polos'$$) = 1, 'a task without checkpoints');
select t.refused($$select public.create_tasks(array['00000000-0000-0000-0000-0000000000b1']::uuid[], 'X', '', app.today(), app.today() + 5, null, '[]')$$, 'kadep A creates a task for department B staff');
\set who :staffA1
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.refused($$select public.create_tasks(array[auth.uid()], 'X', '', app.today(), app.today() + 5, null, '[]')$$, 'staff creates a task with a deadline for themself');

-- ------------------------------------------------ a deactivated member
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
update profiles set active = false where id = '00000000-0000-0000-0000-0000000000a1';
select t.ok(t.n($$select * from profiles where not active and id = '00000000-0000-0000-0000-0000000000a1'$$) = 1, 'kadep still sees a deactivated member');
select t.ok(t.n($$select * from tasks where title = 'Polos'$$) = 1, 'and their tasks');
\set who :kadepB
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.n($$select * from profiles where not active and id = '00000000-0000-0000-0000-0000000000a1'$$) = 0, 'another kadep does not');
\set who :kadepA
reset role; set request.jwt.claim.sub = :'who';
set role authenticated;
select t.ok(t.affected($$update profiles set active = true where id = '00000000-0000-0000-0000-0000000000a1'$$) = 1, 'kadep activates them again');

-- ------------------------------------------------ report cover (PRD §12.16)
reset role; set request.jwt.claim.sub = :'kadepA'; set role authenticated;
select t.ok(t.n($$select * from storage.objects where bucket_id = 'sampul'$$) = 1, 'kadep reads the report cover');
select t.ok(t.affected($$delete from storage.objects where bucket_id = 'sampul'$$) = 0, 'kadep cannot remove the cover');
select t.ok(t.affected($$update storage.objects set owner_id = auth.uid()::text where bucket_id = 'sampul'$$) = 0, 'kadep cannot replace the cover');
select t.refused($$insert into storage.objects (bucket_id, name) values ('sampul', 'laporan')$$, 'kadep stores a cover');
reset role; set request.jwt.claim.sub = :'staffA1'; set role authenticated;
select t.ok(t.n($$select * from storage.objects where bucket_id = 'sampul'$$) = 0, 'staff do not see the report cover');
select t.refused($$insert into storage.objects (bucket_id, name) values ('sampul', 'laporan')$$, 'staff store a cover');

-- ------------------------------------------------ anonymous visitor
reset role; set request.jwt.claim.sub = '';
set role anon;
select t.refused('select * from tasks', 'anonymous visitor reads tasks');
select t.refused('select * from profiles', 'anonymous visitor reads people');
select t.refused('select * from public.directory()', 'anonymous visitor reads the directory');
select t.refused('select * from public.target_tasks()', 'anonymous visitor reads sub tasks');
select t.refused('select * from plans', 'anonymous visitor reads plans');
select t.refused($$select public.create_tasks('{}', 'x', '', app.today(), app.today(), null, '[]')$$, 'anonymous visitor creates tasks');
reset role;
\echo 'ALL RLS TESTS PASSED'
