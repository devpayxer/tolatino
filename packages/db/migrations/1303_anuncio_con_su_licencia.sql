-- 24 dic · Seguridad · S-58 (segunda parte). La licencia que hace falta para publicar un anuncio (un carro; una propiedad donde su subcategoría la pide).
--   · anuncio_permitido(negocio, 'auto' | 'inm') dice si sus anuncios salen y reciben solicitudes HOY. Se decide por el anuncio, no por la categoría que tenga el negocio. Nada se borra ni cambia
--     de estado: se pregunta en cada consulta, así que al vencer dejan de salir solos y vuelven solos al renovarla.
--   · negocios_sin_anuncios(tipo, ciudad): los que hoy no pueden, una vez por consulta (Buscar).
--   · La renovación enviada a tiempo, con su prueba (el número de trámite que da el estado, licenses.renovacion_num, o el número nuevo de la licencia): licenses.gracia_hasta, hasta 10 días después de
--     vencer. Decir «Ya la renové» sin ese número no da ningún día. La calcula solo la base (el disparador), cuando la licencia todavía valía; se borra cuando el equipo decide.
--     Solo sirve para seguir publicado: ni el sello, ni quién atiende, ni el licor, ni Niños la miran (guardián anuncioConSuLicencia).
-- compatible: tres columnas nuevas con valor nulo, funciones, dos disparadores y plantillas nuevas. Vuelta atrás: la app de antes no las lee. Idempotente.
begin;
set local lock_timeout = '5s';

insert into license_rules (license_class, scope, kind) select 'dealer_autos', 'PA', 'pa_dealer' where exists (select 1 from license_kinds where key = 'pa_dealer') on conflict do nothing;

alter table licenses add column if not exists renovada_at timestamptz;
alter table licenses add column if not exists gracia_hasta date;
alter table licenses add column if not exists renovacion_num text;
alter table licenses drop constraint if exists licenses_renovacion_num_ok;
alter table licenses add constraint licenses_renovacion_num_ok check (renovacion_num ~ '^[A-Za-z0-9 #./-]{3,40}$' and renovacion_num ~ '[0-9]');
comment on column licenses.renovacion_num is 'El número de trámite de la renovación que da el estado, como lo escribió el negocio. Lo ven solo su panel y el equipo, que lo comprueba. Se borra cuando el equipo decide.';
comment on column licenses.renovada_at is 'Cuándo dijo el negocio «Ya la renové» (la escribe la app).';
comment on column licenses.gracia_hasta is 'Hasta qué día (en su ciudad) sigue publicado, sin sello, mientras se revisa la renovación enviada antes de vencer. Solo la escribe el disparador licenses_gracia.';

create or replace function licenses_gracia() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.gracia_hasta := null; return new; end if;
  if current_user = 'tolatino_app' then new.gracia_hasta := old.gracia_hasta; end if;
  -- El equipo decidió (toda decisión suya escribe checked_at y cierra el caso), hay fecha nueva, se quitó o ya no es la misma: se acabó. Verificarla sin fecha nueva dice que vale la de hoy, no la
  -- renovación: queda hasta su fecha.
  if new.checked_at is distinct from old.checked_at or (new.expires_on is not null and new.expires_on is distinct from old.expires_on) or new.status not in ('review', 'valid') or new.kind <> old.kind or new.business_id <> old.business_id
     or new.member_id is distinct from old.member_id or new.city_id <> old.city_id or new.state is distinct from old.state then
    new.gracia_hasta := null; new.renovacion_num := null; return new;
  end if;
  -- Solo empieza si la licencia valía justo antes de este cambio. Repetirlo da el mismo día: no se alarga.
  if old.member_id is null and licencia_vale(old.id) and not exists (select 1 from license_kinds k where k.key = old.kind and k.alcohol) then
    if new.number is distinct from old.number or new.issued_by is distinct from old.issued_by then
      new.gracia_hasta := least(fecha_en_ciudad(old.city_id, now()), old.expires_on) + 10; -- otro número: el sello se quita hoy
    elsif new.renovada_at is distinct from old.renovada_at and new.renovacion_num is not null and not old.recomprobar and regexp_replace(upper(new.renovacion_num), '[^A-Z0-9]', '', 'g') is distinct from regexp_replace(upper(old.number), '[^A-Z0-9]', '', 'g') then -- sin el número de trámite, en pausa el día que vence
      new.gracia_hasta := old.expires_on + 10;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists licenses_gracia on licenses;
create trigger licenses_gracia before insert or update on licenses for each row execute function licenses_gracia();

-- En plpgsql y con la del negocio en una sola consulta (la de una persona, solo donde su regla lo admite): Buscar lo pregunta por cada dealer de la ciudad. Lo mismo que permiso_vigente, 30 veces
-- más rápido; la prueba anuncio-licencia comprueba que dicen lo mismo en todos los negocios.
create or replace function permiso_para_anunciar(p_business text, p_class text, p_at timestamptz default now()) returns boolean language plpgsql stable as $$
declare
  st text := (select c.state from businesses b join cities c on c.id = b.city_id where b.id = p_business);
  sc text := case when exists (select 1 from license_rules x where x.license_class = p_class and x.scope = st) then st else 'US' end;
begin
  if exists (select 1 from license_rules r join licenses l on l.business_id = p_business and l.kind = r.kind and l.member_id is null join cities lc on lc.id = l.city_id join license_kinds k on k.key = l.kind and not k.alcohol
              where r.license_class = p_class and r.status = 'on' and r.scope = sc and ((r.scope = 'US' and not k.local_issuer) or coalesce(l.state, lc.state) = st)
                and (l.gracia_hasta >= fecha_en_ciudad(l.city_id, p_at) or (l.status = 'valid' and licencia_vale(l.id, p_at)))) then return true; end if;
  return exists (select 1 from license_rules r where r.license_class = p_class and r.status = 'on' and r.persona_basta) and permiso_vigente(p_business, p_class, p_at);
end $$;

create or replace function anuncio_permitido(p_business text, p_tipo text, p_at timestamptz default now()) returns boolean language sql stable as $$
  select case p_tipo
    when 'auto' then permiso_para_anunciar(p_business, 'dealer_autos', p_at)
    when 'inm' then not exists (select 1 from businesses b join subcategorias_piden_permiso p on p.subcategory_id = any (b.subcategory_ids)
                                 where b.id = p_business and not (b.created_at < p.control_at and (p.control_grace_until is null or p_at < p.control_grace_until))
                                   and not permiso_para_anunciar(p_business, p.license_need, p_at))
    else false end
$$;

create index if not exists vehicle_listings_ciudad_negocio_idx on vehicle_listings (city_id, business_id) where status in ('lot', 'pending');
create index if not exists property_listings_ciudad_negocio_idx on property_listings (city_id, business_id) where status in ('available', 'pending');
create or replace function negocios_sin_anuncios(p_tipo text, p_city text) returns text[] language sql stable as $$
  select coalesce(array_agg(x.id), '{}') from (
    select v.business_id as id from vehicle_listings v where p_tipo = 'auto' and v.city_id = p_city and v.status in ('lot', 'pending') group by 1
    union select p.business_id from property_listings p where p_tipo = 'inm' and p.city_id = p_city and p.status in ('available', 'pending') group by 1) x
   where not anuncio_permitido(x.id, p_tipo)
$$;

-- La novedad ligada a un carro sale solo si el carro puede salir.
create or replace function novedad_permitida(p_item bigint) returns boolean language plpgsql stable as $$
begin
  return not exists (select 1 from items i where i.id = p_item
                        and (i.template_id = any (plantillas_con_control()) or cardinality(subcategorias_en_permiso()) > 0)
                        and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))
     and not exists (select 1 from vehicle_listings v where v.item_id = p_item and not anuncio_permitido(v.business_id, 'auto'));
end $$;

-- Lo que dice la tarjeta («12 carros en el lote») es un derivado que el barrido rehace cada día (derived_on), así que al vencer se pone solo. Si cambia la licencia, se rehace en la siguiente vuelta.
create or replace function licenses_tarjeta_dealer() returns trigger language plpgsql as $$
begin
  -- Primero el negocio y luego sus ajustes, en el orden de lib/autos.ts. Sin mirar si ya estaba en null: si el barrido lo está rehaciendo, esto lo espera y lo vuelve a marcar.
  perform 1 from dealer_settings where business_id = new.business_id; if not found then return null; end if;
  perform 1 from businesses where id = new.business_id for key share;
  update dealer_settings set derived_on = null where business_id = new.business_id;
  return null;
end $$;
drop trigger if exists licenses_tarjeta_dealer on licenses;
create trigger licenses_tarjeta_dealer after insert or update on licenses for each row execute function licenses_tarjeta_dealer();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('vis_lic_vencida', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"La licencia de {negocio} no está al día","en":"{negocio}’s license is not current"}',
   '{"es":"Tu solicitud {num} del {cuando} sigue en pie. Si prefieres cancelarla, no te cuesta nada.","en":"Your {cuando} request {num} still stands. If you would rather cancel, it is free."}'),
  ('vis_lic_renovada', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"{negocio} ya tiene su licencia al día","en":"{negocio}’s license is current again"}',
   '{"es":"Tu solicitud {num} del {cuando} sigue igual.","en":"Your {cuando} request {num} stays the same."}'),
  ('biz_vis_lic', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Tu licencia no está al día y tienes una solicitud confirmada","en":"Your license is not current and you have a confirmed request"}',
   '{"es":"La solicitud {num} del {cuando} sigue en pie, y también se lo decimos a {cliente}. No entran solicitudes nuevas de tus carros hasta que verifiquemos tu licencia.","en":"The {cuando} request {num} still stands, and we let {cliente} know too. No new requests come in for your cars until we verify your license."}'),
  ('vis_lic_fin', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"Tu solicitud a {negocio} venció","en":"Your request to {negocio} expired"}',
   '{"es":"{negocio} no puede confirmar solicitudes ahora: su licencia no está al día. Tu solicitud {num} venció y no se cobró nada.","en":"{negocio} can’t confirm requests right now: its license is not current. Your request {num} expired and nothing was charged."}'),
  ('biz_vis_lic_fin', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Una solicitud venció porque tu licencia no está al día","en":"A request expired because your license is not current"}',
   '{"es":"La solicitud {num} de {cliente} ({cuando}) venció sin confirmarse y la hora quedó libre. Renueva tu licencia en Tu página › Tus licencias.","en":"Request {num} from {cliente} ({cuando}) expired without being confirmed and the time is free again. Renew your license in Your page › Your licenses."}'),
  ('biz_licencia_gracia', 'biz', null, false, 'nunca', true, false, 'negocio', false, null, '{"es":"Tu licencia venció y revisamos tu renovación","en":"Your license expired and we are reviewing your renewal"}',
   '{"es":"«{licencia}» de {negocio} venció el {fecha}. Tus carros siguen en tu página, sin el sello, hasta el {hasta}. Si para entonces no está verificada, quedan en pausa.","en":"“{licencia}” for {negocio} expired on {fecha}. Your cars stay on your page, without the seal, until {hasta}. If it is not verified by then, they are paused."}')
on conflict (key) do nothing;
-- Los dos de una solicitud los abre quien lleva Hoy (S-149); el de la licencia en gracia es solo del dueño.
update notif_templates set biz_parte = 'ord' where key in ('biz_vis_lic', 'biz_vis_lic_fin') and biz_parte is null;
select tolatino_privilegios();
commit;
