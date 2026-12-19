-- 0494 · 19 dic · Servicios de Auto por subcategoría, mandato C-2a: cotizar un trabajo a hasta 3 talleres y preguntar por una pieza (plan C-2a §1-§8).
-- Un solo motor (service_requests + request_targets, lib/solicitudes.ts); esta migración deja la base lista para los dos flujos de Auto:
--   · Modo nuevo «pz» (preguntar por una pieza), solo de Auto, con número de prefijo propio «Z-» (P- pre-estimado, Q- presupuesto, E- urgencia).
--     Su plazo para responder es sol_pz_h y lo que vale el precio de la respuesta, sol_pz_vale_h (las pone el servidor al pedir y al responder).
--   · Lugar: una cotización («pq») o una pieza («pz») de Auto «va al taller»: no lleva casa, dirección ni punto de la persona. La regla del lugar
--     (service_requests_lugar_chk, 0488) las admite sin casa, y service_requests_auto_al_taller_chk lo exige: home_id, address_text, address_ref,
--     address_geom y tow_dest vacíos. Un presupuesto de Hogar sigue necesitando su casa (sin cambio).
--   · La respuesta de una pieza (request_targets): estados nuevos «ten» (la tengo) y «con» (la consigo en N días); «no» ya existía. La forma de
--     reply la revisa la base (request_targets_forma): con «ten» y «con», precio exacto en centavos (entero > 0 y ≤ 5 000 000), condición nueva |
--     usada | recon y garantía en días (entero 0-3650); «con» lleva sus días (entero 1-60) y «ten» no; «no» no lleva precio; la nota, hasta 300
--     caracteres. En una pieza no caben «rng» ni «see»; fuera de una pieza no caben «ten» ni «con». La misma regla, en TypeScript, para el servidor y
--     las pantallas: apps/web/lib/solicitudes-comun.ts.
--   · Configuración (Hogar y Auto): sol_pq_n (a cuántos negocios va, 1-3: la base no deja más de 3), sol_pq_abiertas, sol_pq_dia, sol_pq_max_neg,
--     sol_pz_h, sol_pz_vale_h y los dos interruptores globales sol_pq_auto y sol_pz (0/1, como ficha_nueva_pro: el interruptor que guarda
--     Configuración es una llave entera 0/1 con su límite en la base).
--   · Avisos de la pieza, con la forma de biz_pq / pq_resp / pq_cerrado: biz_pz (al negocio), pz_resp (a la persona) y pz_cerrado (al negocio).
--   · La lista «Respondidas» del panel (cursor por answered_at, id) sale de las filas de destino de ese negocio: su índice. request_targets no es
--     tabla grande (guardianes/run.mjs TABLAS_GRANDES): va aquí, dentro de la transacción.
--   · La cola del equipo (Super Admin › Colas › Cotizaciones, cursor por created_at, id): su índice parcial sobre las cotizaciones y piezas.
--     service_requests tampoco es tabla grande: va aquí, dentro de la transacción.
--   · La clave de doble toque (form->>'clave') pasa a ser única por persona en la 0495 (índice concurrente en su propio archivo). Para que ese índice
--     no falle a ciegas, aquí se apartan las repetidas viejas: de cada (persona, clave) con más de una solicitud conserva su clave la viva (enviada
--     o respondida) y, entre iguales, la primera; las demás la guardan como «clave_rep» (la misma clave, fuera del alcance del índice). Nada se borra. En la base local no hay ninguna; la app
--     que sirve ya devuelve la existente antes de crear otra, así que en el sandbox solo podría haberlas por dos toques simultáneos.
--
-- compatible: solo amplía. Los checks nuevos admiten todo lo que inserta la app anterior (P-/Q-/E- con su modo; Hogar con casa; los pre-estimados y
-- urgencias de Auto como hoy); el disparador solo niega «ten» y «con» (que la app anterior no escribe) y la forma de una pieza; las llaves, los
-- avisos y los índices son nuevos y la app anterior no los lee. Las claves repetidas apartadas no las vuelve a buscar nadie (la app anterior busca
-- la clave de la solicitud que está mandando, que es nueva). Mientras no haya piezas («pz») vivas, la app anterior sirve igual. Con piezas vivas,
-- la app anterior no las vence ni las muestra en el panel: antes de volver a ella, una orden aparte las cierra sin borrar nada (service_requests y
-- sus request_targets vivos de mode 'pz' a 'expired'), y la persona las ve vencidas.
-- Vuelta atrás: los checks ampliados (mode, number, pz_chk, lugar_chk, auto_al_taller_chk y los estados de request_targets) se quedan: solo
-- amplían y la app anterior los cumple. Restaurar los de antes solo se puede sin filas «pz», sin destinos «ten»/«con» y sin cotizaciones de Auto
-- vivas; nada se borra para lograrlo. Lo nuevo que sí se quita: drop trigger request_targets_forma, drop function request_targets_forma y
-- pieza_entero, drop index request_targets_respondidas_idx y service_requests_cola_cot_idx; las llaves y los avisos pueden quedarse (nadie más los
-- lee). Las claves apartadas («clave_rep») se quedan.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ service_requests: el modo «pz» y su número ════════════════════
alter table service_requests drop constraint if exists service_requests_mode_check;
alter table service_requests add constraint service_requests_mode_check check (mode in ('pre', 'pq', 'em', 'pz'));
alter table service_requests drop constraint if exists service_requests_number_check;
alter table service_requests add constraint service_requests_number_check check (number ~ '^[PQEZ]-\d{1,10}$');
-- Una pieza es solo de Auto y su número empieza con Z- (y ninguna otra solicitud lo usa).
alter table service_requests drop constraint if exists service_requests_pz_chk;
alter table service_requests add constraint service_requests_pz_chk check ((mode = 'pz') = (number like 'Z-%') and (mode <> 'pz' or rubro = 'auto'));

-- ════════════════════ service_requests: el lugar ════════════════════
-- La regla de la 0488 con una salida más: la cotización y la pieza de Auto van al taller, sin casa ni punto.
alter table service_requests drop constraint if exists service_requests_lugar_chk;
alter table service_requests add constraint service_requests_lugar_chk check (mode = 'pre' or home_id is not null
  or (rubro = 'auto' and (mode in ('pq', 'pz') or address_geom is not null or status not in ('sent', 'answered'))));
-- Y lo exige: ninguna cotización ni pieza de Auto guarda la casa, la dirección, el punto ni un destino de remolque de la persona.
alter table service_requests drop constraint if exists service_requests_auto_al_taller_chk;
alter table service_requests add constraint service_requests_auto_al_taller_chk check (rubro <> 'auto' or mode not in ('pq', 'pz')
  or (home_id is null and address_text is null and address_ref is null and address_geom is null and tow_dest is null));

-- ════════════════════ La clave de doble toque: las repetidas viejas se apartan (para la 0495) ════════════════════
-- Repetible: solo toca las que todavía tienen «clave» y no son la que la conserva (la viva primero; entre iguales, la más vieja). No toca updated_at.
update service_requests s set form = (s.form - 'clave') || jsonb_build_object('clave_rep', s.form->'clave')
  from (select id, row_number() over (partition by user_id, form->>'clave' order by (status in ('sent', 'answered')) desc, created_at, id) as n
          from service_requests where form ? 'clave') d
 where d.id = s.id and d.n > 1;

-- ════════════════════ request_targets: la respuesta de una pieza ════════════════════
alter table request_targets drop constraint if exists request_targets_status_check;
alter table request_targets add constraint request_targets_status_check check (status in ('sent', 'rng', 'see', 'no', 'ten', 'con', 'expired', 'closed', 'used', 'taken', 'lost', 'cancelled'));

-- Un entero dentro de [lo, hi] (un número JSON sin decimales); cualquier otra cosa, no.
create or replace function pieza_entero(j jsonb, lo numeric, hi numeric) returns boolean language sql immutable as $$
  select case when jsonb_typeof(j) = 'number' then j::numeric = trunc(j::numeric) and j::numeric between lo and hi else false end
$$;

create or replace function request_targets_forma() returns trigger language plpgsql as $$
declare
  m text;
  r jsonb := new.reply;
begin
  select s.mode into m from service_requests s where s.id = new.request_id;
  if m is distinct from 'pz' then
    if new.status in ('ten', 'con') then raise exception 'request_targets: «%» es solo la respuesta de una pieza', new.status using errcode = '23514'; end if;
    return new;
  end if;
  if new.status in ('rng', 'see') then raise exception 'request_targets: una pieza se responde con ten, con o no' using errcode = '23514'; end if;
  if new.status not in ('ten', 'con', 'no') then return new; end if;
  if r is not null and jsonb_typeof(r) <> 'object' then raise exception 'request_targets: la respuesta de una pieza es un objeto' using errcode = '23514'; end if;
  if r is not null and r ? 'nota' and jsonb_typeof(r->'nota') <> 'null' and (jsonb_typeof(r->'nota') <> 'string' or char_length(r->>'nota') > 300) then
    raise exception 'request_targets: la nota de una pieza es un texto de hasta 300' using errcode = '23514';
  end if;
  if new.status = 'no' then
    if r is not null and (r ? 'precio' or r ? 'cond' or r ? 'gar' or r ? 'dias') then raise exception 'request_targets: «no» no lleva precio' using errcode = '23514'; end if;
    return new;
  end if;
  if r is null
     or not pieza_entero(r->'precio', 1, 5000000)
     or coalesce(r->>'cond', '') not in ('nueva', 'usada', 'recon')
     or not pieza_entero(r->'gar', 0, 3650)
     or (new.status = 'con' and not pieza_entero(r->'dias', 1, 60))
     or (new.status = 'ten' and r ? 'dias') then
    raise exception 'request_targets: la respuesta de una pieza lleva precio, condición, garantía y, con «con», los días' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists request_targets_forma on request_targets;
create trigger request_targets_forma before insert or update of status, reply, request_id on request_targets for each row execute function request_targets_forma();

-- La lista «Respondidas» del panel: las filas de destino de un negocio, por cursor (answered_at, id).
create index if not exists request_targets_respondidas_idx on request_targets (business_id, answered_at desc, id desc) where answered_at is not null;

-- La cola del equipo: cotizaciones y piezas, las más nuevas primero, por cursor (created_at, id).
create index if not exists service_requests_cola_cot_idx on service_requests (created_at desc, id desc) where mode in ('pq', 'pz');

-- ════════════════════ Configuración (Hogar y Auto) ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('sol_pq_n', 1, 3, 3, '{"es":"negocios","en":"businesses"}', 'hogar_auto', '{"es":"Cotizar a hasta 3 y piezas · a cuántos negocios va","en":"Quote from up to 3 and parts · how many businesses get it"}',
    '{"es":"Cuántos negocios puede elegir la persona al pedir una cotización o preguntar por una pieza. Nunca más de 3.","en":"How many businesses the person can pick when asking for a quote or a part. Never more than 3."}', true, null, null, 51),
  ('sol_pq_abiertas', 1, 10, 3, '{"es":"abiertas","en":"open"}', 'hogar_auto', '{"es":"Cotizar a hasta 3 y piezas · cuántas abiertas por persona","en":"Quote from up to 3 and parts · how many open per person"}',
    '{"es":"Cuántas cotizaciones o preguntas por una pieza puede tener abiertas una persona a la vez. Al llegar, la pantalla lo dice.","en":"How many quotes or part requests one person can have open at once. Once reached, the screen says so."}', true, null, null, 52),
  ('sol_pq_dia', 1, 20, 5, '{"es":"al día","en":"a day"}', 'hogar_auto', '{"es":"Cotizar a hasta 3 y piezas · cuántas pide una persona al día","en":"Quote from up to 3 and parts · how many one person can send a day"}',
    '{"es":"Cuántas cotizaciones o preguntas por una pieza puede mandar una persona en un día. Al llegar, la pantalla lo dice.","en":"How many quotes or part requests one person can send in a day. Once reached, the screen says so."}', true, null, null, 53),
  ('sol_pq_max_neg', 1, 200, 20, '{"es":"al día","en":"a day"}', 'hogar_auto', '{"es":"Cotizar a hasta 3 y piezas · cuántas recibe un negocio al día","en":"Quote from up to 3 and parts · how many one business gets a day"}',
    '{"es":"El negocio que llegó a su tope del día no sale como candidato hasta el día siguiente.","en":"A business that reached its daily cap does not show as a choice until the next day."}', true, null, null, 54),
  ('sol_pz_h', 2, 72, 24, '{"es":"horas","en":"hours"}', 'hogar_auto', '{"es":"Preguntar por una pieza · horas para responder","en":"Ask for a part · hours to reply"}',
    '{"es":"Cuánto tiene el negocio para decir si tiene la pieza. Si no responde, su respuesta queda «Sin respuesta». Lo dicen la pantalla y el aviso al negocio.","en":"How long the business has to say whether it has the part. With no reply it shows «No reply». The screen and the business alert say it."}', true, null, null, 55),
  ('sol_pz_vale_h', 12, 168, 48, '{"es":"horas","en":"hours"}', 'hogar_auto', '{"es":"Preguntar por una pieza · horas que vale el precio","en":"Ask for a part · hours the price is good for"}',
    '{"es":"Desde la respuesta del negocio: cuánto vale su precio y cuánto se guarda la pieza apartada.","en":"From the business reply: how long its price is good for and how long the part is held."}', true, null, null, 56),
  ('sol_pq_auto', 0, 1, 1, '{"es":"1 = sí · 0 = no","en":"1 = yes · 0 = no"}', 'hogar_auto', '{"es":"Auto · cotizar a hasta 3 talleres","en":"Auto · quote from up to 3 shops"}',
    '{"es":"Con 1, las fichas de Auto ofrecen «Pedir a hasta 3» en los servicios que se cotizan. Con 0, desaparece al momento; lo ya pedido sigue su curso.","en":"With 1, Auto pages offer «Ask up to 3» on quoted services. With 0, it goes away right away; requests already sent carry on."}', true, null, null, 57),
  ('sol_pz', 0, 1, 1, '{"es":"1 = sí · 0 = no","en":"1 = yes · 0 = no"}', 'hogar_auto', '{"es":"Auto · preguntar por una pieza","en":"Auto · ask for a part"}',
    '{"es":"Con 1, los negocios de piezas ofrecen «Preguntar por una pieza». Con 0, desaparece al momento; lo ya pedido sigue su curso.","en":"With 1, parts businesses offer «Ask for a part». With 0, it goes away right away; requests already sent carry on."}', true, null, null, 58)
on conflict (key) do nothing;

-- ════════════════════ Avisos de la pieza (forma de biz_pq, pq_resp y pq_cerrado) ════════════════════
-- Los avisos al negocio no llevan el texto que escribió la persona: la pieza se lee en el detalle (?det=sol:Z-…), que sale mientras su destino sigue vivo.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('biz_pz', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Te preguntan por una pieza","en":"A part request"}',
    '{"es":"{cliente} pregunta por una pieza. Lo preguntó a hasta 3 negocios: responde en {horas}.","en":"{cliente} asks for a part from up to 3 businesses: reply within {hours}."}'),
  ('pz_resp', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Respondieron por tu pieza","en":"Part reply"}',
    '{"es":"{negocio} respondió tu pregunta {num}.","en":"{negocio} replied to request {num}."}'),
  ('pz_cerrado', 'biz', null, false, 'nunca', true, false, 'negocio', false, null, '{"es":"Eligieron a otro negocio","en":"They chose another business"}',
    '{"es":"{cliente} apartó la pieza de la solicitud {num} con otro negocio.","en":"{cliente} held the part for request {num} with another business."}')
on conflict (key) do update set title = excluded.title, body = excluded.body;

select tolatino_privilegios();
commit;
