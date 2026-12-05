-- 0279 · Encargo 9w-12a · La consulta a la pasarela anota lo que halló en el sandbox (LAUNCH → 9w-12, 5780).
-- Idempotente; solo expande; nada se borra.
-- gateway_checks.found (0205) guarda el detalle de lo hallado y su forma la cuida gateway_checks_found_ok: el id de Stripe era letras, números y «_»
-- (tr_1Abc…). Los ids que hace el simulador llevan su llave, con guiones (tr_sim_drvpay-<pago>, po_sim_drvpo-<pago>-r1, re_sim_dev-…, pi_sim_tramo-<cobro>;
-- 9v ya los aceptaba en la búsqueda): la consulta del dinero del repartidor que los HALLABA no podía anotarse (gateway_checks_found_forma) y se cortaba
-- en el sandbox, justo en lo que se prueba antes de producción. Ahora el id admite también «-»; lo demás de la forma (estado, centavos, cuándo, tope de
-- 20 y de 8000 bytes, sin otras llaves) no cambia. Con Stripe de verdad nada cambia (sus ids no llevan guiones).
-- compatible: solo afloja un check (todo lo que valía sigue valiendo); la app anterior no cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

create or replace function gateway_checks_found_ok(f jsonb) returns boolean language plpgsql immutable as $$
declare e jsonb;
begin
  if f is null then return true; end if;
  if jsonb_typeof(f) <> 'array' or jsonb_array_length(f) > 20 or octet_length(f::text) > 8000 then return false; end if;
  for e in select * from jsonb_array_elements(f) loop
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if jsonb_typeof(e->'id') is distinct from 'string' or (e->>'id') !~ '^[a-z]{2,4}_[A-Za-z0-9_-]{3,200}$' then return false; end if;
    if (e->>'estado') is null or (e->>'estado') not in ('hecho', 'fallido', 'en_curso') then return false; end if;
    if jsonb_typeof(e->'centavos') is distinct from 'number' or (e->>'centavos') !~ '^[0-9]{1,12}$' then return false; end if;
    if e ? 'creado' and jsonb_typeof(e->'creado') <> 'null'
       and (jsonb_typeof(e->'creado') <> 'string' or (e->>'creado') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$') then return false; end if;
    if (select count(*) from jsonb_object_keys(e) k where k not in ('id', 'estado', 'centavos', 'creado')) > 0 then return false; end if;
  end loop;
  return true;
end $$;

-- El check usa la función: se vuelve a poner (valida las filas de antes, que ya cumplían la forma más estrecha).
alter table gateway_checks drop constraint if exists gateway_checks_found_forma;
alter table gateway_checks add constraint gateway_checks_found_forma check (gateway_checks_found_ok(found));

commit;
