-- Parcours Ama : lecture seule des informations utiles pour choisir le bon message.
-- Ne modifie aucune donnee. Executable seulement par le role serveur (service_role).
create or replace function public.jobradar_parcours_candidats()
returns table (
  user_id uuid,
  email text,
  email_normalized text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  full_name text,
  poste text,
  has_alert boolean,
  has_cv boolean,
  telegram_chat_id text,
  telegram_on boolean,
  ready_total int,
  ready_free_week int,
  last_ready_id uuid,
  last_ready_at timestamptz,
  last_ready_title text,
  last_ready_company text,
  last_ready_status text,
  first_free_ready_at timestamptz,
  pass_active boolean,
  pass_ends_at timestamptz,
  last_pass_ended_at timestamptz,
  ever_paid boolean,
  pending_payment_at timestamptz,
  pending_payment_amount int,
  pending_payment_currency text,
  blocked boolean,
  sent_keys text[],
  last_ama_at timestamptz,
  ama_30d int,
  digest_12h boolean,
  digest_7j boolean,
  country_code text
)
language sql
stable
security definer
set search_path = public, auth
as $$
  with base as (
    select u.id, u.email::text as email, lower(btrim(u.email::text)) as en,
           u.created_at, u.last_sign_in_at,
           coalesce(nullif(btrim(p.full_name), ''),
                    u.raw_user_meta_data->>'full_name',
                    u.raw_user_meta_data->>'name',
                    u.raw_user_meta_data->>'prenom') as full_name,
           nullif(btrim(p.jobradar_onboarding->'profile'->>'desiredRole'), '') as poste,
           p.telegram_chat_id, coalesce(p.notif_telegram, false) as telegram_on,
           nullif(upper(btrim(p.country_code)), '') as country_code
    from auth.users u
    left join profiles p on p.user_id = u.id
    where u.email is not null and u.deleted_at is null
  ),
  week as (
    select date_trunc('week', now() at time zone 'Africa/Abidjan') at time zone 'Africa/Abidjan' as start
  )
  select
    b.id, b.email, b.en, b.created_at, b.last_sign_in_at, b.full_name, b.poste,
    exists (select 1 from alerts a where a.user_id = b.id and coalesce(a.is_active, true)),
    exists (select 1 from user_cvs c where c.user_id = b.id) or exists (select 1 from profiles p2 where p2.user_id = b.id and p2.cv_file_path is not null),
    b.telegram_chat_id, b.telegram_on,
    (select count(*)::int from jobradar_ready_applications r where r.user_id = b.id),
    (select count(*)::int from jobradar_ready_applications r, week w where r.user_id = b.id and not r.used_pass and r.created_at >= w.start),
    lr.id, lr.created_at, lr.job_title, lr.company_name, lr.status,
    (select min(r.created_at) from jobradar_ready_applications r where r.user_id = b.id and not r.used_pass),
    ps.ends_at is not null,
    ps.ends_at,
    (select max(s.ends_at) from billing_subscriptions s where s.user_id = b.id and s.activated_at is not null and s.ends_at <= now()),
    exists (select 1 from billing_payments bp where bp.user_id = b.id and lower(bp.status) = 'paid'),
    pp.created_at, pp.amount_minor, pp.currency,
    (b.en like '%@example.com' or b.en like '%@go4jobapp.com'
      or exists (select 1 from email_suppressions es where es.email_normalized = b.en)
      or exists (select 1 from notification_prefs np where np.user_id = b.id and np.unsubscribed_at is not null)
      or exists (select 1 from email_logs el where el.email_normalized = b.en and (el.bounced_at is not null or el.complained_at is not null or el.unsubscribed_at is not null))),
    coalesce((select array_agg(el.email_key) from email_logs el where el.email_normalized = b.en and el.email_key like 'ama\_%' and el.status in ('sent','delivered','opened','clicked','queued')), '{}'),
    (select max(coalesce(el.sent_at, el.created_at)) from email_logs el where el.email_normalized = b.en and el.status in ('sent','delivered','opened','clicked')),
    (select count(*)::int from email_logs el where el.email_normalized = b.en and el.status in ('sent','delivered','opened','clicked') and el.email_key not like 'ama\_bienvenue%' and el.email_key not like 'ama\_paiement%' and el.email_key not like 'ama\_hebdo%' and coalesce(el.sent_at, el.created_at) > now() - interval '30 days'),
    exists (select 1 from notification_logs n where n.user_id = b.id and n.channel = 'job_alert_digest_v2' and n.status = 'sent' and n.created_at > now() - interval '12 hours'),
    exists (select 1 from notification_logs n where n.user_id = b.id and n.channel = 'job_alert_digest_v2' and n.status = 'sent' and n.created_at > now() - interval '7 days'),
    b.country_code
  from base b
  left join lateral (
    select r.id, r.created_at, r.job_title, r.company_name, r.status
    from jobradar_ready_applications r where r.user_id = b.id
    order by r.created_at desc limit 1
  ) lr on true
  left join lateral (
    select s.ends_at from billing_subscriptions s
    where s.user_id = b.id and lower(s.status) = 'active' and s.activated_at is not null and s.ends_at > now()
    order by s.ends_at desc limit 1
  ) ps on true
  left join lateral (
    select bp.created_at, bp.amount_minor, bp.currency from billing_payments bp
    where bp.user_id = b.id and lower(bp.status) in ('pending','ongoing')
      and bp.created_at > now() - interval '3 days'
      and not exists (select 1 from billing_payments x where x.user_id = b.id and lower(x.status) = 'paid' and x.created_at >= bp.created_at)
    order by bp.created_at desc limit 1
  ) pp on true;
$$;

revoke all on function public.jobradar_parcours_candidats() from public, anon, authenticated;
grant execute on function public.jobradar_parcours_candidats() to service_role;

comment on function public.jobradar_parcours_candidats() is
  'Parcours Ama (11/12/2026) : lecture seule, role serveur uniquement. Sert a choisir le message utile pour chaque inscrit. N envoie rien.';
