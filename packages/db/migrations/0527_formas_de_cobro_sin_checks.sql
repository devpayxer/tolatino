-- 0527 · 22 dic · Contrato de formas de cobro, 3 de 3: las plantillas y los perfiles comprueban sus formas contra charge_kinds, y salen los tres checks con la
-- lista escrita a mano. El de items queda reemplazado por su llave ya validada (0526).
--   · charge_kinds_del_catalogo(): service_templates.svc_kind y cada clave de subcategory_profiles.kinds existen en charge_kinds y son del catálogo
--     (en_catalogo). Un arreglo con un NULL se rechaza, como antes; vacío entra (perfil solo de productos, 0519). Corre antes que la llave y con el mismo código
--     de los checks que reemplaza (check_violation, 23514). En items, una forma inventada pasa de 23514 a 23503 (la llave); ninguna pantalla lee ese
--     código: el validador del motor la rechaza antes.
--   · Orden: los disparadores primero, después los checks, y lo de items al final.
-- compatible: la app anterior escribe las mismas formas; lo que se suelta ya lo cumplen la llave y los disparadores de esta misma transacción.
-- Vuelta atrás: reponer los tres checks «not valid» con la lista de la 0093 (items) y la 0519 (plantillas y perfiles) más las claves que se hayan agregado
--   a charge_kinds, validarlos aparte y soltar los dos disparadores. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function charge_kinds_del_catalogo() returns trigger language plpgsql as $$
declare
  ks text[];
  mala text;
begin
  if tg_table_name = 'subcategory_profiles' then ks := new.kinds;
  else
    if new.svc_kind is null then return new; end if;  -- un producto (service_templates_kind_modulo)
    ks := array[new.svc_kind];
  end if;
  select coalesce(x.k, 'vacía') into mala from unnest(ks) as x(k)
   where not exists (select 1 from charge_kinds c where c.key = x.k and c.en_catalogo) limit 1;
  if found then
    raise exception 'La forma de cobro «%» no existe en el catálogo.', mala using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists subcategory_profiles_formas on subcategory_profiles;
create trigger subcategory_profiles_formas before insert or update of kinds on subcategory_profiles
  for each row execute function charge_kinds_del_catalogo();
drop trigger if exists service_templates_forma on service_templates;
create trigger service_templates_forma before insert or update of svc_kind on service_templates
  for each row execute function charge_kinds_del_catalogo();

select tolatino_privilegios();

alter table subcategory_profiles drop constraint if exists subcategory_profiles_kinds_ok;
alter table service_templates drop constraint if exists service_templates_svc_kind_check;
alter table items drop constraint if exists items_svc_kind_check;
commit;
