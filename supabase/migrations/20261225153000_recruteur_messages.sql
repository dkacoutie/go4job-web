-- Messages un par un aux recruteurs (fonction jobradar_recruteur_message).
-- Rien ne part vers un recruteur sans statut « autorise » et empreinte du texte accepté.
create table if not exists public.recruteur_messages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  structure text not null,
  destinataire text not null check (destinataire = lower(destinataire) and destinataire like '%_@_%._%'),
  contenu jsonb not null,
  statut text not null default 'brouillon'
    check (statut in ('brouillon','autorise','envoi_en_cours','envoye','echec','annule')),
  essai_le timestamptz,
  essai_empreinte text,
  essai_message_id text,
  autorise_le timestamptz,
  autorise_note text,
  autorise_empreinte text,
  envoyer_apres timestamptz,
  envoye_le timestamptz,
  message_id text,
  erreur text,
  created_at timestamptz not null default now()
);
alter table public.recruteur_messages enable row level security;
revoke all on public.recruteur_messages from anon, authenticated;
comment on table public.recruteur_messages is
  'Messages un par un aux recruteurs. Lecture et écriture réservées au serveur. Voir la fonction jobradar_recruteur_message.';
