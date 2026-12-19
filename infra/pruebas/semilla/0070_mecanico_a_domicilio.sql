-- Semilla de pruebas · Auto C1 · Booking y pre-estimado A DOMICILIO en el sandbox. SOLO SANDBOX (regla 13: nunca corre contra producción).
-- ramon-mecanico-a-domicilio (semilla 0001: Hazleton, Pro, subcategoría NEG-AUTO-02 «Mecánico a domicilio» con sus servicios en w = 'dom' y radio
-- de 15 millas) no tenía el punto de su dirección: sin punto el servidor no sabe si llega (lib/lugar-auto.ts lugarDe es estricto con la zona) y
-- nadie podía reservarle a domicilio. Se le pone el punto de 580 N Wyoming St. Idempotente: solo si todavía no lo tiene.
begin;

update businesses set geo = st_geogfromtext('POINT(-75.9796 40.9602)')
 where id = 'ramon-mecanico-a-domicilio' and geo is null;

commit;
