-- Annonce « les offres JobRadar sont maintenant gratuites » aux inscrits de plus de 30 jours.
-- Accord de Dieudonné le 11/12/2026 (« Oui, lance l'annonce »).
-- Ouvre seulement ama_jobradar_a_change en plus de ama_hebdo ; les autres relances restent fermées.
-- Les plafonds ne changent pas (60 par jour, 30 par passage), un seul message Ama par personne et par 20 h.
-- Pour arrêter : remettre retour_anciens à false et retirer ama_jobradar_a_change de seulement.
begin;

update public.app_settings
set value = value || '{"retour_anciens":true,"seulement":["ama_hebdo","ama_jobradar_a_change"]}'::jsonb
where key = 'jobradar_parcours';

select key, value from public.app_settings where key = 'jobradar_parcours';

commit;
