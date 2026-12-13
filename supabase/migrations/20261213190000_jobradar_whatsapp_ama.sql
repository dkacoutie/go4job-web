-- JobRadar : alertes et rappels d'Ama sur WhatsApp, mode gratuit (fenêtre de 24 h).
-- Le candidat écrit le premier (lien depuis son profil, avec un code JR-XXXXXX). Chaque message
-- d'Ama porte un bouton « Recevoir demain » : son appui rouvre la fenêtre gratuite.
-- Envoi par le numéro partagé Silqua Labs, via la passerelle de Nexora (seul détenteur du jeton Meta).
begin;

create table if not exists public.jobradar_whatsapp_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  wa_phone text unique,
  link_code text unique,
  link_code_expires_at timestamptz,
  linked_at timestamptz,
  last_inbound_at timestamptz,
  next_send_at timestamptz,
  last_sent_at timestamptz,
  stopped_at timestamptz,
  profile_nudges smallint not null default 0,
  last_profile_nudge_at timestamptz,
  last_interview_ask_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.jobradar_whatsapp_links is
  'Candidats JobRadar reliés à WhatsApp (numéro Silqua Labs). Un candidat écrit le premier ; STOP arrête tout.';

create table if not exists public.jobradar_whatsapp_events (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete set null,
  wa_phone text,
  direction text not null check (direction in ('in', 'out')),
  kind text not null,
  status text not null,
  wamid text,
  job_ids text[],
  answer text,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists jobradar_whatsapp_events_month_idx
  on public.jobradar_whatsapp_events (created_at) where direction = 'out' and status = 'sent';
create index if not exists jobradar_whatsapp_events_user_idx on public.jobradar_whatsapp_events (user_id, created_at desc);
comment on table public.jobradar_whatsapp_events is
  'Journal WhatsApp JobRadar : envois (quota mensuel), appuis sur les boutons, réponses à la question sur les entretiens.';

-- Clé de la passerelle Nexora : enregistrée une seule fois par Nexora pendant une période ouverte.
create table if not exists public.jobradar_bridge_key (
  id smallint primary key default 1 check (id = 1),
  key text,
  registered_at timestamptz,
  registration_open_until timestamptz
);
insert into public.jobradar_bridge_key (id, registration_open_until)
values (1, now() + interval '3 hours')
on conflict (id) do nothing;

alter table public.jobradar_whatsapp_links enable row level security;
alter table public.jobradar_whatsapp_events enable row level security;
alter table public.jobradar_bridge_key enable row level security;
revoke all on public.jobradar_bridge_key from anon, authenticated;
revoke all on public.jobradar_whatsapp_events from anon, authenticated;
revoke all on public.jobradar_whatsapp_links from anon, authenticated;
grant select on public.jobradar_whatsapp_links to authenticated;
drop policy if exists jobradar_whatsapp_links_own on public.jobradar_whatsapp_links;
create policy jobradar_whatsapp_links_own on public.jobradar_whatsapp_links
  for select to authenticated using (user_id = (select auth.uid()));

insert into public.app_settings (key, value)
values ('jobradar_whatsapp', jsonb_build_object(
  'monthly_cap', 600,               -- envois JobRadar par mois ; le reste des 1 000 gratuits reste à Nexora
  'open_to_candidates', false,      -- tant que l'essai n'est pas validé, seuls les comptes listés peuvent se relier
  'allowed_user_ids', jsonb_build_array('d8069021-87ff-452a-beb3-e5b708378a7e'),
  'business_number', '22595322239'))
on conflict (key) do nothing;

-- Code de liaison pour le profil : JR- suivi de 6 caractères, valable 30 minutes.
create or replace function public.jobradar_whatsapp_link_start()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  conf jsonb;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  if uid is null then
    raise exception 'non connecté';
  end if;
  select value into conf from public.app_settings where key = 'jobradar_whatsapp';
  if not coalesce((conf->>'open_to_candidates')::boolean, false)
     and not coalesce(conf->'allowed_user_ids' ? uid::text, false) then
    raise exception 'pas encore ouvert';
  end if;
  loop
    code := 'JR-';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + (get_byte(gen_random_bytes(1), 0) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.jobradar_whatsapp_links where link_code = code);
  end loop;
  insert into public.jobradar_whatsapp_links (user_id, link_code, link_code_expires_at)
  values (uid, code, now() + interval '30 minutes')
  on conflict (user_id) do update
    set link_code = excluded.link_code, link_code_expires_at = excluded.link_code_expires_at,
        updated_at = now();
  return jsonb_build_object('code', code, 'number', coalesce(conf->>'business_number', '22595322239'),
    'text', 'Bonjour Ama, je veux recevoir mes offres d''emploi JobRadar ici. Code : ' || code);
end;
$$;

create or replace function public.jobradar_whatsapp_unlink()
returns void
language sql
security definer
set search_path = public
as $$
  update public.jobradar_whatsapp_links
     set wa_phone = null, stopped_at = now(), next_send_at = null, link_code = null, updated_at = now()
   where user_id = auth.uid();
$$;

revoke all on function public.jobradar_whatsapp_link_start() from public, anon;
revoke all on function public.jobradar_whatsapp_unlink() from public, anon;
grant execute on function public.jobradar_whatsapp_link_start() to authenticated;
grant execute on function public.jobradar_whatsapp_unlink() to authenticated;

-- Mesure à deux semaines : part des candidats reliés qui touchent « Recevoir demain ».
create or replace view public.jobradar_whatsapp_stats
with (security_invoker = true) as
with l as (select * from public.jobradar_whatsapp_links),
     e as (select * from public.jobradar_whatsapp_events)
select
  (select count(*) from l where l.linked_at is not null) as candidats_relies,
  (select count(*) from l where l.stopped_at is not null) as candidats_stop,
  (select count(distinct e.user_id) from e where e.direction = 'in' and e.kind = 'demain') as candidats_recevoir_demain,
  round(100.0 * (select count(distinct e.user_id) from e where e.direction = 'in' and e.kind = 'demain')
        / nullif((select count(*) from l where l.linked_at is not null), 0), 1) as part_recevoir_demain_pct,
  (select count(*) from e where e.direction = 'out' and e.status = 'sent'
     and e.created_at >= date_trunc('month', now())) as envois_du_mois,
  (select count(*) from e where e.kind = 'entretien' and e.answer = 'oui') as entretiens_oui,
  (select count(*) from e where e.kind = 'entretien' and e.answer = 'non') as entretiens_non;
revoke all on public.jobradar_whatsapp_stats from anon, authenticated;

-- Passage horaire (6 h à 19 h UTC) : la fonction n'envoie qu'entre 7 h et 20 h à l'heure du candidat.
create or replace function private.cron_jobradar_whatsapp()
returns bigint
language sql
security definer
set search_path to 'public', 'private'
as $$
  select net.http_post(
    url := 'https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/jobradar_whatsapp/run',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from private.app_secrets where key = 'CRON_SECRET')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$$;
revoke all on function private.cron_jobradar_whatsapp() from public, anon, authenticated;

select cron.schedule('jobradar_whatsapp_horaire', '7 6-19 * * *', 'select private.cron_jobradar_whatsapp();');

commit;
