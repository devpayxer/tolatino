-- compatible: columnas con valor de fábrica, dos tablas nuevas y una función; la app anterior no las usa (F-3, las pantallas del Fogón). Plan: docs/diseno/plan/fogon-f3.md.
--   · fogon_apartados.hora_puesta: la hora la puso el sistema para guardar la cantidad mientras la persona elige. Así no se paga.
--   · fogones.cancelada_equipo: la canceló el equipo de To'Latino desde el Super Admin.   · fogon_hechas: cuántas van hechas de cada producto, por día.
--   · fogon_avisame: quien pidió, al pagar, que le avisen de los próximos Fogones de un negocio.   · fogones.avisada_at: ya se avisó que abrió.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table fogon_apartados add column if not exists hora_puesta boolean not null default false;
alter table fogones add column if not exists cancelada_equipo boolean not null default false;
alter table fogones add column if not exists avisada_at timestamptz;
create table if not exists fogon_hechas (
  producto_id bigint not null references fogon_productos (id) on delete cascade, -- un borrador se guarda entero cada vez; con pedidos dentro, sus productos no se borran
  dia_id      bigint not null references fogon_dias (id) on delete cascade,
  city_id     text not null references cities (id),
  hechas      integer not null default 0 check (hechas >= 0 and hechas <= 100000),
  updated_at  timestamptz not null default now(),
  primary key (producto_id, dia_id)
);
create index if not exists fogon_hechas_dia_idx on fogon_hechas (dia_id);
create table if not exists fogon_avisame (
  business_id text not null references businesses (id),
  user_id     uuid not null references users (id),
  city_id     text not null references cities (id),
  created_at  timestamptz not null default now(),
  ended_at    timestamptz,
  primary key (business_id, user_id)
);
create index if not exists fogon_avisame_persona_idx on fogon_avisame (user_id);
create index if not exists fogones_por_avisar_idx on fogones (abre_at) where estado = 'programada' and avisada_at is null and not privada;
-- Lo que queda de toda la venta: lo de un grupo compartido se cuenta una vez, no por cada producto.
create or replace function fogon_quedan_total(p_fogon bigint) returns integer language sql stable as $$
  select coalesce(sum(case when g is null then n else least(n, libre) end), 0)::int from (
    select p.grupo_id as g, sum(fogon_quedan(p.id)) as n, greatest(0, (min(gr.hay - gr.apartado - gr.vendido) / min(p.grupo_usa)))::int as libre
      from fogon_productos p left join fogon_grupos gr on gr.id = p.grupo_id where p.fogon_id = p_fogon and p.suelto group by p.grupo_id) x $$;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, t.pref, false, 'nunca', t.push, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values ('fog_abre', 'tx', '{"es":"Ya puedes pedir","en":"Orders are open"}', '{"es":"{negocio} prendió su Fogón: {titulo}. Pide hasta el {cierra}.","en":"{negocio} started a Fogón: {titulo}. Order by {cierra}."}')) v (key, grp, title, body) join notif_templates t on t.key = 'nov_oferta_seguidores'
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
