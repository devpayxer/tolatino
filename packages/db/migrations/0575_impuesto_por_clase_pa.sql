-- 0575 · 22 dic · CA-7a, porción C (regla 10 de docs/diseno/plan/ca7a-c.md; dinero). Las tasas por clase del único estado que hoy tiene ciudades (cities.state = 'PA'), cada una con su
-- fuente: la guía para comerciantes del Departamento de Impuestos del estado (REV-717, consultada el 22 dic 2026). Las confirma un contador antes de abrir (LAUNCH, 9s).
--   · general 6 · comida preparada 6 (la que vende un lugar de comida lista para comer) · bebida azucarada 6 (refrescos, embotellados o no) · ropa 0 · comida para la casa 0.
--   · Lo que la guía saca de esas reglas (ropa formal, de novia, de baño, deportiva y de piel; la comida de casa que vende un restaurante) no es de estas clases: su artículo va en 'general'
--     o 'comida_preparada', o queda en duda (tax_class nula) y no se vende.
--   · Ninguna ciudad de hoy cobra impuesto local; donde lo haya, su total va en una regla de ciudad.
-- Un estado nuevo entra igual, con su propia fuente. Sin regla, no se vende: nunca una tasa supuesta.
-- compatible: solo agrega filas en una tabla que nadie leía. Repetirla no cambia ninguna tasa: agrega filas iguales con la misma fecha, y una puesta después sigue ganando.
-- Vuelta atrás: la tabla solo inserta; una regla nueva desde el Super Admin gana a esta.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into tax_class_rules (state, tax_class, rate_pct, effective_from, reason, source)
select 'PA', v.clase, v.tasa, '2026-01-01T00:00:00Z', v.motivo, 'https://www.pa.gov/content/dam/copapwp-pagov/en/revenue/documents/formsandpublications/formsforbusinesses/sut/documents/rev-717.pdf'
  from (values
    ('general', 6.000, 'Tasa general del estado (REV-717). Por confirmar con el contador.'),
    ('comida_preparada', 6.000, 'Comida y bebida de un lugar que vende comida lista para comer, para comer allí o llevar (REV-717). Por confirmar con el contador.'),
    ('bebida_azucarada', 6.000, 'Refrescos, embotellados o no, y sus mezclas (REV-717). Por confirmar con el contador.'),
    ('ropa', 0.000, 'Ropa y calzado de uso normal, sin impuesto (REV-717). Por confirmar con el contador.'),
    ('comida_casa', 0.000, 'Comida para la casa que vende una tienda, sin impuesto (REV-717). Por confirmar con el contador.')
  ) v(clase, tasa, motivo)
 where exists (select 1 from cities c where c.state = 'PA');

commit;
