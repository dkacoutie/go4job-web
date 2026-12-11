-- JobRadar, 11/12/2026 : la « candidature prête » (audit du 11/12, section
-- « Le plus qui rendrait JobRadar irrésistible »).
--
-- Pour une offre, JobRadar prépare un e-mail complet (destinataire, objet avec
-- la référence, message adapté au poste, relance à J+7). Le candidat relit et
-- envoie depuis sa propre boîte : rien n'est jamais envoyé en son nom.
--
-- Ajout pur : une table neuve et quatre fonctions. Aucune donnée existante
-- n'est modifiée. La table ne porte AUCUNE clé étrangère vers public.jobs,
-- pour ne jamais gêner la purge nocturne des offres expirées : le titre et
-- l'entreprise sont copiés au moment de la préparation.
--
-- Quota : 1 candidature prête gratuite par semaine (semaine du lundi, heure
-- d'Abidjan). Avec un pass en cours (has_active_pass) : sans limite, plafond
-- de 30 sur 30 jours glissants.
begin;

create table if not exists public.jobradar_ready_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  job_id uuid not null,
  job_title text,
  company_name text,
  recipient_email text,
  recipient_source text,
  reference text,
  subject text not null,
  body text not null,
  followup_body text not null,
  generation_model text not null default 'modele-redige-v1',
  used_pass boolean not null default false,
  status text not null default 'ready',
  sent_at timestamptz,
  followup_due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint jobradar_ready_applications_status_check
    check (status in ('ready', 'sent', 'closed')),
  constraint jobradar_ready_applications_recipient_source_check
    check (recipient_source is null or recipient_source in ('apply_intel', 'description')),
  constraint jobradar_ready_applications_user_job_key unique (user_id, job_id)
);

create index if not exists jobradar_ready_applications_user_created_idx
  on public.jobradar_ready_applications (user_id, created_at desc);

alter table public.jobradar_ready_applications enable row level security;

drop policy if exists jobradar_ready_applications_select_own
  on public.jobradar_ready_applications;
create policy jobradar_ready_applications_select_own
  on public.jobradar_ready_applications
  for select to authenticated
  using (user_id = (select auth.uid()));
-- Pas de politique d'insertion ni de modification : tout passe par les
-- fonctions ci-dessous, qui vérifient le quota et le propriétaire.

revoke all on public.jobradar_ready_applications from anon;
grant select on public.jobradar_ready_applications to authenticated;

comment on table public.jobradar_ready_applications is
  'Candidatures prêtes JobRadar : e-mail préparé pour une offre, relu et envoyé par le candidat depuis sa propre boîte. JobRadar n''envoie rien.';

-- Quota de l'utilisateur connecté.
create or replace function public.jobradar_ready_applications_quota()
returns jsonb
language plpgsql stable security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_week_start timestamptz :=
    date_trunc('week', now() at time zone 'Africa/Abidjan') at time zone 'Africa/Abidjan';
  v_has_pass boolean;
  v_week integer;
  v_30d integer;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  v_has_pass := coalesce(public.has_active_pass(v_uid), false);
  select count(*) into v_week from jobradar_ready_applications
   where user_id = v_uid and created_at >= v_week_start and not used_pass;
  select count(*) into v_30d from jobradar_ready_applications
   where user_id = v_uid and created_at >= now() - interval '30 days';
  return jsonb_build_object(
    'has_pass', v_has_pass,
    'free_per_week', 1,
    'free_left', greatest(1 - v_week, 0),
    'next_free_at', v_week_start + interval '7 days',
    'pass_cap', 30,
    'used_30d', v_30d
  );
end;
$$;

-- Prépare (ou renvoie, si elle existe déjà) la candidature prête d'une offre.
create or replace function public.jobradar_prepare_application(p_job_id uuid)
returns jsonb
language plpgsql volatile security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_row jobradar_ready_applications%rowtype;
  v_quota jsonb;
  v_has_pass boolean;
  v_used_pass boolean := false;
  v_job record;
  v_prof record;
  v_text text;
  v_email text;
  v_email_source text;
  v_ref text;
  v_skills text[];
  v_matched text[];
  v_years integer;
  v_lines text[] := '{}';
  v_intro text;
  v_subject text;
  v_body text;
  v_followup text;
  v_signature text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select * into v_row from jobradar_ready_applications
   where user_id = v_uid and job_id = p_job_id;
  if found then
    return jsonb_build_object('status', 'existing', 'application', to_jsonb(v_row),
                              'quota', public.jobradar_ready_applications_quota());
  end if;

  v_quota := public.jobradar_ready_applications_quota();
  v_has_pass := (v_quota ->> 'has_pass')::boolean;
  if (v_quota ->> 'free_left')::integer > 0 then
    v_used_pass := false;
  elsif v_has_pass and (v_quota ->> 'used_30d')::integer < 30 then
    v_used_pass := true;
  elsif v_has_pass then
    return jsonb_build_object('status', 'pass_cap_reached', 'quota', v_quota);
  else
    return jsonb_build_object('status', 'quota_reached', 'quota', v_quota);
  end if;

  select j.id, j.title, j.company_name, j.location, j.country,
         coalesce(j.description_text, j.official_desc, '') as description,
         s.name as source_name
    into v_job
    from jobs j
    left join job_sources s on s.id = j.job_source_id
   where j.id = p_job_id and j.is_active and not j.is_expired
   limit 1;
  if not found then
    return jsonb_build_object('status', 'job_not_found', 'quota', v_quota);
  end if;

  -- Destinataire : d'abord la détection CapCarrière, sinon la description.
  select i.apply_email into v_email
    from cc_job_apply_intel i
   where i.job_id = p_job_id
     and i.apply_email is not null
     and coalesce(i.email_reliability, '') not in
         ('noreply', 'bounced', 'invalid', 'support_only', 'accommodation_only')
     and coalesce(i.status, '') not in ('invalid', 'stale')
   limit 1;
  if v_email is not null then
    v_email_source := 'apply_intel';
  else
    v_text := regexp_replace(v_job.description, '<[^>]+>', ' ', 'g');
    select lower(m[1]) into v_email
      from regexp_matches(v_text,
             '([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})', 'g') as m
     where lower(m[1]) !~ '(no-?reply|ne-?pas-?repondre|example\.|exemple\.|\.png$|\.jpe?g$|sentry|wixpress)'
     limit 1;
    if v_email is not null then
      v_email_source := 'description';
    end if;
  end if;

  -- Référence de l'offre, si l'annonce en donne une.
  select (regexp_match(coalesce(v_job.title, '') || ' ' || v_job.description,
          'r[ée]f(?:[ée]rence)?\.?\s*(?:de l''offre|du poste|offre)?\s*(?:n[°o]\.?)?\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9/_.-]{1,29}[A-Za-z0-9])',
          'i'))[1]
    into v_ref;
  if v_ref is not null and v_ref !~ '[0-9]' then
    v_ref := null; -- un mot sans chiffre n'est pas une référence
  end if;

  select p.full_name, p.headline, p.phone, p.email, p.location,
         coalesce(p.experience_years, p.years_experience) as years,
         coalesce(nullif(p.cv_skills, '{}'), nullif(p.skills, '{}'), '{}') as skills
    into v_prof
    from profiles p
   where p.user_id = v_uid;

  v_years := v_prof.years;
  v_skills := coalesce(v_prof.skills, '{}');
  select coalesce(array_agg(s order by s), '{}') into v_matched
    from (select distinct s from unnest(v_skills) s
           where length(s) between 2 and 40
             and position(lower(s) in lower(v_job.description || ' ' || coalesce(v_job.title, ''))) > 0
           limit 3) x;

  v_subject := 'Candidature au poste de ' || coalesce(nullif(trim(v_job.title), ''), 'votre offre')
               || coalesce(' (réf. ' || v_ref || ')', '');

  v_intro := 'Je vous adresse ma candidature au poste de '
             || coalesce(nullif(trim(v_job.title), ''), 'votre offre')
             || coalesce(' chez ' || nullif(trim(v_job.company_name), ''), '')
             || coalesce(', publié sur ' || nullif(trim(v_job.source_name), ''), '')
             || coalesce(', référence ' || v_ref, '') || '.';
  v_lines := v_lines || v_intro;

  if v_years is not null and v_years > 0 then
    v_lines := v_lines || (
      'J''ai ' || v_years || case when v_years = 1 then ' an' else ' ans' end
      || ' d''expérience'
      || coalesce(' comme ' || nullif(trim(v_prof.headline), ''), '') || '.'
      || case when cardinality(v_matched) > 0
              then ' Votre annonce demande ' || array_to_string(v_matched, ', ')
                   || ', ce que je pratique au quotidien.'
              else '' end)::text;
  elsif cardinality(v_matched) > 0 then
    v_lines := v_lines || ('Votre annonce demande ' || array_to_string(v_matched, ', ')
                           || ', des compétences que j''ai déjà mises en pratique.')::text;
  else
    v_lines := v_lines || 'Les missions décrites dans votre annonce correspondent à ce que je cherche et à ce que je sais faire.'::text;
  end if;

  v_lines := v_lines || 'Mon CV est joint à ce message. Je peux me rendre disponible pour un entretien quand cela vous convient.'::text;

  v_signature := concat_ws(E'\n',
    nullif(trim(v_prof.full_name), ''),
    nullif(trim(v_prof.phone), ''),
    nullif(trim(v_prof.email), ''));

  v_body := 'Madame, Monsieur,' || E'\n\n' || array_to_string(v_lines, E'\n\n')
            || E'\n\n' || 'Je vous prie d''agréer, Madame, Monsieur, mes salutations distinguées.'
            || case when v_signature <> '' then E'\n\n' || v_signature else '' end;

  v_followup := 'Madame, Monsieur,' || E'\n\n'
    || 'Je vous ai adressé il y a une semaine ma candidature au poste de '
    || coalesce(nullif(trim(v_job.title), ''), 'votre offre')
    || coalesce(' (réf. ' || v_ref || ')', '') || '. '
    || 'Je me permets de revenir vers vous pour savoir si elle a pu être étudiée.'
    || E'\n\n' || 'Ce poste m''intéresse toujours et je reste disponible pour un échange, par téléphone ou en personne.'
    || E'\n\n' || 'Bien cordialement,'
    || case when v_signature <> '' then E'\n\n' || v_signature else '' end;

  insert into jobradar_ready_applications(
    user_id, job_id, job_title, company_name, recipient_email, recipient_source,
    reference, subject, body, followup_body, used_pass)
  values (
    v_uid, p_job_id, v_job.title, v_job.company_name, v_email, v_email_source,
    v_ref, v_subject, v_body, v_followup, v_used_pass)
  returning * into v_row;

  return jsonb_build_object('status', 'created', 'application', to_jsonb(v_row),
                            'quota', public.jobradar_ready_applications_quota());
end;
$$;

-- Le candidat indique qu'il a envoyé : la relance devient prête à J+7.
create or replace function public.jobradar_ready_application_mark_sent(p_id uuid)
returns jsonb
language plpgsql volatile security definer
set search_path to 'public'
as $$
declare
  v_row jobradar_ready_applications%rowtype;
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  update jobradar_ready_applications
     set status = 'sent',
         sent_at = coalesce(sent_at, now()),
         followup_due_at = coalesce(followup_due_at, now() + interval '7 days'),
         updated_at = now()
   where id = p_id and user_id = auth.uid()
  returning * into v_row;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  return to_jsonb(v_row);
end;
$$;

-- Le candidat range une candidature (réponse reçue, ou abandon).
create or replace function public.jobradar_ready_application_close(p_id uuid)
returns jsonb
language plpgsql volatile security definer
set search_path to 'public'
as $$
declare
  v_row jobradar_ready_applications%rowtype;
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  update jobradar_ready_applications
     set status = 'closed', updated_at = now()
   where id = p_id and user_id = auth.uid()
  returning * into v_row;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.jobradar_ready_applications_quota() from public, anon;
revoke all on function public.jobradar_prepare_application(uuid) from public, anon;
revoke all on function public.jobradar_ready_application_mark_sent(uuid) from public, anon;
revoke all on function public.jobradar_ready_application_close(uuid) from public, anon;
grant execute on function public.jobradar_ready_applications_quota() to authenticated;
grant execute on function public.jobradar_prepare_application(uuid) to authenticated;
grant execute on function public.jobradar_ready_application_mark_sent(uuid) to authenticated;
grant execute on function public.jobradar_ready_application_close(uuid) to authenticated;

commit;
