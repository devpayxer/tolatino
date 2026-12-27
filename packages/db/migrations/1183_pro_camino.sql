-- 1183 · 24 dic · Profesionales (PR-2a, pieza D): el camino de cada subcategoría, como dato, y las citas de una vez.
--   · subcategory_profiles.path: caso, encargo, reparacion, proyecto, una_vez. Solo Profesionales lo lleva. Hoy decide una cosa: un precio fijo de una subcategoría «una_vez» se reserva,
--     se hace y se paga en la oficina, sin total por escrito (lib/pro-camino.ts). Los demás siguen el recorrido del caso hasta su mandato.
--   · La apostilla admite precio fijo. · Los avisos de una cita de una vez, sin «total» ni «trámite».
-- compatible: columna nueva; la app anterior guarda perfiles sin mandarla y la base pone «caso» en Profesionales. Avisos nuevos que ella no usa.
-- Vuelta atrás: la columna y los avisos pueden quedarse. Una cita de una vez ya reservada sigue siendo una consulta confirmada para la app anterior. No se borra nada. Idempotente.
begin;
set local lock_timeout = '5s';
alter table subcategory_profiles add column if not exists path text;
alter table subcategory_profiles drop constraint if exists subcategory_profiles_path_check;
alter table subcategory_profiles add constraint subcategory_profiles_path_check check (path in ('caso', 'encargo', 'reparacion', 'proyecto', 'una_vez'));

create or replace function subcategory_profiles_camino() returns trigger language plpgsql as $$
declare cat text;
begin
  select category_id into cat from subcategories where id = new.subcategory_id;
  if cat = 'NEG-PRO' then new.path := coalesce(new.path, 'caso');
  elsif new.path is not null then raise exception 'Solo Profesionales tiene camino (%).', new.subcategory_id using errcode = 'check_violation'; end if;
  return new;
end $$;
drop trigger if exists subcategory_profiles_camino on subcategory_profiles;
create trigger subcategory_profiles_camino before insert or update of path, subcategory_id on subcategory_profiles for each row execute function subcategory_profiles_camino();

-- Solo lo que nadie ha tocado (sin camino todavía): correrla otra vez no pisa lo que el equipo cambió.
update subcategory_profiles set kinds = array['fijo'] || kinds where subcategory_id = 'NEG-PRO-16' and path is null and not ('fijo' = any(kinds));
update subcategory_profiles p set path = coalesce(v.path, 'caso')
  from subcategories s left join (values ('16', 'una_vez'), ('60', 'una_vez'), ('17', 'encargo'), ('18', 'encargo'), ('39', 'encargo'), ('40', 'encargo'), ('41', 'encargo'), ('43', 'encargo'), ('44', 'encargo'),
    ('46', 'reparacion'), ('47', 'reparacion'), ('48', 'reparacion'), ('22', 'proyecto'), ('23', 'proyecto'), ('26', 'proyecto'), ('38', 'proyecto'), ('42', 'proyecto'), ('45', 'proyecto'), ('51', 'proyecto'),
    ('56', 'proyecto'), ('57', 'proyecto'), ('58', 'proyecto'), ('59', 'proyecto')) v(n, path) on s.id = 'NEG-PRO-' || v.n
 where p.subcategory_id = s.id and s.category_id = 'NEG-PRO' and p.path is null;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('pro_una_hecha', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"Tu cita terminó","en":"Your appointment is done"}',
    '{"es":"{negocio} marcó tu cita del {dia} como hecha. Si no fue así, ábrela y pide ayuda.","en":"{negocio} marked your {dia} appointment as done. If that is not right, open it and ask for help."}'),
  ('pro_una_nollego', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Marcaron que no llegaste","en":"You were marked as a no-show"}',
    '{"es":"{negocio} marcó que no llegaste a tu cita del {dia}. No te cuesta nada. Si sí estuviste, ábrela y dilo.","en":"{negocio} marked that you did not come to your {dia} appointment. It costs you nothing. If you were there, open it and say so."}'),
  ('biz_pro_una_cita', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Nueva cita","en":"New appointment"}',
    '{"es":"{cliente} pide una cita el {dia} a las {hora}{con}. Responde en {min} minutos.","en":"{cliente} asks for an appointment on {dia} at {hora}{con}. Reply within {min} minutes."}'),
  ('biz_pro_una_cx', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Cita cancelada","en":"Appointment canceled"}',
    '{"es":"{cliente} canceló su cita del {dia} a las {hora}.","en":"{cliente} canceled their {dia} appointment at {hora}."}'),
  ('biz_pro_una_siestuve', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Dice que sí estuvo","en":"They say they were there"}',
    '{"es":"{cliente} dice que sí estuvo en su cita del {dia}. Quedó como hecha, con lo que dijo cada uno.","en":"{cliente} says they were at the {dia} appointment. It is now marked as done, with what each of you said."}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
