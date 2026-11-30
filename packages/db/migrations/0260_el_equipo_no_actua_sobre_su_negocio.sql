-- 0260 · El equipo no actúa sobre su propio negocio ni modera lo suyo (30 nov, LAUNCH 9b «Fusión 0258: lo que queda», (1) y (3), y Sistema › Equipo;
-- REVISION, las dos DECISIONES TOMADAS que eran «Decide tú»). La 0258 cerró la persona (su cuenta, sus fusionadas en cadena y la cuenta en que terminó;
-- cuenta_que_queda de las dos es la misma). Esto cierra su NEGOCIO con la misma persona:
--   (1) es_su_negocio(staff, negocios) = negocios && sus_negocios(staff): verdadero si en alguno de esos negocios la persona de quien actúa (cuenta_que_queda) es la dueña
--       (businesses.owner_user_id) o es miembro con algo del panel en sus manos (business_members con kind 'owner' o con alguna parte del panel:
--       pedidos, menú, mensajes, página, pagos, eventos o reparto). El estado mira también 'invited' y 'requested' (revisión de Fable M12a), pero hoy no
--       casa nunca: una invitación nace sin user_id y lo recibe al aceptarse, ya 'active'; y 'requested' nace sin panel_access (2.ª revisión, N1). No se
--       casa por teléfono a propósito: un dueño podría invitar los teléfonos del equipo y dejar su negocio sin quien lo modere (LAUNCH, decisión en
--       REVISION). El acceso que To'Latino le quitó (panel_off_at) no lo saca: se lo devuelve el mismo Super Admin.
--       Quien solo sale en la página del negocio (staff sin panel), rentó una silla sin panel o salió del equipo (removed) no cuenta.
--       La app (lib/su-persona.ts › esSuNegocio) pregunta aquí; la regla vive en un solo lugar.
--   (2) caso_partes(qid): de quién es un caso de Colas: las cuentas (quien lo pidió, de quien trata, quien pagó, quien escribió, quien sancionó…) y los
--       negocios (el del caso, el que se fusiona, el que se recomienda, el del evento, la foto o la sanción apelada, el de la conversación de la foto…),
--       con una rama por cada subject_kind que se inserta en queue_items (guardián equipoNoActuaSobreSuNegocio). Un subject_kind que no conoce sale
--       «desconocido»: cierra (caso_es_de lo da por suyo y la app no lo deja decidir ni tomar). caso_es_de(qid, staff) = su persona o su negocio, con las
--       mismas comparaciones que esSuPersona y esSuNegocio. Lo usan «Tomar siguiente» (salta lo suyo) y «Asignar a…» (no se lo ofrece a quien es el
--       caso); «Tomar», el lote y cada decisión preguntan en la app con partesDelCaso (la misma función).
--   (3) featured_reglas: nadie del equipo destaca (fijar o quitar de la lista) ni retira el destacado de su propio negocio o de un evento de su negocio;
--       la app (lib/crecimiento/destacados.ts) lo dice antes con su mensaje ES/EN, la base lo vuelve a exigir. Lo demás, igual que la 0183.
-- Lo que esperan las lecturas y las escrituras: solo «create or replace function» (un instante cada una; ningún candado de tabla).
-- compatible: sus_negocios, es_su_negocio, caso_partes y caso_es_de son nuevas (la app anterior no las llama); featured_reglas tiene la misma firma y los mismos
-- mensajes, más «nadie del equipo destaca ni retira su propio negocio». Con la app anterior (solo en la ventana del despliegue), destacar o retirar el
-- destacado de su propio negocio sale como un error sin manejar de la acción (fijarDestacado vuelve a lanzar lo que no conoce y retirarDestacado no
-- tiene try): la pantalla muestra el error de siempre y no se guarda nada.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';

-- sus_negocios(staff): los negocios de su persona (las cuentas de sus_cuentas de la cuenta en que terminó): los que tiene a su nombre y en los que es
-- miembro con algo del panel (en la práctica, activo: ver arriba). Por los índices businesses_owner_idx y business_members_user_idx.
create or replace function sus_negocios(staff uuid) returns text[] language sql stable as $$
  select array(
    select b.id from businesses b where b.owner_user_id in (select x::uuid from unnest(sus_cuentas(cuenta_que_queda(staff))) x)
    union
    select m.business_id from business_members m
     where m.user_id in (select x::uuid from unnest(sus_cuentas(cuenta_que_queda(staff))) x)
       and m.status in ('active', 'invited', 'requested') and (m.kind = 'owner' or cardinality(m.panel_access) > 0))
$$;

create or replace function es_su_negocio(staff uuid, negocios text[]) returns boolean language sql stable as $$
  select staff is not null and negocios && sus_negocios(staff)
$$;

create or replace function caso_partes(qid bigint, out cuentas uuid[], out negocios text[], out desconocido boolean) language plpgsql stable as $$
declare q record; x record; y record;
begin
  cuentas := '{}'; negocios := '{}'; desconocido := false;
  select id, subject_kind, subject_id, business_id into q from queue_items where id = qid;
  if not found then return; end if;
  if q.business_id is not null then negocios := negocios || q.business_id; end if;
  case q.subject_kind
    when 'user' then cuentas := cuentas || uuid_o_nulo(q.subject_id);
    when 'business' then negocios := negocios || q.subject_id;
    when 'appeal' then
      select a.user_id, a.sanctioned_by, a.target_kind, a.target_id into x from appeals a where a.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.sanctioned_by;
      -- El negocio de lo apelado: el organizador bloqueado, el evento, la foto de un negocio, la sanción a un negocio, lo que recomienda una publicación.
      negocios := negocios || case x.target_kind
        when 'evt_org' then x.target_id
        when 'event' then (select e.business_id from events e where e.id = entero_o_nulo(x.target_id))
        when 'media' then (select md.owner_id from media md where md.id = uuid_o_nulo(x.target_id) and md.owner_kind = 'business')
        when 'sanction' then (select sa.target_id from sanctions sa where sa.id = entero_o_nulo(x.target_id) and sa.target_kind = 'business')
        when 'com_post' then (select p.business_id from com_posts p where p.id = entero_o_nulo(x.target_id))
        when 'com_comment' then (select cm.business_id from com_comments cm where cm.id = entero_o_nulo(x.target_id))
        else null end;
    when 'sensitive_change' then
      select s.target_kind, s.target_id, s.payload into x from sensitive_changes s where s.id = q.subject_id;
      if x.target_kind = 'user' then cuentas := cuentas || uuid_o_nulo(x.target_id) || uuid_o_nulo(x.payload->>'into');
      elsif x.target_kind = 'business' then
        negocios := negocios || x.target_id || (x.payload->>'dup');
        cuentas := cuentas || uuid_o_nulo(x.payload->>'to') || (select b.owner_user_id from businesses b where b.id = x.target_id);
      end if;
    when 'claim' then
      select cl.user_id, cl.business_id into x from claims cl where cl.id = q.subject_id;
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'help_request' then
      select h.user_id, o.user_id as cliente, h.business_id into x from help_requests h left join operations o on o.id = h.operation_id where h.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id;
    when 'review' then
      select r.user_id, r.business_id into x from reviews r where r.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'com_post' then
      select p.author_user_id, p.business_id into x from com_posts p where p.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.author_user_id; negocios := negocios || x.business_id;
    when 'com_comment' then
      select m.author_user_id, m.business_id into x from com_comments m where m.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.author_user_id; negocios := negocios || x.business_id;
    when 'media' then
      select md.id, md.owner_kind, md.owner_id, md.uploaded_by into x from media md where md.id = uuid_o_nulo(q.subject_id);
      cuentas := cuentas || x.uploaded_by || case when x.owner_kind = 'user' then uuid_o_nulo(x.owner_id) end;
      negocios := negocios || case when x.owner_kind = 'business' then x.owner_id end;
      -- La foto de un mensaje (su conversación: el cliente y el negocio), la de un mensaje entre vecinos (las dos personas) o la de una publicación.
      if x.owner_kind = 'chat' then
        select t.user_id, t.business_id into y from chat_messages m join chat_threads t on t.id = m.thread_id where m.media_id = x.id limit 1;
        cuentas := cuentas || y.user_id; negocios := negocios || y.business_id;
      elsif x.owner_kind = 'dm' then
        select t.a_user_id, t.b_user_id into y from dm_messages m join dm_threads t on t.id = m.thread_id where m.media_id = x.id limit 1;
        cuentas := cuentas || y.a_user_id || y.b_user_id;
      elsif x.owner_kind = 'com_post' then
        select p.author_user_id, p.business_id into y from com_posts p where p.id = entero_o_nulo(x.owner_id);
        cuentas := cuentas || y.author_user_id; negocios := negocios || y.business_id;
      end if;
    when 'business_video' then
      select v.business_id, v.uploaded_by into x from business_videos v where v.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.uploaded_by; negocios := negocios || x.business_id;
    when 'chat_thread' then
      select t.user_id, t.business_id into x from chat_threads t where t.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'dm_thread' then
      select t.a_user_id, t.b_user_id into x from dm_threads t where t.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.a_user_id || x.b_user_id;
    when 'dispute' then
      select p.user_id, o.user_id as cliente, d.business_id into x from disputes d left join payments p on p.id = d.payment_id
        left join operations o on o.id = coalesce(d.operation_id, p.operation_id) where d.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id;
    when 'rental' then
      select r.user_id, o.user_id as cliente, r.business_id into x from rentals r left join operations o on o.id = r.operation_id where r.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id;
    when 'support_case' then
      select k.user_id, k.business_id into x from support_cases k where k.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'delivery_incident' then
      select i.driver_user, i.business_id into x from delivery_incidents i where i.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.driver_user; negocios := negocios || x.business_id;
    when 'recommendation' then
      select r.by_user_id, r.business_id into x from recommendations r where r.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.by_user_id; negocios := negocios || x.business_id;
    when 'event' then negocios := negocios || (select e.business_id from events e where e.id = entero_o_nulo(q.subject_id));
    when 'event_settlement' then negocios := negocios || (select s.business_id from event_settlements s where s.id = entero_o_nulo(q.subject_id));
    when 'verification_request' then negocios := negocios || (select v.business_id from verification_requests v where v.id = entero_o_nulo(q.subject_id));
    when 'license' then negocios := negocios || (select l.business_id from licenses l where l.id = entero_o_nulo(q.subject_id));
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;

create or replace function caso_es_de(qid bigint, staff uuid) returns boolean language sql stable as $$
  select staff is not null and (p.desconocido or cuenta_que_queda(staff) = any (array(select cuenta_que_queda(x) from unnest(p.cuentas) x)) or es_su_negocio(staff, p.negocios))
    from caso_partes(qid) p
$$;

create or replace function featured_reglas() returns trigger language plpgsql as $$
declare n integer;
begin
  if tg_op = 'DELETE' then raise exception 'un destacado no se borra: se retira'; end if;
  if tg_op = 'UPDATE' then
    if old.retired_at is not null then raise exception 'un destacado retirado no vuelve'; end if;
    if new.business_id is distinct from old.business_id or new.event_id is distinct from old.event_id or new.placement <> old.placement or new.mode <> old.mode
       or new.city_id <> old.city_id or new.from_at <> old.from_at or new.to_at <> old.to_at then
      raise exception 'un destacado no se edita: se retira y se crea otro'; end if;
    if new.retired_at is not null and public.es_su_negocio(new.retired_by, array[coalesce(new.business_id, (select e.business_id from public.events e where e.id = new.event_id))]) then
      raise exception 'nadie del equipo destaca ni retira su propio negocio'; end if;
    return new;
  end if;
  if public.es_su_negocio(new.by_staff_id, array[coalesce(new.business_id, (select e.business_id from public.events e where e.id = new.event_id))]) then
    raise exception 'nadie del equipo destaca ni retira su propio negocio'; end if;
  if new.placement = 'eventos' then
    perform pg_advisory_xact_lock(hashtextextended('destacados_evt:' || new.city_id, 0));
    if not exists (select 1 from public.events e where e.id = new.event_id and e.city_id = new.city_id and e.status <> 'cancelled'
                     and exists (select 1 from public.event_dates d where d.event_id = e.id and d.listable and d.ends_at > greatest(now(), new.from_at))) then
      raise exception 'destacado_evento: el evento no está publicado en esta ciudad o ya pasó';
    end if;
    if exists (select 1 from public.featured f where f.event_id = new.event_id and f.retired_at is null and f.to_at > now()) then raise exception 'destacado: ese evento ya tiene uno vivo'; end if;
    if public.destacados_evt_a_la_vez(new.city_id, new.from_at, new.to_at) >= public.cfg_int('destacados_evt_por_ciudad') then raise exception 'destacados_evt_tope'; end if;
    return new;
  end if;
  if not exists (select 1 from public.businesses b where b.id = new.business_id and b.city_id = new.city_id) then raise exception 'destacado: el negocio es de otra ciudad'; end if;
  perform pg_advisory_xact_lock(hashtextextended('destacados:' || new.city_id, 0));
  if exists (select 1 from public.featured f where f.business_id = new.business_id and f.retired_at is null and f.to_at > now()) then raise exception 'destacado: ese negocio ya tiene uno vivo'; end if;
  if new.mode = 'fijar' then
    select count(*) into n from public.featured f where f.city_id = new.city_id and f.placement = new.placement and f.mode = 'fijar' and f.retired_at is null and f.to_at > now();
    if n >= public.cfg_int('destacados_por_ciudad') then raise exception 'destacados_tope'; end if;
  end if;
  return new;
end $$;

commit;
