-- Justification for an RKA line that went past its schedule (PRD v2 §12.15), written once by the department's leader.
-- Same table and lock as for tasks and checkpoints. Safe to run again.
alter table public.justifications alter column task_id drop not null;
-- No cascade: a justified line cannot be deleted.
alter table public.justifications add column if not exists plan_id bigint references public.plans;
alter table public.justifications drop constraint if exists justifies_one_thing;
alter table public.justifications add constraint justifies_one_thing
  check (num_nonnulls(task_id, plan_id) = 1 and (plan_id is null or checkpoint_id is null));
create unique index if not exists justifications_plan on public.justifications (plan_id);
grant insert (plan_id) on public.justifications to authenticated;

-- The subquery on plans follows its own rule: only the department and the kadiv see a line.
drop policy if exists "read visible justifications" on public.justifications;
create policy "read visible justifications" on public.justifications for select to authenticated
  using (task_id is not null and app.can_see(app.task_assignee(task_id))
         or exists (select 1 from public.plans p where p.id = justifications.plan_id));
drop policy if exists "leaders justify plans" on public.justifications;
create policy "leaders justify plans" on public.justifications for insert to authenticated
  with check (created_by = auth.uid() and task_id is null
              and exists (select 1 from public.plans p where p.id = justifications.plan_id and (app.my_role() = 'kadiv' or app.leads(p.department_id))));

create or replace function app.check_justification() returns trigger language plpgsql security definer set search_path = '' as $$
declare late boolean;
begin
  if new.plan_id is not null then
    select app.today() > plan_end into late from public.plans where id = new.plan_id;
  elsif new.checkpoint_id is null then
    select app.today() > due into late from public.tasks where id = new.task_id;
  else
    select app.today() > due into late from public.checkpoints where id = new.checkpoint_id and task_id = new.task_id;
  end if;
  if late is not true then raise exception 'Justifikasi hanya untuk pekerjaan yang lewat tanggalnya.'; end if;
  if new.plan_id is not null then
    perform app.log('justifikasi_rka', 'plan', new.plan_id, null,
                    jsonb_build_object('alasan', new.note, 'judul', (select title from public.plans where id = new.plan_id)));
  else
    perform app.log('justifikasi_ditulis', 'task', new.task_id, app.task_assignee(new.task_id),
                    jsonb_build_object('alasan', new.note, 'checkpoint', (select title from public.checkpoints where id = new.checkpoint_id)));
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
