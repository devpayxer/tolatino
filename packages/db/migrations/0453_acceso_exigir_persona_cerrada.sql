-- 0453 · Seguridad · S-21 · acceso_exigir_persona (0391) responde siempre sí o no: cada comparación cerrada, nunca nulo.
-- La exige al empezar cada función security definer que escribe por una persona (antecedentes_cancelar, driver_indep_al_dia, alcohol_edad_declarar,
-- alcohol_id_registrar, alcohol_ramp_subir, alcohol_ramp_retirar). Pasa el dueño (migraciones, semilla, pruebas), el equipo o el sistema declarados en
-- la transacción (lib/acceso-db.ts) o la propia persona (usuario:<ella>). Sin declaración, con una declaración de otra forma (negocio:<id>) o con un
-- id mal armado, acceso_usuario() es nulo: la comparación se cierra con «is not distinct from» y el conjunto con coalesce(…, false), así que la
-- función rechaza (42501). Es la misma forma que ya usan las comprobaciones propias de las de alcohol (0440, 0443).
-- Quién la llama, todos ya declaran: la persona con su sesión (usuario: antecedentes_cancelar en lib/repartidor-papeles.ts, alcohol-edad, alcohol-id,
-- alcohol-entrega), el barrido y la purga (sistema), el equipo (equipo:<id>), y los disparadores de driver_documents / driver_background_checks, que
-- corren detrás de una escritura que ya pasó la política (usuario o equipo/sistema declarados). Guardián rlsTablasDelicadas (4c); al revés:
-- pruebas/alreves/alrevesRls.cjs (sin declarar y como negocio, driver_indep_al_dia se niega; la persona, lo suyo, pasa).
-- compatible: misma firma y mismo resultado para quien declara; la app anterior ya declara en cada llamada (o entra como el dueño, que pasa siempre).
-- Vuelta atrás: el cuerpo de 0391 con «acceso_usuario() = p_usuario» y la ruta de 0392 (no recomendable: deja pasar la llamada sin declarar).
-- Nada de datos cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function acceso_exigir_persona(p_usuario uuid, p_que text) returns void language plpgsql stable set search_path = public, pg_temp as $$
begin
  if not coalesce(acceso_es_dueno() or acceso_ve_todo() or (p_usuario is not null and acceso_usuario() is not distinct from p_usuario), false) then
    raise exception 'acceso: % la llama solo la persona (lo suyo), el equipo o el sistema (declarado en esta transacción)', p_que using errcode = '42501';
  end if;
end $$;

commit;
