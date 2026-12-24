-- 0694 · 24 dic (Seguridad · S-86, REN-1 y REN-4) · Renta: la versión del negocio guarda su hora, y el aviso de la renta no dice siempre «Devuelta».
--   · not_back_at: cuándo dijo el negocio «No me la han devuelto». La del cliente es said_at (0693). Las dos quedan, sea cual sea la primera; el equipo las ve juntas.
--     (review_at es cuándo pasó al equipo, también por silencio: no dice quién habló.)
--   · renta_devuelta también lleva cancelaciones, cobros que no pasaron y la que no volvió: su título es «Tu renta», salvo que el equipo lo haya editado.
-- compatible: el código de antes no lee la columna. Vuelta atrás: volver a crear rentals_panel_vivo_cambia (0693) y drop de la columna. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table rentals add column if not exists not_back_at timestamptz;
-- Las que ya estaban: el negocio lo negó después del cliente (said_denied_at), o lo dijo sin que el cliente hablara (review_at sin said_at).
update rentals set not_back_at = coalesce(said_denied_at, review_at) where not_back_at is null and review_at is not null and (said_denied_at is not null or said_at is null);

drop trigger if exists rentals_panel_vivo_cambia on rentals;
create trigger rentals_panel_vivo_cambia after update on rentals for each row
  when (old.status is distinct from new.status or old.due_on is distinct from new.due_on or old.damage_status is distinct from new.damage_status or old.card_failed is distinct from new.card_failed
     or old.said_at is distinct from new.said_at or old.review_at is distinct from new.review_at or old.not_back_at is distinct from new.not_back_at or old.late_status is distinct from new.late_status
     or old.gap_decided_cents is distinct from new.gap_decided_cents or old.hold_lost_at is distinct from new.hold_lost_at)
  execute function operacion_hija_panel_vivo();

update notif_templates set title = '{"es":"Tu renta","en":"Your rental"}' where key = 'renta_devuelta' and edited_by is null;

select tolatino_privilegios();
commit;
