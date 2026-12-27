-- Seguridad · S-36 · Cinco subcategorías más en la lista de la 0805, porque dicen algo del dinero, del estatus o del cuerpo de la persona: financiar un carro con ITIN
-- (NEG-DEALER-06), una casa con ITIN o sin crédito (NEG-INMUEBLE-22), casa de empeño (NEG-TIENDA-19), depilación láser (NEG-BELL-22) y control de peso (NEG-BELL-36).
-- La solicitud de ITIN, la reparación de crédito y las clínicas ya lo eran. El resto de la estética de salón no lo es.
-- Un negocio con una de ellas pasa a ser delicado y El Compa deja de leer sus mensajes (como en la 0805: una basta).
-- Compatible con la app anterior: solo cambia el valor de dos columnas. Repetible.
-- Vuelta atrás: update subcategories set delicada = false, compa_lee = true where id in (las cinco).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
update subcategories set delicada = true, compa_lee = false
 where id in ('NEG-DEALER-06', 'NEG-INMUEBLE-22', 'NEG-TIENDA-19', 'NEG-BELL-22', 'NEG-BELL-36') and (delicada is distinct from true or compa_lee is distinct from false);
commit;
