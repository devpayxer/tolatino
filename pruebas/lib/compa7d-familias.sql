-- 9a · compa7d: una operación de cada familia de «Ayuda con …» de las cuentas de prueba (555), sin solicitud ni datos privados.
select distinct on (o.kind) o.kind, o.number, u.phone, o.status, b.name
  from operations o join businesses b on b.id = o.business_id join users u on u.id = o.user_id
 where u.phone like '+1570555%' and not exists (select 1 from help_requests h where h.operation_id = o.id)
   and not exists (select 1 from op_private p where p.operation_id = o.id)
   and not (o.kind = 'appointment' and (coalesce(o.details->>'rubro','') in ('salud','pro') or b.category_id in ('NEG-SALUD','NEG-PRO')))
   and not (o.kind = 'enrollment' and b.category_id = 'NEG-NINOS')
   and o.kind in ('appointment','order','market_order','hold','party','trip','night','enrollment','visit','private_event','tickets')
   and u.phone not in ('+15705550199','+15705550677')
   and (o.kind <> 'order' or (o.ready_at is not null and o.respond_by is not null))
   -- 9 dic (CI 48336587404) · Solo una operación que la pantalla sabe dibujar: din9v4 deja viajes cancelados de prueba sin su servicio (details->'svc': su
   -- panel de dinero no lo usa) y /viaje/V-… se caía con «Cannot read properties of undefined (reading 'es')», así que la hoja de la familia nunca salía.
   -- Si no hay un viaje así, `requiere` corre tra4y (el que lo hace completo).
   and (o.kind <> 'trip' or (o.details ? 'svc' and jsonb_typeof(o.details->'svc') = 'object' and o.details->'svc' ? 'es'))
   -- 25 dic · Una cita marcada «no llegó» que todavía se puede contestar abre «Sí fui» directo, sin la hoja (S-104).
   and (o.kind <> 'appointment' or coalesce(o.status_detail, '') <> 'noshow')
   -- 24 dic · Una visita que venció o se canceló sin que pasara no tiene «Ayuda con …» (altfin-visitas las deja así): sin otra, `requiere` corre vis4ie.
   and (o.kind <> 'visit' or o.status not in ('cancelled', 'expired', 'declined', 'noshow'))
   and (o.kind <> 'tickets' or exists (select 1 from payments p where p.operation_id = o.id and p.status = 'captured'))
-- 9b-3 · La cita es de Marisol: los pasos 2 y 3 (?de=compa, la conversación con fuente, cancelar con El Compa) entran como ella. En otro orden
-- (barajada, 14 nov) salía la cita de otra cuenta de prueba y la pantalla de Marisol era un 404.
 order by o.kind, (o.kind = 'appointment' and u.phone = '+15705550122') desc, (o.status = 'done') desc, o.sent_at desc;
