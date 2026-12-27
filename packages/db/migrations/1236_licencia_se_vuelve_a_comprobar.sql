-- 1236 · 24 dic · Ninguna licencia «no vence» (docs/diseno/plan/carril-confianza.md §6; permisos). El documento que no trae vencimiento lleva una fecha en que se vuelve a comprobar.
--   · licenses.recomprobar: qué es expires_on. Falso (de fábrica) = la fecha del documento. Verdadero = el día en que To'Latino la vuelve a comprobar: 12 meses después de verificarla como
--     mucho, en su ciudad. Desde ese día deja de valer igual que una vencida: licencia_vale no cambia (mira expires_on).
--   · licenses_vencimiento_recomprobar (disparador): sin fecha no hay marca, y el rol de la app no pasa de los 12 meses ni la pone en una de licor. Corre después de licenses_vencimiento
--     (0532), que borra la fecha al cambiar el número.
--   · license_kinds_todas_con_fecha (disparador): el rol de la app no marca un tipo como «no vence». Si alguno lo estaba, se le quita, y las suyas sin fecha empiezan sus 30 días (1235).
--   · Avisos biz_licencia_comprobar_30, _7, _1 y _vencida: los mismos momentos, con «se vuelve a comprobar».
-- compatible: una columna con valor de fábrica, tres funciones y dos disparadores nuevos. Las licencias de antes siguen como están. La app anterior solo pierde el interruptor «no vence».
-- Vuelta atrás: drop trigger licenses_vencimiento_recomprobar on licenses; drop trigger license_kinds_todas_con_fecha on license_kinds. La columna se queda.
--   La app anterior no la escribe: al volver a ella, `update licenses set recomprobar = false` y después el drop, para que una fecha real no choque con el tope.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table licenses add column if not exists recomprobar boolean not null default false;

-- Lo más lejos que puede quedar esa fecha si se verifica hoy: 12 meses, en la ciudad. La preguntan el disparador y las pantallas del equipo.
create or replace function licencia_comprobar_hasta(p_ciudad text) returns date language sql stable as $$
  select (fecha_en_ciudad(p_ciudad, now()) + interval '12 months')::date
$$;

create or replace function licenses_vencimiento_recomprobar() returns trigger language plpgsql as $$
begin
  if new.expires_on is null then new.recomprobar := false; end if;
  if current_user = 'tolatino_app' and new.recomprobar and (tg_op = 'INSERT' or not old.recomprobar or new.expires_on is distinct from old.expires_on)
     and (new.expires_on > licencia_comprobar_hasta(new.city_id) or exists (select 1 from license_kinds k where k.key = new.kind and k.alcohol)) then
    raise exception 'licenses: sin vencimiento en el documento, se vuelve a comprobar a los 12 meses como mucho' using errcode = 'check_violation', constraint = 'licenses_recomprobar';
  end if;
  return new;
end $$;
drop trigger if exists licenses_vencimiento_recomprobar on licenses;
create trigger licenses_vencimiento_recomprobar before insert or update on licenses for each row execute function licenses_vencimiento_recomprobar();

update license_kinds set no_vence = false where no_vence;
create or replace function license_kinds_todas_con_fecha() returns trigger language plpgsql as $$
begin
  if current_user = 'tolatino_app' and new.no_vence and (tg_op = 'INSERT' or not old.no_vence) then
    raise exception 'license_kinds: ningún tipo queda sin fecha' using errcode = 'check_violation', constraint = 'license_kinds_con_fecha';
  end if;
  return new;
end $$;
drop trigger if exists license_kinds_todas_con_fecha on license_kinds;
create trigger license_kinds_todas_con_fecha before insert or update on license_kinds for each row execute function license_kinds_todas_con_fecha();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('biz_licencia_comprobar_30', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia se vuelve a comprobar el {fecha}","en":"Your license gets checked again on {fecha}"}',
    '{"es":"«{licencia}» de {negocio} no trae vencimiento: se vuelve a comprobar el {fecha}. Mira que su número esté al día en Tu página › Tus licencias.","en":"“{licencia}” for {negocio} has no expiration date: it gets checked again on {fecha}. Make sure its number is up to date in Your page › Your licenses."}'),
  ('biz_licencia_comprobar_7', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia se vuelve a comprobar el {fecha}","en":"Your license gets checked again on {fecha}"}',
    '{"es":"«{licencia}» de {negocio} se vuelve a comprobar el {fecha}. Después de ese día, si no está comprobada, los servicios que la piden dejan de salir.","en":"“{licencia}” for {negocio} gets checked again on {fecha}. After that day, if it hasn’t been checked, the services that need it stop showing."}'),
  ('biz_licencia_comprobar_1', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Falta volver a comprobar tu licencia","en":"Your license still needs its new check"}',
    '{"es":"«{licencia}» de {negocio} se vuelve a comprobar el {fecha}. Al terminar ese día, los servicios que la piden dejan de salir hasta que se compruebe.","en":"“{licencia}” for {negocio} gets checked again on {fecha}. When that day ends, the services that need it stop showing until it is checked."}'),
  ('biz_licencia_comprobar_vencida', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia dejó de contar: toca comprobarla","en":"Your license stopped counting: it needs a new check"}',
    '{"es":"«{licencia}» de {negocio} se tenía que volver a comprobar el {fecha}. Los servicios que la piden ya no salen en tu página. Pide que la comprueben en Tu página › Tus licencias.","en":"“{licencia}” for {negocio} was due for a new check on {fecha}. The services that need it no longer show on your page. Ask for the check in Your page › Your licenses."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
