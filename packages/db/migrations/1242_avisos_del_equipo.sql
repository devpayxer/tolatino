-- 1242 · Equipo E-3 (docs/diseno/plan/carril-equipo.md) · LOS AVISOS DEL NEGOCIO LE LLEGAN A QUIEN PUEDE ATENDERLOS.
-- Antes iban solo a los dueños. Desde aquí una sola función dice a quién:
--   notif_templates.biz_parte   la parte del panel que abre ese aviso (null = solo el dueño: plan, cobros, sanciones, licencias, textos de To'Latino).
--   notif_templates.biz_suyo    es de algo que ya lleva alguien (su cita confirmada, su conversación): va al dueño y a esa persona, no a todos.
--   member_notif_prefs          lo que apaga CADA persona, sin tocar lo de otra; «turno» = también fuera de mi turno.
--   notifications.member_id     por cuál persona del equipo le llegó: al leerlo y al mandarlo se mira que siga siendo suyo (aviso_vive).
--   avisos_equipo()             las personas a las que les toca un aviso hoy, si es la dueña, si es la asignada y si está fuera de su turno.
--   aviso_vive()                ¿ese aviso todavía es de esa persona? Quien ya no está, o perdió la parte, no lo ve, no le cuenta y no le sale.
-- Lo que un negocio tenía apagado se copia a cada dueño: para el dueño no cambia nada.
-- compatible: solo agrega. La app de antes sigue leyendo business_notif_prefs (no se toca) y no manda member_id (null = como siempre).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table notif_templates add column if not exists biz_parte text, add column if not exists biz_suyo boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'notif_templates_biz_parte_check') then
    alter table notif_templates add constraint notif_templates_biz_parte_check check (biz_parte is null or biz_parte in ('page', 'ord', 'msg', 'cat', 'evt', 'dlv', 'pay', 'team'));
  end if;
end $$;
comment on column notif_templates.biz_parte is 'Aviso del negocio: la parte del panel que lo abre; le llega a quien la tiene. Null = solo el dueño.';
comment on column notif_templates.biz_suyo is 'Aviso de algo que ya lleva una persona: el dueño y ella (si puede recibirlo); si no, todos los de la parte.';

-- Hoy y pedidos: lo que se atiende en Hoy.
update notif_templates set biz_parte = 'ord' where biz_pref in ('pedidos', 'citas', 'reservas') or key in (
  'biz_help', 'biz_help_cita', 'biz_help_devuelto', 'biz_help_rev', 'biz_vis_help', 'biz_fe_help', 'biz_sal_help', 'biz_sal_help_rev', 'biz_cx_equipo', 'biz_dlv_camino',
  'biz_enc_camino', 'biz_enc_cx', 'biz_enc_prep', 'biz_enc_tarde', 'biz_enc_tarjeta', 'biz_salida_sin_salir', 'em_tomada', 'pq_cerrado', 'pz_cerrado', 'evp_nueva', 'evp_biz_vence');
update notif_templates set biz_parte = 'msg' where biz_pref = 'mensajes' or key = 'compa_te_paso';
update notif_templates set biz_parte = 'cat' where biz_pref = 'inventario' or key = 'biz_job';
update notif_templates set biz_parte = 'page' where biz_pref = 'resenas' or key = 'biz_cupon_canje';
update notif_templates set biz_parte = 'team' where biz_pref = 'equipo';
-- Eventos, menos lo que trae un motivo escrito por To'Latino (congelar la venta, ajustes, sanciones): eso es del dueño.
update notif_templates set biz_parte = 'evt' where key in ('evt_aforo90', 'evt_venta', 'puerta_aforo', 'puerta_incidencia', 'evt_aprobado', 'evt_revision', 'evt_devolucion');
-- Lo que ya lleva alguien.
update notif_templates set biz_suyo = true where key in (
  'biz_msg', 'compa_te_paso', 'biz_cita_ok', 'biz_cita_cx', 'biz_cita_tarde', 'biz_cita_espera', 'biz_cita_alt_ok', 'biz_cita_prop_no', 'biz_cita_prop_fin', 'biz_cita_trabajo', 'biz_cita_sinmarcar',
  'biz_cita_cerrada_sola', 'biz_cita_noatendio', 'biz_cita_nollego', 'biz_cita_pagada', 'biz_est_ok', 'biz_xtra_ok', 'biz_xtra_no', 'biz_pro_ok', 'biz_pro_no', 'biz_pro_cx',
  'biz_sal_alt_ok', 'biz_sal_cx', 'biz_sal_tarde', 'biz_sal_prop_no', 'biz_sal_noatendio', 'biz_sal_seg_ok', 'biz_sal_sinmarcar');

create table if not exists member_notif_prefs (
  member_id uuid not null references business_members(id),
  pref text not null check (pref in ('pedidos', 'citas', 'reservas', 'eventos', 'resenas', 'mensajes', 'equipo', 'inventario', 'turno')),
  off boolean not null,
  updated_at timestamptz not null default now(),
  primary key (member_id, pref)
);
comment on table member_notif_prefs is 'Lo que cada persona del equipo apagó de los avisos de ese negocio. «turno» con off = false: también fuera de su turno.';
insert into member_notif_prefs (member_id, pref, off)
  select m.id, p.pref, true from business_notif_prefs p join business_members m on m.business_id = p.business_id and m.kind = 'owner' and m.status = 'active'
   where p.off and p.pref <> 'pagos' on conflict do nothing;

/* ¿Está en su turno? Su horario propio (0 = domingo, [entra, sale] en horas) o, si va con el del negocio, si el negocio está abierto. Sin horario puesto, sí. */
create or replace function equipo_en_turno(p_member uuid) returns boolean
language sql stable as $$
  select case
    when not m.same_as_business_hours and jsonb_typeof(m.weekly_schedule) = 'array' then coalesce((
      select h.v >= (d->>0)::numeric and h.v < (d->>1)::numeric
        from (select m.weekly_schedule -> extract(dow from l.t)::int as d, extract(hour from l.t) + extract(minute from l.t) / 60.0 as v) h where jsonb_typeof(d) = 'array'), false)
    when not exists (select 1 from business_hours b where b.business_id = m.business_id and b.module = '') then true
    else negocio_abierto(m.business_id, l.t) end
  from business_members m join businesses n on n.id = m.business_id left join cities c on c.id = n.city_id
  cross join lateral (select (now() at time zone coalesce(c.timezone, 'America/New_York'))::timestamp as t) l
  where m.id = p_member;
$$;

/* A quién le toca este aviso HOY. La dueña siempre. Quien tiene la parte, si el aviso no es de algo que ya lleva otra persona. La asignada (de la cita, o la de la
   conversación en p_asignada), si tiene la parte. Quien renta un espacio, solo lo suyo. Lo que cada quien apagó no le llega. */
create or replace function avisos_equipo(p_negocio text, p_tpl text, p_ref_kind text, p_ref_id text, p_asignada uuid default null)
returns table (user_id uuid, member_id uuid, duena boolean, asignada boolean, fuera boolean)
language sql stable as $$
  with t as (select biz_parte, biz_pref, biz_suyo from notif_templates where key = p_tpl),
  asg as (
    select o.member_id from operations o where p_ref_kind = 'appointment' and o.number = p_ref_id and o.business_id = p_negocio
    union all select o.member_id from help_requests h join operations o on o.id = h.operation_id where p_ref_kind = 'help' and h.number = p_ref_id and h.business_id = p_negocio),
  e as (
    select q.user_id, q.member_id, q.kind, q.kind = 'owner' as duena,
           q.kind = 'owner' or (t.biz_parte is not null and q.partes && array['all', t.biz_parte]) as puede,
           (q.member_id in (select a.member_id from asg a where a.member_id is not null) or coalesce(q.user_id = p_asignada, false)) as asignada,
           t.biz_suyo as suyo, t.biz_pref as pref
      from equipo_hoy q cross join t where q.business_id = p_negocio),
  s as (select coalesce(bool_or(e.asignada and e.puede), false) as hay from e)
  select distinct on (e.user_id) e.user_id, e.member_id, e.duena, e.asignada,
         not e.duena and not exists (select 1 from member_notif_prefs p where p.member_id = e.member_id and p.pref = 'turno' and not p.off) and not equipo_en_turno(e.member_id)
    from e cross join s
   where e.puede and (e.duena or e.asignada or (e.kind <> 'renter' and not (e.suyo and s.hay)))
     and not exists (select 1 from member_notif_prefs p where p.member_id = e.member_id and p.pref = e.pref and p.off)
   order by e.user_id, e.duena desc, e.asignada desc;
$$;
comment on function avisos_equipo(text, text, text, text, uuid) is 'A quién del equipo le toca un aviso del negocio hoy (guardián avisosDelEquipo). La única lista.';

/* ¿Sigue siendo suyo? Sin persona del equipo (un aviso de su propia cuenta), sí. */
create or replace function aviso_vive(p_member uuid, p_tpl text) returns boolean
language sql stable as $$
  select p_member is null or exists (
    select 1 from equipo_hoy e join notif_templates t on t.key = p_tpl
     where e.member_id = p_member and (e.kind = 'owner' or (t.biz_parte is not null and e.partes && array['all', t.biz_parte])));
$$;
comment on function aviso_vive(uuid, text) is 'El aviso de un negocio sigue siendo de esa persona: sigue en el equipo y con la parte que lo abre.';

select tolatino_privilegios();
-- Lo de la tabla grande, al final y sin recorrerla: las reglas entran NOT VALID (las valida la 1244) y el índice va aparte (1243).
alter table notifications add column if not exists member_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'notifications_member_id_fkey') then
    alter table notifications add constraint notifications_member_id_fkey foreign key (member_id) references business_members(id) on delete cascade not valid;
  end if;
end $$;
alter table notifications drop constraint if exists notifications_push_status_check;
alter table notifications add constraint notifications_push_status_check check (push_status in ('no', 'pendiente', 'enviado', 'fallo', 'sin_app', 'apagado', 'silencio', 'pruebas', 'turno')) not valid;
alter table notifications drop constraint if exists notifications_sms_status_check;
alter table notifications add constraint notifications_sms_status_check check (sms_status in ('sin_promo', 'entregado', 'no', 'pruebas', 'pendiente', 'enviado', 'fallo', 'silencio', 'apagado', 'sin_proveedor', 'baja', 'respaldo', 'ahorrado', 'turno')) not valid;
commit;
