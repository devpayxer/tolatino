-- compatible: tabla nueva y una función que da lo mismo que antes mientras la regla sea la de hoy (F-2: quién le paga el impuesto al estado).
-- El impuesto que cobra una venta con fecha lo guarda y lo paga To'Latino, en su propia línea. Quién lo paga es un dato por estado, en esta tabla y en ningún otro sitio: lo confirma el contador
-- y puede cambiar. Un cambio es una regla nueva desde una fecha y vale para los pedidos que nacen desde ahí: lo ya vendido se paga con la que tenía. Si lo paga el negocio, le llega con su dinero.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create table if not exists tax_remitters (
  id             bigint generated always as identity primary key,
  state          text not null check (state ~ '^[A-Z]{2}$'),
  quien          text not null check (quien in ('plataforma', 'negocio')),
  effective_from timestamptz not null default now(),
  reason         text not null check (char_length(reason) between 3 and 300),
  created_by     uuid references users (id), -- nula: la trajo una migración
  created_at     timestamptz not null default now()
);
create index if not exists tax_remitters_estado on tax_remitters (state, effective_from desc, id desc);
create or replace function tax_remitters_no_cambia() returns trigger language plpgsql as $$
begin
  raise exception 'tax_remitters es solo de inserción: un cambio es una regla nueva desde una fecha';
end $$;
drop trigger if exists tax_remitters_no_cambia on tax_remitters;
create trigger tax_remitters_no_cambia before update or delete on tax_remitters for each row execute function tax_remitters_no_cambia();
insert into tax_remitters (state, quien, effective_from, reason)
  select distinct c.state, 'plataforma', timestamptz '2026-01-01', 'Como en el plan de F-2; lo confirma el contador antes de los cobros reales' from cities c where not exists (select 1 from tax_remitters r where r.state = c.state);
-- El único sitio donde se decide. Un estado sin regla: lo guarda la plataforma, que es lo que se puede corregir después sin pedirle dinero a nadie.
create or replace function impuesto_lo_paga(p_estado text, p_cuando timestamptz) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select r.quien from tax_remitters r where r.state = p_estado and r.effective_from <= p_cuando order by r.effective_from desc, r.id desc limit 1), 'plataforma') $$;
create or replace function fogon_dinero(p_op bigint, out cobrado int, out devuelto int, out perdido int, out comision int, out impuesto int, out cargos int, out neto int) language sql stable security definer set search_path = public, pg_temp as $$
  with p as (select p.id, p.amount_cents as amt, greatest(0, p.fee_cents - coalesce(p.service_cents, 0)) as com, coalesce(p.service_cents, 0) as serv, case when impuesto_lo_paga(ci.state, p.created_at) = 'plataforma' then o.tax_cents else 0 end as tax, greatest(0, p.amount_cents - coalesce(o.delivery_cents, 0) - coalesce(o.tip_cents, 0)) as prod
               from payments p join operations o on o.id = p.operation_id join cities ci on ci.id = o.city_id where p.operation_id = p_op and p.kind = 'full' and p.transfer_group like 'fog-%' and p.status in ('captured', 'partially_refunded', 'refunded')),
  d as (select p.*, least(p.amt, coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and not r.keep_transfer /* esa la puso To'Latino */ and (r.status in ('pending', 'done') or r.status = 'failed' and r.outside_at is not null)), 0))::int as dev,
               coalesce((select sum(x.amount_cents) from disputes x where x.payment_id = p.id and x.status in ('lost', 'accepted')), 0)::int as lost from p),
  q as (select d.*, least(lost, amt - dev) as per, amt - dev - least(lost, amt - dev) as rest from d),
  -- Lo que se devuelve sale primero de los productos: el envío y la propina son enteros del negocio («nadie lo recibió» deja justo eso). Comisión, impuesto y cargos bajan con los productos; el negocio se queda con lo que resta, al centavo.
  v as (select q.*, coalesce(greatest(0, prod - dev - per)::numeric / nullif(prod, 0), 0) as f from q),
  w as (select v.*, round(com * f)::int as c1, round(tax * f)::int as t1, round(serv * f)::int as s1 from v)
  select amt, dev, per, least(c1, rest), least(t1, rest - least(c1, rest)), least(s1, rest - least(c1, rest) - least(t1, rest - least(c1, rest))), greatest(0, rest - c1 - t1 - s1) from w $$;
revoke all on function impuesto_lo_paga(text, timestamptz), fogon_dinero(bigint) from public;
grant execute on function impuesto_lo_paga(text, timestamptz), fogon_dinero(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
