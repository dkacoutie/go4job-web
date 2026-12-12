-- Une offre retirée après signalement ne revient pas au prochain passage
-- des collecteurs (upsert) ou de l'enrichissement (12/12/2026).
-- Pour la remettre : set local jobradar.liberer = 'on'; puis la mise à jour.
create or replace function public.jobs_garder_signalee()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if old.quality_status = 'signalee' and coalesce(current_setting('jobradar.liberer', true), '') <> 'on' then
    new.quality_status := 'signalee';
    new.is_active := false;
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_garder_signalee on public.jobs;
create trigger jobs_garder_signalee before update on public.jobs
  for each row when (old.quality_status = 'signalee')
  execute function public.jobs_garder_signalee();
