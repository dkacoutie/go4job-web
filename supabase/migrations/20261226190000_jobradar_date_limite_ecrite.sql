-- PAS ENCORE APPLIQUÉE en production (26/12/2026, 20 h 24). Accord de Dieudonné reçu à 20 h 07,
-- écriture refusée par le contrôle de sécurité. Seule la fonction de lecture existe en base,
-- sans la règle « au moins jusqu'au » ; elle n'est branchée à rien.
-- JobRadar : la date limite écrite dans l'annonce compte (26/12/2026)
--
-- Problème : beaucoup de sources ne donnent pas la date limite à part. L'offre
-- recevait alors une date automatique (publication ou lecture + 30 jours), alors
-- que son texte annonçait déjà une date passée (« Date limite : 25 novembre »).
-- On envoyait des candidats vers des offres fermées.
--
-- Ce que fait cette migration, pour toutes les sources et tous les pays :
-- 1. jobradar_date_limite_ecrite(texte, reference) lit la date annoncée pour
--    postuler, en plusieurs langues. Prudence voulue : il faut un libellé clair
--    (« date limite », « deadline », « closing date »…); plusieurs dates : la
--    plus tardive; une date à plus de 60 jours avant la publication est prise
--    pour une faute de frappe et ignorée.
-- 2. Un déclencheur, après la date automatique : la date écrite remplace
--    expires_at seulement si elle est plus proche. Elle n'allonge jamais une offre.
--
-- Retour arrière : rollback/rollback_20261226190000_jobradar_date_limite_ecrite.sql

begin;

create or replace function public.jobradar_date_limite_ecrite(p_texte text, p_ref date)
returns date
language plpgsql
immutable
parallel safe
set search_path to 'pg_catalog', 'pg_temp'
as $fn$
declare
  c_mois constant text := '(janvier|janv|january|jan|enero|janeiro|januar|januari|gennaio'
    '|fevrier|fevr|fev|february|feb|febrero|fevereiro|februar|februari|febbraio'
    '|mars|march|marzo|marco|marz|maerz|maart|mar'
    '|avril|avr|april|apr|abril|aprile'
    '|mai|may|mayo|maio|mei|maggio'
    '|juin|june|jun|junio|junho|juni|giugno'
    '|juillet|juil|july|jul|julio|julho|juli|luglio'
    '|aout|august|aug|agosto|augustus'
    '|septembre|september|septiembre|setembro|settembre|sept|sep'
    '|octobre|october|octubre|outubro|oktober|ottobre|oct|okt'
    '|novembre|november|noviembre|novembro|nov'
    '|decembre|december|diciembre|dezembro|dezember|dicembre|dec|dez)';
  c_libelle constant text :=
    -- français
    '(?:date limite|date butoir|date de cloture|cloture des (?:candidatures|inscriptions|depots)'
    '|(?:candidatures?|candidater|postuler|postulez|dossiers?|cv|lettre de motivation|adresser|adressez|envoyer|envoyez|transmettre|transmettez|deposer|deposez)[^.;0-9]{0,60}(?:avant le|au plus tard le|jusqu.au)'
    -- anglais
    '|application deadline|deadline for (?:application|applying|submission|this role|this position|this job)|deadline(?: date)? ?[:-]|closing date'
    '|(?:applications?|submissions?|opening|post|posting|vacancy|position) (?:will |is scheduled to |to )?closes? on'
    '|apply (?:by|before|no later than|not later than)'
    '|appl(?:y|ication|ications)[^.0-9]{0,60}(?:no later than|not later than|accepted until|until)'
    -- espagnol, portugais, allemand, italien, néerlandais
    '|fecha limite|fecha de cierre|data limite|prazo de candidatura|bewerbungsschluss|bewerbungsfrist|scadenza candidatur[ae]|sluitingsdatum)';
  v_t text;
  v_m text[];
  v_f text;
  v_en boolean;
  v_pos int;
  v_best int;
  v_g text[];
  v_genre int;
  v_j int;
  v_mo int;
  v_a int;
  v_d date;
  v_d2 date;
  v_max date;
  v_ref date := coalesce(p_ref, current_date);
  v_motifs text[];
  i int;
begin
  if p_texte is null or p_texte !~* '(l[iíÍ]mite|butoir|cl[oôÔ]tur|deadline|closing|closes? on|apply|application|candidat|postul|dossier|envoye|adresse|transmet|d[eéÉ]pose|cierre|prazo|bewerbung|scadenza|sluitings)' then
    return null;
  end if;

  v_t := regexp_replace(left(p_texte, 60000), '<[^<>]*>', ' ', 'g');
  v_t := replace(replace(replace(replace(v_t, '&nbsp;', ' '), '&#39;', ''''), '&rsquo;', ''''), '&eacute;', 'é');
  v_t := lower(v_t);
  v_t := translate(v_t, 'àâäáãéèêëîïíìôöóòõûüùúçñ’`' || chr(160), 'aaaaaeeeeiiiiooooouuuucn'' ' || ' ');
  v_t := regexp_replace(v_t, '[*_#\\|~[\]]+', ' ', 'g');
  v_t := regexp_replace(v_t, '\s+', ' ', 'g');
  v_t := replace(v_t, ' :', ':');

  v_motifs := array[
    '\m([0-3]?\d) ?[/.-] ?([01]?\d) ?[/.-] ?(20\d\d|\d\d)(?!\d)',
    '\m(20\d\d)-([01]\d)-([0-3]\d)(?!\d)',
    '\m([0-3]?\d) ?(?:er|st|nd|rd|th|ste|de|e|\.)? ?(?:of |de |do |di )?' || c_mois || '\M\.?,? ?(?:de |of |del )?(20\d\d)?',
    '\m' || c_mois || '\M\.? ?([0-3]?\d)(?!\d)(?:st|nd|rd|th)?,? ?(20\d\d)?'
  ];

  for v_m in select regexp_matches(v_t, '(' || c_libelle || ')(.{0,90})', 'g') loop
    -- « Postulez, contrat jusqu'au 31 mars » : c'est la fin du contrat.
    continue when v_m[1] ~ '\m(cdd|contrat|missions?|a pourvoir|demarrage|remplacement)\M';
    v_f := v_m[2];
    -- « acceptées au moins jusqu'au… » : l'offre peut rester ouverte après.
    continue when v_f ~ '^ ?(at least|au moins)';
    v_en := v_m[1] ~ '(deadline|closing|close|apply|appl)';
    -- Une phrase finie ou un autre champ : la suite ne parle plus de la date limite.
    v_f := regexp_replace(v_f, '(date de (debut|demarrage|prise|parution|publication)|prise de (poste|fonction)|start date|demarrage|entretien|interview|duree du contrat).*$', '');
    v_f := regexp_replace(v_f, '([a-z)]{4,}\. ).*$', '\1');

    v_best := null; v_genre := null;
    for i in 1..4 loop
      v_pos := regexp_instr(v_f, v_motifs[i]);
      if v_pos > 0 and (v_best is null or v_pos < v_best) then
        v_best := v_pos; v_genre := i;
      end if;
    end loop;
    continue when v_genre is null;

    v_g := regexp_match(v_f, v_motifs[v_genre]);
    if v_genre = 1 then
      v_j := v_g[1]::int; v_mo := v_g[2]::int; v_a := v_g[3]::int;
    elsif v_genre = 2 then
      v_a := v_g[1]::int; v_mo := v_g[2]::int; v_j := v_g[3]::int;
    elsif v_genre = 3 then
      v_j := v_g[1]::int; v_a := v_g[3]::int;
    else
      v_j := v_g[2]::int; v_a := v_g[3]::int;
    end if;
    if v_genre in (3, 4) then
      v_f := case when v_genre = 3 then v_g[2] else v_g[1] end;
      v_mo := case
        when v_f ~ '^(jan|ene|gen)' then 1  when v_f ~ '^fe' then 2
        when v_f ~ '^(mar|maer|maar)' then 3 when v_f ~ '^(av|ap|ab)' then 4
        when v_f ~ '^(mai|may|mei|mag)' then 5 when v_f ~ '^(juin|jun|giu)' then 6
        when v_f ~ '^(juil|jul|lug)' then 7 when v_f ~ '^(ao|au|ag)' then 8
        when v_f ~ '^(sep|set)' then 9 when v_f ~ '^(oc|ok|ou|ot)' then 10
        when v_f ~ '^nov' then 11 else 12 end;
    end if;
    if v_a is not null and v_a < 100 then v_a := v_a + 2000; end if;

    v_d := null; v_d2 := null;
    if v_a is null then
      -- Année non écrite : la première qui tombe autour de la publication.
      for i in 0..1 loop
        begin
          v_d2 := make_date(extract(year from v_ref)::int + i, v_mo, v_j);
        exception when others then v_d2 := null;
        end;
        if v_d is null and v_d2 between v_ref - 45 and v_ref + 200 then v_d := v_d2; end if;
      end loop;
    else
      begin
        v_d := make_date(v_a, v_mo, v_j);
      exception when others then v_d := null;
      end;
      -- 05/01 en anglais : mai ou janvier. On garde la date la plus tardive.
      if v_genre = 1 and v_en and v_j <= 12 then
        begin
          v_d2 := make_date(v_a, v_j, v_mo);
        exception when others then v_d2 := null;
        end;
        v_d := greatest(v_d, v_d2);
      elsif v_genre = 1 and v_d is null and v_j <= 12 then
        begin
          v_d := make_date(v_a, v_j, v_mo);
        exception when others then v_d := null;
        end;
      end if;
    end if;

    if v_d between v_ref - 60 and v_ref + 730 then
      v_max := greatest(v_max, v_d);
    end if;
  end loop;

  return v_max;
end;
$fn$;

comment on function public.jobradar_date_limite_ecrite(text, date) is
  'Date limite de candidature écrite dans le texte de l''annonce (plusieurs langues); null si aucune date sûre.';

create or replace function public.jobradar_trg_date_limite_ecrite()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_date date;
  v_fin timestamptz;
begin
  v_date := public.jobradar_date_limite_ecrite(
    coalesce(new.description_text, new.description_html),
    coalesce(new.published_at, new.posted_at, new.created_at, now())::date);
  if v_date is not null then
    -- Fin du jour annoncé.
    v_fin := ((v_date + 1)::timestamp at time zone 'UTC') - interval '1 second';
    if new.expires_at is null or v_fin < new.expires_at then
      new.expires_at := v_fin;
    end if;
    new.is_expired := new.expires_at <= now();
  end if;
  return new;
exception when others then
  -- Lire une date ne doit jamais bloquer la collecte.
  return new;
end;
$fn$;

-- L'ordre est alphabétique : après trg_set_job_expires_at, avant trg_sync_is_expired.
drop trigger if exists trg_set_job_expires_at_texte on public.jobs;
create trigger trg_set_job_expires_at_texte
  before insert or update of description_text, description_html, expires_at, published_at, posted_at, scraped_at, created_at, job_source_id
  on public.jobs
  for each row execute function public.jobradar_trg_date_limite_ecrite();

commit;
