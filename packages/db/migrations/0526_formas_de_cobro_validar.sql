-- 0526 · 22 dic · Contrato de formas de cobro, 2 de 3: VALIDATE de las llaves que la 0525 agregó «not valid» sobre items y service_templates. En su propia
-- transacción: toma SHARE UPDATE EXCLUSIVE (no frena lecturas ni escrituras) mientras recorre la tabla; en la del ADD correría bajo su candado exclusivo,
-- y en la que quita el check viejo (0527) tendría que subir el candado con la app sirviendo. Si una fila tuviera una forma que no está en charge_kinds,
-- falla aquí y el check viejo sigue puesto.
-- compatible: solo valida reglas que ya se cumplen (la app anterior y la nueva las cumplen; desde la 0525 ya valen para cada fila nueva o cambiada).
-- Vuelta atrás: nada que deshacer. Repetible: validar una llave ya validada no hace nada. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

alter table service_templates validate constraint service_templates_svc_kind_fk;
alter table items validate constraint items_svc_kind_fk;

commit;
