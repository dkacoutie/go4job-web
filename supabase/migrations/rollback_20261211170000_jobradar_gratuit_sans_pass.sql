-- Retour a l'etat d'avant (pass exige pour enregistrer une offre).
begin;

create or replace function public.save_job(p_job_id uuid)
returns table(ok boolean, application_id bigint, status text)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_app_id bigint;
  v_status text;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if not public.has_active_pass(v_user_id) then
    raise exception 'PASS_REQUIRED';
  end if;

  insert into public.applications(user_id, job_id, status)
  values (v_user_id, p_job_id, 'saved')
  on conflict (user_id, job_id)
  do update set status = 'saved'
  returning applications.id, applications.status
  into v_app_id, v_status;

  ok := true;
  application_id := v_app_id;
  status := v_status;
  return next;
end;
$function$;

drop policy if exists applications_insert_own on public.applications;
create policy applications_insert_own on public.applications
  for insert to authenticated
  with check (user_id = (select auth.uid()) and has_active_pass((select auth.uid())));

commit;
