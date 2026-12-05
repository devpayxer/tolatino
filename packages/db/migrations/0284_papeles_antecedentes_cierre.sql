-- 0284 · Encargo 9w-12d (cierre de 9w-12: documentos, antecedentes y el admin del reparto; LAUNCH «→ 9w-12», revisiones de 9w-5, 9w-9b y 9w-9c).
-- Idempotente; solo expande; nada se borra (estados).
-- (1) Sin espera entre verificaciones (cada una cuesta $30–55): tras una adversa final o una verificación cancelada CON reporte, la persona espera
--     antecedentes_nueva_espera_dias (30 de fábrica) para pedir otra; y nunca más de antecedentes_tope_anual verificaciones con reporte en 365 días
--     (3 de fábrica). Lo impone la base al insertar (driver_background_checks_tope); renovar una «clear» (vencida o no) no espera.
-- (2) El mapa de eventos de Checkr: «report.suspended» (le falta un dato a la persona) es una pausa y «report.resumed» sigue después de ella: ninguno
--     cancela ni cierra nada (lo decide lib/antecedentes-proveedor.ts › estadoDe). La disputa se cierra cuando el proveedor vuelve a completar el reporte
--     (report.completed durante una disputa abierta): antecedentes_aplicar anota el reporte corregido (revised_result) Y el cierre (dispute_closed_at).
--     El «dispute_closed» de antes se sigue aceptando (la app anterior).
-- (3) «Retirar la verificación» pide Confianza › RETIRAR (como sancionar a un repartidor pide Repartidores › retirar): una persona que decide «consider»
--     (Confianza › aprobar) no gana por eso el poder de sacar a alguien del reparto. Los roles de fábrica que tienen uno tienen el otro (admin, moderador).
-- (4) La cuenta borrada con su verificación viva: antecedentes_cuenta_borrada la cancela SOLO si la cuenta ya está borrada (users.status = 'deleted');
--     el barrido (lib/repartidor-papeles.ts) la cancela primero con el proveedor.
-- (5) Escala del barrido de los papeles: el aviso «por vencer» se marca por tramo (driver_documents.aviso_dias: 30, 7, 1 o 0 = vencido) y no vuelve a
--     tomar los mismos; la red de seguridad (activos sin papeles, y quien ya cumple todo) recorre a todos por tandas rotativas con su cursor
--     (papeles_barrido_marca), nunca a todos cada minuto. La marca también guarda el cursor del barrido de archivos huérfanos de privado/docs/.
-- (6) El aviso a la persona cuando se retira su verificación (drv_antecedentes_retirada, ES/EN).
-- compatible: la app anterior no inserta verificaciones fuera de pedirAntecedentes (que ya mapea los raise a «no se pudo»), no lee aviso_dias ni
--   papeles_barrido_marca, y papeles_barrido/antecedentes_aplicar/antecedentes_retirar conservan su firma y lo que devuelven.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) Espera y tope entre verificaciones ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('antecedentes_nueva_espera_dias', 1, 365, 30, '{"es":"días","en":"days"}', 'repartidor', '{"es":"Antecedentes · espera para pedir otra tras una que terminó mal","en":"Background check · wait before requesting another after one ended badly"}',
    '{"es":"Tras una decisión adversa final o una verificación cancelada con reporte, la persona espera estos días para pedir otra. Renovar una aprobada no espera.","en":"After a final adverse decision or a check cancelled with a report, the person waits these days to request another. Renewing an approved one does not wait."}',
    true, null, null, 1023),
  ('antecedentes_tope_anual', 1, 12, 3, '{"es":"verificaciones","en":"checks"}', 'repartidor', '{"es":"Antecedentes · tope por persona en un año","en":"Background check · cap per person per year"}',
    '{"es":"Cuántas verificaciones con reporte puede pedir una persona en 365 días (cada una le cuesta a To''Latino).","en":"How many checks with a report a person can request in 365 days (each one costs To''Latino)."}',
    true, null, null, 1024)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

create or replace function driver_background_checks_tope() returns trigger language plpgsql as $$
declare ult driver_background_checks; n integer;
        espera integer := coalesce(cfg_int('antecedentes_nueva_espera_dias'), 30); tope integer := coalesce(cfg_int('antecedentes_tope_anual'), 3);
begin
  -- La última de la persona: si terminó en una adversa final o cancelada con reporte (se pagó), la siguiente espera.
  select * into ult from driver_background_checks c where c.user_id = new.user_id order by c.id desc limit 1;
  if ult.id is not null and (ult.status = 'adverse_final' or (ult.status = 'cancelled' and ult.report_ref is not null))
     and ult.updated_at > now() - make_interval(days => espera) then
    raise exception 'driver_background_checks: espera entre verificaciones (% días)', espera;
  end if;
  -- El tope del año: las que llegaron a tener reporte (las que cuestan).
  select count(*) into n from driver_background_checks c where c.user_id = new.user_id and c.created_at > now() - interval '365 days' and c.report_ref is not null;
  if n >= tope then raise exception 'driver_background_checks: tope de verificaciones del año (%)', tope; end if;
  return new;
end $$;
-- Después de driver_background_checks_antes (orden alfabético de los triggers): el consentimiento y los papeles se miran primero.
drop trigger if exists driver_background_checks_tope on driver_background_checks;
create trigger driver_background_checks_tope before insert on driver_background_checks for each row execute function driver_background_checks_tope();

-- ════════════════════ (2) La disputa se cierra con el reporte que vuelve completo ════════════════════
create or replace function antecedentes_aplicar(p_check bigint, p_status text, p_result text, p_report text) returns text language plpgsql as $$
declare k driver_background_checks;
begin
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if p_status not in ('pending', 'clear', 'consider', 'expired', 'cancelled', 'dispute', 'dispute_closed') then raise exception 'antecedentes: estado del proveedor inválido (%)', p_status; end if;
  -- Lo que llegó antes de tiempo NO se anota: se lanza, el webhook contesta 500 y el proveedor lo reintenta (cuando ya se pueda aplicar).
  if p_status = 'dispute' and k.status in ('invited', 'pending') then raise exception 'antecedentes: la disputa llegó antes que el reporte (el proveedor reintenta)'; end if;
  if p_status = 'dispute_closed' and k.disputed_at is null then raise exception 'antecedentes: el cierre de la disputa llegó antes que la disputa (el proveedor reintenta)'; end if;
  -- Fuera de orden: el reporte llegó antes que la invitación completada. Primero en curso y después el resultado, aquí mismo.
  if p_status in ('clear', 'consider') and k.status = 'invited' then
    perform set_config('tl.antecedentes', '1', true);
    update driver_background_checks set status = 'pending' where id = k.id;
    perform set_config('tl.antecedentes', '0', true);
    k.status := 'pending';
  end if;
  -- El reporte corregido tras una disputa: queda la señal (revised_result) para Confianza, que decide; no aprueba ni cierra nada solo. 0284: el reporte
  -- que vuelve completo ES el cierre de la disputa en Checkr (report.resumed no lo es: sigue a una pausa), así que se anota el cierre aquí.
  if p_status in ('clear', 'consider') and k.disputed_at is not null and k.status in ('consider', 'adverse_pending') then
    perform set_config('tl.antecedentes', '1', true);
    update driver_background_checks set revised_result = p_status, revised_at = now(), dispute_closed_at = coalesce(dispute_closed_at, now()), report_ref = coalesce(report_ref, p_report) where id = k.id;
    perform set_config('tl.antecedentes', '0', true);
    return 'aplicado';
  end if;
  if p_status = 'clear' and k.status <> 'pending' then return 'ignorado'; end if;            -- un «clear» tardío sobre un «consider» no lo aprueba
  if p_status = 'consider' and k.status <> 'pending' then return 'ignorado'; end if;
  if p_status = 'pending' and k.status <> 'invited' then return 'ignorado'; end if;
  if p_status = 'expired' and k.status <> 'invited' then return 'ignorado'; end if;
  if p_status = 'cancelled' and k.status not in ('invited', 'pending') then return 'ignorado'; end if;
  perform set_config('tl.antecedentes', '1', true);
  if p_status = 'dispute' then
    update driver_background_checks set disputed_at = coalesce(disputed_at, now()), dispute_closed_at = null where id = k.id;
  elsif p_status = 'dispute_closed' then
    update driver_background_checks set dispute_closed_at = now() where id = k.id and disputed_at is not null;
  else
    update driver_background_checks set status = p_status, result = coalesce(p_result, result), report_ref = coalesce(report_ref, p_report) where id = k.id;
  end if;
  perform set_config('tl.antecedentes', '0', true);
  return 'aplicado';
end $$;

-- ════════════════════ (3) Retirar: Confianza › retirar ════════════════════
create or replace function antecedentes_retirar(p_check bigint, p_staff uuid) returns text language plpgsql as $$
declare k driver_background_checks;
begin
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if p_staff is null or not equipo_puede(p_staff, 'conf', 'retirar') then raise exception 'antecedentes: retirar una verificación lo hace una persona de Confianza'; end if;
  if not exists (select 1 from staff_members m where m.user_id = p_staff and m.status = 'active' and (cardinality(m.cities) = 0 or k.city_id = any(m.cities))) then
    raise exception 'antecedentes: esa verificación no es de tu ciudad';
  end if;
  if cuenta_que_queda(p_staff) = cuenta_que_queda(k.user_id) then raise exception 'antecedentes: nadie retira su propia verificación'; end if;
  if k.status not in ('invited', 'pending', 'consider', 'adverse_pending', 'clear') then return k.status; end if;
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'cancelled' where id = k.id;
  perform set_config('tl.antecedentes', '0', true);
  return 'cancelled';
end $$;

-- ════════════════════ (4) La cuenta borrada ════════════════════
-- Sin persona del equipo: SOLO la verificación viva de una cuenta ya borrada (la purga de los 30 días dejó users.status = 'deleted'). Devuelve el estado.
create or replace function antecedentes_cuenta_borrada(p_check bigint) returns text language plpgsql as $$
declare k driver_background_checks;
begin
  select * into k from driver_background_checks where id = p_check for update;
  if k.id is null then raise exception 'antecedentes: la verificación % no existe', p_check; end if;
  if not exists (select 1 from users u where u.id = k.user_id and u.status = 'deleted') then
    raise exception 'antecedentes: solo se cancela sola la verificación de una cuenta borrada';
  end if;
  if k.status not in ('invited', 'pending', 'consider', 'adverse_pending') then return k.status; end if;
  perform set_config('tl.antecedentes', '1', true);
  update driver_background_checks set status = 'cancelled' where id = k.id;
  perform set_config('tl.antecedentes', '0', true);
  return 'cancelled';
end $$;

-- ════════════════════ (5) Escala del barrido ════════════════════
-- El último tramo avisado de un documento (30, 7 o 1 días; 0 = el aviso de vencido). Lo escribe el barrido después de avisar (la llave unaVez del aviso
-- evita el doble si se cae en medio). No es «lo subido»: driver_documents_antes no lo mira.
alter table driver_documents add column if not exists aviso_dias smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'driver_documents_aviso_dias') then
    alter table driver_documents add constraint driver_documents_aviso_dias check (aviso_dias is null or aviso_dias in (0, 1, 7, 30)) not valid;
  end if;
end $$;

-- Los cursores del barrido (uno por recorrido): el último visto y, para los huérfanos, cuándo empieza la pasada siguiente.
create table if not exists papeles_barrido_marca (
  k         text primary key check (k in ('activos', 'por_activar', 'docs_huerfanos')),
  ultimo    text,
  siguiente timestamptz
);
insert into papeles_barrido_marca (k) values ('activos'), ('por_activar'), ('docs_huerfanos') on conflict (k) do nothing;
create index if not exists driver_profiles_indep_activos on driver_profiles (user_id) where indep_status = 'active';

-- Vence lo aprobado cuya fecha pasó (en la ciudad), vence las verificaciones que tocaba renovar y pone al día a cada persona afectada (por los triggers).
-- La red de seguridad (quien sigue activo sin papeles; quien ya cumple todo y sigue en el alta o en pausa por sus papeles) recorre por TANDAS ROTATIVAS
-- con su cursor: cada vuelta mira hasta `tanda` personas desde donde quedó la anterior y, al llegar al final, vuelve a empezar. Nunca a todos cada minuto.
create or replace function papeles_barrido(lim integer default 500) returns jsonb language plpgsql as $$
declare nd integer; nc integer; np integer := 0; u uuid; act uuid[] := '{}'; tanda integer := least(greatest(coalesce(lim, 500), 1), 200);
        desde uuid; ult uuid; n integer;
begin
  with v as (select d.id from driver_documents d where d.status = 'approved' and d.expires_on < hoy_en_ciudad(d.city_id)
              order by d.expires_on, d.id limit lim for update skip locked),
       x as (update driver_documents d set status = 'expired' from v where d.id = v.id returning 1)
  select count(*) into nd from x;
  perform set_config('tl.antecedentes', '1', true);
  with v as (select c.id from driver_background_checks c where c.status = 'clear' and c.renew_due < hoy_en_ciudad(c.city_id)
              order by c.renew_due, c.id limit lim for update skip locked),
       x as (update driver_background_checks c set status = 'expired' from v where c.id = v.id returning 1)
  select count(*) into nc from x;
  perform set_config('tl.antecedentes', '0', true);
  -- Quien quedó activo sin papeles sin pasar por arriba (p. ej. una verificación cancelada): también se pausa. Por tandas rotativas (índice
  -- driver_profiles_indep_activos).
  select nullif(m.ultimo, '')::uuid into desde from papeles_barrido_marca m where m.k = 'activos' for update;
  n := 0; ult := null;
  for u in select p.user_id from driver_profiles p where p.indep_status = 'active' and p.user_id > coalesce(desde, '00000000-0000-0000-0000-000000000000'::uuid)
            order by p.user_id limit tanda loop
    n := n + 1; ult := u;
    if not driver_papeles_vigentes(u) then perform driver_indep_al_dia(u); np := np + 1; end if;
  end loop;
  update papeles_barrido_marca set ultimo = case when n < tanda then null else ult::text end where k = 'activos';
  -- Quien ya cumple todo y sigue en el alta o en pausa por sus papeles (lo último en arreglarse fue la cuenta de pagos, que no dispara nada aquí): se
  -- activa. Por tandas rotativas (índice driver_profiles_indep_por_activar); a quien activa lo devuelve para su aviso.
  select nullif(m.ultimo, '')::uuid into desde from papeles_barrido_marca m where m.k = 'por_activar' for update;
  n := 0; ult := null;
  for u in select p.user_id from driver_profiles p
            where p.indep_status in ('applying', 'review', 'paused')
              and (p.indep_status in ('applying', 'review') or (p.indep_status = 'paused' and p.indep_status_reason ~ '^(papeles:|antecedentes$)'))
              and p.user_id > coalesce(desde, '00000000-0000-0000-0000-000000000000'::uuid)
            order by p.user_id limit tanda loop
    n := n + 1; ult := u;
    if driver_indep_requisitos(u) and driver_indep_al_dia(u) = 'active' then act := act || u; end if;
  end loop;
  update papeles_barrido_marca set ultimo = case when n < tanda then null else ult::text end where k = 'por_activar';
  return jsonb_build_object('documentos', nd, 'verificaciones', nc, 'pausados', np, 'activados', to_jsonb(act));
end $$;

-- ════════════════════ (6) Aviso: la verificación se retiró ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_antecedentes_retirada', 'tx', null, true, 'sin_push', true, true, 'delivery', null, '{"es":"Tu verificación de antecedentes se canceló","en":"Your background check was cancelled"}',
    '{"es":"El equipo de To''Latino canceló tu verificación de antecedentes. Para repartir como independiente necesitas una nueva: escríbenos desde Ayuda si tienes dudas.","en":"The To''Latino team cancelled your background check. To deliver as an independent driver you need a new one: write to us from Help if you have questions."}')
on conflict (key) do nothing;

commit;
