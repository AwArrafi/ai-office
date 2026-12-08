-- AI writing help for staff: the AI suggests better wording for a progress note; the staff member decides.
-- A saved note that used the suggestion is marked, so readers know the wording was AI-assisted.
alter table public.task_updates add column ai_assisted boolean not null default false;
grant update (ai_assisted) on public.task_updates to authenticated;

-- New job kind, so these requests are recorded in ai_jobs like the others.
alter type public.ai_job_kind add value if not exists 'perbaiki_catatan';

notify pgrst, 'reload schema';
