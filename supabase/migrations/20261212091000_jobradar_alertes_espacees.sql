-- JobRadar : envoyer les alertes e-mail par petits groupes espacés.
--
-- Constat du 12/12/2026 : à 06:30, private.cron_send_job_alert_digest(25)
-- met 25 appels à send_job_alert_digest_v2 dans la file de pg_net. pg_net ne
-- les envoie qu'à la fin de la transaction, donc tous en même temps. 20 appels
-- sont tombés en HTTP 546 (WORKER_RESOURCE_LIMIT) : 10 inscrits sur 29 ont
-- reçu leur alerte. À 07:00, le même problème a fait échouer 2 envois chez
-- Resend (limite de 10 par seconde). Le pg_sleep(3) de la relance ne sert à
-- rien : la file n'est lue qu'après la fin de la transaction.
--
-- Correction, sans frais :
--   * 4 appels par passage pour les alertes, 5 pour la relance ;
--   * un passage toutes les 2 minutes (06:30 à 07:58 pour les alertes,
--     07:00 à 07:08 pour la relance) ;
--   * un journal des tentatives du jour, pour qu'un inscrit déjà essayé ne
--     reprenne pas la place des autres : alertes, 3 essais par jour au plus,
--     10 minutes d'écart ; relance, 1 essai par jour.
-- Capacité : 180 inscrits avec alerte par matin, 25 relances (comme avant).
--
-- Retour arrière : supabase/rollback/rollback_20261212091000_jobradar_alertes_espacees.sql

begin;

create table if not exists private.envoi_tentatives (
  canal text not null,
  user_id uuid not null,
  jour date not null default (now() at time zone 'utc')::date,
  tentatives integer not null default 1,
  derniere timestamptz not null default now(),
  primary key (canal, user_id, jour)
);

create or replace function private.cron_send_job_alert_digest(p_batch integer DEFAULT 4, p_dry_run boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'vault'
AS $function$
declare
  v_secret text;
  v_jwt text;
  r record;
  v_now timestamptz := now();
  v_jour date := (now() at time zone 'utc')::date;
  v_sent int := 0;
  v_eligible int := 0;
  v_starving int := 0;
  v_limite_gratuit constant int := 5;
  v_limite_pass constant int := 30;
  v_cooldown_daily constant interval := interval '20 hours';
  v_cooldown_weekly constant interval := interval '6 days 12 hours';
  v_starving_daily constant interval := interval '48 hours';
  v_starving_weekly constant interval := interval '9 days';
  -- Nouveau : au plus 4 appels par passage, 3 essais par inscrit et par jour,
  -- 10 minutes entre deux essais pour le même inscrit.
  v_batch int := least(greatest(coalesce(p_batch, 4), 1), 25);
  v_essais_max constant int := 3;
  v_ecart constant interval := interval '10 minutes';
begin
  select value into v_secret from private.app_secrets where key = 'CRON_SECRET';
  if v_secret is null or length(v_secret) = 0 then
    if not exists (
      select 1 from public.jobradar_health_events
      where code = 'cron_secret_missing' and created_at > v_now - interval '6 hours'
    ) then
      insert into public.jobradar_health_events(level, code, details)
      values ('critical', 'cron_secret_missing', jsonb_build_object('at', v_now));
    end if;
    raise exception 'CRON_SECRET missing in private.app_secrets';
  end if;

  select decrypted_secret into v_jwt
  from vault.decrypted_secrets where name = 'supabase_service_role_key';
  if v_jwt is null or length(v_jwt) = 0 then
    raise exception 'supabase_service_role_key missing in vault.decrypted_secrets';
  end if;

  for r in
    with abonnes as (
      select
        a.user_id,
        public.has_active_pass(a.user_id) as paye,
        bool_and(coalesce(a.frequency, 'daily') = 'weekly') as tout_weekly,
        (
          select max(n.created_at)
          from public.notification_logs n
          where n.user_id = a.user_id
            and n.channel = 'job_alert_digest_v2'
            and n.status = 'sent'
        ) as dernier_envoi
      from public.alerts a
      where a.is_active
      group by a.user_id
    )
    select
      ab.user_id,
      ab.paye,
      ab.dernier_envoi,
      coalesce(t.tentatives, 0) as tentatives
    from abonnes ab
    left join private.envoi_tentatives t
      on t.canal = 'job_alert_digest' and t.user_id = ab.user_id and t.jour = v_jour
    where (ab.dernier_envoi is null
           or ab.dernier_envoi < v_now - (case when ab.tout_weekly then v_cooldown_weekly else v_cooldown_daily end))
      and coalesce(t.tentatives, 0) < v_essais_max
      and (t.derniere is null or t.derniere < v_now - v_ecart)
    order by coalesce(t.tentatives, 0) asc, ab.dernier_envoi asc nulls first
    limit v_batch
  loop
    if not p_dry_run then
      perform net.http_post(
        url := 'https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/send_job_alert_digest_v2',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', v_secret,
          'Authorization', 'Bearer ' || v_jwt
        ),
        body := jsonb_build_object(
          'dry_run', false,
          'allow_send', true,
          'confirm', 'SEND_JOB_ALERT_DIGEST_V2',
          'user_id', r.user_id,
          'limit', case when r.paye then v_limite_pass else v_limite_gratuit end,
          'trigger', 'cron_job_alert_digest'
        ),
        timeout_milliseconds := 60000
      );
      insert into private.envoi_tentatives (canal, user_id, jour, tentatives, derniere)
      values ('job_alert_digest', r.user_id, v_jour, 1, v_now)
      on conflict (canal, user_id, jour)
      do update set tentatives = private.envoi_tentatives.tentatives + 1, derniere = v_now;
    end if;
    v_sent := v_sent + 1;
  end loop;

  select count(distinct a.user_id) into v_eligible
  from public.alerts a where a.is_active;

  select count(*) into v_starving
  from (
    select
      a.user_id,
      bool_and(coalesce(a.frequency, 'daily') = 'weekly') as tout_weekly
    from public.alerts a
    where a.is_active
    group by a.user_id
    having coalesce((
      select max(n.created_at) from public.notification_logs n
      where n.user_id = a.user_id and n.channel = 'job_alert_digest_v2' and n.status = 'sent'
    ), 'epoch'::timestamptz)
      < v_now - (case when bool_and(coalesce(a.frequency, 'daily') = 'weekly') then v_starving_weekly else v_starving_daily end)
  ) t;

  if v_starving > 0 and not p_dry_run then
    if not exists (
      select 1 from public.jobradar_health_events
      where code = 'job_alert_digest_starving' and created_at > v_now - interval '12 hours'
    ) then
      insert into public.jobradar_health_events(level, code, details)
      values ('warning', 'job_alert_digest_starving',
              jsonb_build_object('starving', v_starving, 'eligible', v_eligible, 'at', v_now));
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'dry_run', p_dry_run,
    'batch', v_batch,
    'enqueued', v_sent,
    'free_tier_limit', v_limite_gratuit,
    'pass_limit', v_limite_pass,
    'subscribers_with_active_alert', v_eligible,
    'without_digest_over_48h', v_starving
  );
end;
$function$;

create or replace function private.cron_send_job_alert_digest_reactivation()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'vault'
AS $function$
declare
  v_secret text;
  v_jwt text;
  v_dry_run boolean := true;
  r record;
  v_jour date := (now() at time zone 'utc')::date;
  -- 5 par passage, 5 passages (07:00 à 07:08) : 25 par jour comme avant.
  v_cap constant int := 5;
  v_cooldown_days constant int := 7;
begin
  select value into v_secret from private.app_secrets where key = 'CRON_SECRET';
  if v_secret is null or length(v_secret) = 0 then
    if not exists (
      select 1 from public.jobradar_health_events
      where code = 'cron_secret_missing' and created_at > now() - interval '6 hours'
    ) then
      insert into public.jobradar_health_events(level, code, details)
      values ('critical', 'cron_secret_missing', jsonb_build_object('at', now()));
    end if;
    raise exception 'CRON_SECRET missing in private.app_secrets';
  end if;

  select decrypted_secret into v_jwt from vault.decrypted_secrets where name = 'supabase_service_role_key';
  if v_jwt is null or length(v_jwt) = 0 then
    if not exists (
      select 1 from public.jobradar_health_events
      where code = 'service_role_key_missing' and created_at > now() - interval '6 hours'
    ) then
      insert into public.jobradar_health_events(level, code, details)
      values ('critical', 'service_role_key_missing', jsonb_build_object('at', now()));
    end if;
    raise exception 'supabase_service_role_key missing in vault.decrypted_secrets';
  end if;

  select coalesce(
    (select value from private.app_secrets where key = 'JOB_ALERT_DIGEST_REACTIVATION_DRY_RUN'),
    'true'
  ) <> 'false'
  into v_dry_run;

  for r in
    select c.user_id, c.email
    from public.jobradar_marketing_reactivation_candidates c
    where c.segment = 'non_paying_without_alert'
      and not exists (
        select 1 from public.notification_logs n
        where n.user_id = c.user_id
          and n.channel = 'job_alert_digest_v2'
          and n.status = 'sent'
          and n.created_at >= now() - (v_cooldown_days || ' days')::interval
      )
      and not exists (
        select 1 from private.envoi_tentatives t
        where t.canal = 'job_alert_reactivation' and t.user_id = c.user_id and t.jour = v_jour
      )
    order by c.registered_at asc
    limit v_cap
  loop
    perform net.http_post(
      url := 'https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/send_job_alert_digest_v2',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', v_secret,
        'Authorization', 'Bearer ' || v_jwt
      ),
      body := jsonb_build_object(
        'dry_run', v_dry_run,
        'allow_send', true,
        'confirm', 'SEND_JOB_ALERT_DIGEST_V2',
        'user_id', r.user_id,
        'trigger', 'cron_reactivation'
      ),
      timeout_milliseconds := 60000
    );
    insert into private.envoi_tentatives (canal, user_id, jour)
    values ('job_alert_reactivation', r.user_id, v_jour)
    on conflict do nothing;
  end loop;
end;
$function$;

-- Passages : alertes toutes les 2 minutes de 06:30 à 07:58, relance de 07:00 à 07:08.
select cron.alter_job(job_id := 62, schedule := '30-58/2 6 * * *',
                      command := 'select private.cron_send_job_alert_digest(4, false);');
select cron.schedule('jobradar_job_alert_digest_suite', '*/2 7 * * *',
                     'select private.cron_send_job_alert_digest(4, false);');
select cron.alter_job(job_id := 35, schedule := '0-8/2 7 * * *');

-- Ménage : le journal des tentatives ne sert que le jour même.
select cron.schedule('jobradar_envoi_tentatives_menage', '50 4 * * *',
                     $$delete from private.envoi_tentatives where jour < (now() at time zone 'utc')::date - 2$$);

commit;
