-- 0247 · 3-D Secure en la renovación sola de un patrocinio (LAUNCH 9q, 29 nov: «La renovación sola de un patrocinio sigue contando el banco que pide
-- autenticar como un "no"»). Era el único cobro fuera de sesión con la tarjeta guardada que terminaba el patrocinio cuando el banco pedía confirmar. Ahora
-- va como el mes del plan del Hogar (0243/0245): la verificación queda a nombre de quien pagó el patrocinio y le llega el aviso con el enlace a la hoja;
-- mientras espera, el patrocinio no termina ni cuenta como «no se renovó» y la renovación guarda su puesto; confirmada, se renueva con ESE cobro; si no la
-- confirma a tiempo (o su banco la rechaza), el patrocinio no se renueva y el aviso lo dice así (no se cobró nada). lib/patrocinio.ts, lib/patrocinio-evento.ts.
-- (1) payment_actions.kind acepta 'patrocinio' (la renovación sola de un patrocinio de negocio o de evento: el cobro es de To'Latino, sin operación), y
--     una de patrocinio siempre lleva el negocio que paga y su tarjeta (como 'renovacion').
-- (2) Los puestos (patrocinio_a_la_vez, patrocinio_evt_a_la_vez): la renovación en camino de un patrocinio vivo (su intención 'pending' en
--     offsession_charges, con el período que cobra en detail: desde / hasta) ocupa su puesto en ESE período, como un patrocinio más. Antes, mientras el
--     cobro esperaba (al banco del dueño, horas; o a que Stripe contestara), otro negocio podía tomar ese puesto y la renovación confirmada quedaba cobrada
--     sin aplicarse (offsession_unapplied). La propia renovación no se cuenta a sí misma (`fuera`: el patrocinio que se renueva).
-- (3) Las plantillas biz_patrocinio_verify y biz_patevt_verify (a quien pagó el patrocinio, app del negocio; SMS si no hay push, como plan_verify): para
--     renovar se cobra {monto}, su banco pide confirmar, cuántas horas tiene, hasta cuándo sale si lo confirma, y que si no, no se cobra nada y no se renueva.
-- (4) Los avisos con el enlace de una verificación que no quedaron (revisión de Fable, 29 nov: «un aviso que nunca queda vuelve en cada vuelta, delante de
--     todo, hasta 12 h»). Como el «cambia la tarjeta» de la 0236, en la verificación (payment_actions):
--       notice_tries      cuántos intentos de mandar su aviso no quedaron (0 al nacer; solo sube, de uno en uno, mientras todavía se manda).
--       notice_try_at     cuándo fue el último que no quedó (lo pone la base al subir notice_tries): el siguiente espera su turno desde ahí.
--       notice_unsent_at  «ya no se manda» (final): el intento que no quedó con todos los reintentos gastados (lo pone la base, con ese intento). El equipo de
--                         dinero tiene su alerta (notice_stuck verifica:<pi>).
--     El disparador payment_actions_antes ahora también al insertar (deja las tres en su valor de nacimiento) y las cuida al cambiar.
-- Idempotente; nada se borra.
-- compatible: el check de kind solo amplía lo permitido (la app anterior escribe en_sesion, renovacion, renta y plan, que siguen valiendo); el check nuevo solo mira 'patrocinio' (que la app anterior nunca escribe); las dos funciones de puestos conservan su firma y solo cuentan además las renovaciones cuya intención lleva desde y hasta en detail, que la app anterior nunca escribe (para ella cuentan lo mismo que antes); las plantillas son nuevas; las tres columnas de payment_actions son nuevas y la app anterior no las lee ni las escribe (la que no admite nulos, con 0 por omisión), y el disparador sigue dejando exactamente lo que dejaba (al insertar solo pone esas tres en su valor de nacimiento, que es el que la app anterior deja; al cambiar solo cuida esas tres).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
alter table payment_actions drop constraint if exists payment_actions_kind_check;
alter table payment_actions add constraint payment_actions_kind_check check (kind in ('en_sesion', 'renovacion', 'renta', 'plan', 'patrocinio'));
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payment_actions_patrocinio_neg') then
    alter table payment_actions add constraint payment_actions_patrocinio_neg check (kind <> 'patrocinio' or (business_id is not null and pm is not null)) not valid;
  end if;
end $$;
alter table payment_actions validate constraint payment_actions_patrocinio_neg;

-- (2) Los puestos de una categoría en la ciudad en [a, b): en cada instante que cambia (a, y cada inicio dentro), los patrocinios vivos o reservados que lo
-- cubren y las renovaciones en camino de un patrocinio vivo que lo cubren (su período: detail desde / hasta). El máximo.
create or replace function patrocinio_a_la_vez(ciudad text, cat text, a timestamptz, b timestamptz, fuera bigint) returns integer language sql stable as $$
  with r as (select (q.detail->>'desde')::timestamptz as d, (q.detail->>'hasta')::timestamptz as h
               from public.sponsorships s join public.offsession_charges q on q.kind = 'patrocinio_negocio' and q.ref_id = s.id::text and q.status = 'pending'
              where s.city_id = ciudad and s.category_id = cat and s.status = 'activo' and s.id is distinct from fuera and q.detail ? 'desde' and q.detail ? 'hasta')
  select coalesce(max((select count(*) from public.sponsorships s2 where s2.city_id = ciudad and s2.category_id = cat and s2.status in ('reservado', 'activo')
                         and s2.id is distinct from fuera and s2.starts_at <= p.t and s2.ends_at > p.t)
                    + (select count(*) from r where r.d <= p.t and r.h > p.t)), 0)::int
    from (select a as t union select s.starts_at from public.sponsorships s where s.city_id = ciudad and s.category_id = cat and s.status in ('reservado', 'activo')
            and s.id is distinct from fuera and s.starts_at > a and s.starts_at < b
          union select r.d from r where r.d > a and r.d < b) p
$$;
create or replace function patrocinio_evt_a_la_vez(ciudad text, a timestamptz, b timestamptz, fuera bigint) returns integer language sql stable as $$
  with r as (select (q.detail->>'desde')::timestamptz as d, (q.detail->>'hasta')::timestamptz as h
               from public.event_sponsorships s join public.offsession_charges q on q.kind = 'patrocinio_evento' and q.ref_id = s.id::text and q.status = 'pending'
              where s.city_id = ciudad and s.status = 'activo' and s.id is distinct from fuera and q.detail ? 'desde' and q.detail ? 'hasta')
  select coalesce(max((select count(*) from public.event_sponsorships s2 where s2.city_id = ciudad and s2.status in ('reservado', 'activo')
                         and s2.id is distinct from fuera and s2.starts_at <= p.t and s2.ends_at > p.t)
                    + (select count(*) from r where r.d <= p.t and r.h > p.t)), 0)::int
    from (select a as t union select s.starts_at from public.event_sponsorships s where s.city_id = ciudad and s.status in ('reservado', 'activo')
            and s.id is distinct from fuera and s.starts_at > a and s.starts_at < b
          union select r.d from r where r.d > a and r.d < b) p
$$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_patrocinio_verify', 'tx', null, true, 'sin_push', true, false, 'negocio', null, '{"es": "Tu banco pide confirmar la renovación de tu patrocinio", "en": "Your bank asks you to confirm your sponsorship renewal"}',
   '{"es": "Para renovar el patrocinio de {negocio} en {donde} se cobran {monto} y tu banco pide que confirmes que eres tú. Confírmalo en las próximas {horas} horas y sales en Patrocinados hasta el {hasta}; mientras tanto no sales. Si no lo confirmas, no se cobra nada y el patrocinio no se renueva.", "en": "To renew the {negocio} sponsorship in {donde}, {monto} is charged and your bank asks you to confirm it is you. Confirm it within the next {horas} hours and you show in Sponsored until {hasta}; until then you do not show. If you do not confirm, nothing is charged and the sponsorship does not renew."}'),
  ('biz_patevt_verify', 'tx', null, true, 'sin_push', true, false, 'negocio', null, '{"es": "Tu banco pide confirmar la renovación del patrocinio de tu evento", "en": "Your bank asks you to confirm your event sponsorship renewal"}',
   '{"es": "Para renovar el patrocinio de {evento} se cobran {monto} y tu banco pide que confirmes que eres tú. Confírmalo en las próximas {horas} horas y sale en Patrocinados hasta el {hasta}; mientras tanto no sale. Si no lo confirmas, no se cobra nada y el patrocinio no se renueva.", "en": "To renew the {evento} sponsorship, {monto} is charged and your bank asks you to confirm it is you. Confirm it within the next {horas} hours and it shows in Sponsored until {hasta}; until then it does not show. If you do not confirm, nothing is charged and the sponsorship does not renew."}')
on conflict (key) do nothing;

-- (4) Los intentos del aviso de una verificación. payment_actions es chica (una fila por verificación del banco): las columnas nuevas no reescriben la tabla
-- (la que no admite nulos lleva un valor fijo por omisión).
alter table payment_actions add column if not exists notice_tries smallint not null default 0;
alter table payment_actions add column if not exists notice_try_at timestamptz;
alter table payment_actions add column if not exists notice_unsent_at timestamptz;
create or replace function payment_actions_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'una verificación del banco no se borra (estados)'; end if;
  if tg_op = 'INSERT' then new.notice_tries := 0; new.notice_try_at := null; new.notice_unsent_at := null; return new; end if;
  if (new.pi, new.base_idem, new.idem, new.user_id, new.business_id, new.kind, new.amount_cents, new.pm, new.created_at, new.operation_id) is distinct from
     (old.pi, old.base_idem, old.idem, old.user_id, old.business_id, old.kind, old.amount_cents, old.pm, old.created_at, old.operation_id) then
    raise exception 'de una verificación solo cambia su estado';
  end if;
  if new.status <> old.status and not ((old.status = 'pendiente' and new.status in ('verificada', 'fallo', 'vencida')) or (old.status = 'verificada' and new.status = 'vencida')) then
    raise exception 'verificacion_estado: de % no se pasa a %', old.status, new.status;
  end if;
  if new.status <> old.status then new.done_at := now(); end if;
  -- Los intentos del aviso que no quedaron: de uno en uno y solo mientras todavía se manda; su hora la pone la base.
  if new.notice_tries is distinct from old.notice_tries then
    if old.notice_unsent_at is not null or new.notice_tries is distinct from old.notice_tries + 1 then
      raise exception 'verificacion_aviso: los intentos no pasan de % a %', old.notice_tries, new.notice_tries;
    end if;
    new.notice_try_at := now();
  elsif new.notice_try_at is distinct from old.notice_try_at then
    raise exception 'verificacion_aviso: notice_try_at lo pone la base';
  end if;
  -- «Ya no se manda»: una vez, solo con el intento que lo cierra; su hora la pone la base.
  if new.notice_unsent_at is distinct from old.notice_unsent_at then
    if old.notice_unsent_at is not null or new.notice_unsent_at is null or new.notice_tries is distinct from old.notice_tries + 1 then
      raise exception 'verificacion_aviso: «ya no se manda» solo con el intento que lo cierra, una vez';
    end if;
    new.notice_unsent_at := now();
  end if;
  return new;
end $$;
drop trigger if exists payment_actions_antes on payment_actions;
create trigger payment_actions_antes before insert or update or delete on payment_actions for each row execute function payment_actions_antes();
commit;
