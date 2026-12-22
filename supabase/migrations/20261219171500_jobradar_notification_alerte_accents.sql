-- Notification « Alerte activée » : accents et texte simple.
do $do$
declare
  d text := pg_get_functiondef('public.notify_alert_activated()'::regprocedure);
begin
  d := replace(d, $q$'Alerte activee'$q$, $q$'Alerte activée'$q$);
  d := replace(d, $q$'Ton alerte "%s" est active. Les prochaines offres importantes apparaitront ici.'$q$,
                  $q$'Ton alerte « %s » est active. Les nouvelles offres qui lui correspondent arriveront par e-mail.'$q$);
  execute d;
end
$do$;

update public.user_notifications
   set title = 'Alerte activée',
       body = replace(replace(body, 'apparaitront ici.', 'arriveront par e-mail.'), 'Les prochaines offres importantes', 'Les nouvelles offres qui lui correspondent')
 where title = 'Alerte activee';
