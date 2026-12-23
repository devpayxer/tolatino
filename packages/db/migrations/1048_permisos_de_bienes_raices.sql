-- 1048 · 23 dic · Bienes Raíces, Br-2 (docs/diseno/plan/bienes-raices-completa.md §5 «Licencias», decisión GT; DG y DH; permisos). Qué subcategorías piden licencia y cuáles esperan al abogado.
--   Va ANTES de cargar los servicios sugeridos de la categoría: ese catálogo no se carga sin esto.
--   · Permiso: agentes y corredores (01 a 04) y administración de casas ajenas (28), con la licencia de corredor del estado; hipoteca (22 a 24), con el registro federal NMLS; avalúo (25)
--     y título y cierre (27), con la de su estado. Un estado sin su regla = no se cumple: no se aplica la de otro.
--   · Abogado: derechos del inquilino (30), desalojo (31), opción a compra (32), compra en efectivo (33) y ejecución hipotecaria (34).
--   · Quien vende o renta lo suyo (05 a 21) no lleva control aquí: publica y dice que es suyo (Br-6). La inspección (26) la pide solo el estado que la pida: sin control en la subcategoría.
--   · Una licencia más: agente o agencia de título de PA, con el registro público del Departamento de Seguros.
-- compatible: solo inserta filas; el motor es el de la 0532 y la 0570. La categoría está apagada: el control actúa desde que se enciende, y lo publicado antes sigue.
-- Vuelta atrás: con la categoría apagada, borrar las filas de subcategory_controls de NEG-INMUEBLE y poner en 'off' las de license_rules.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into license_kinds (key, category_id, title, can, cannot, issuer, registry_site, registry_url, number_label, sort) values
  ('pa_titulo', 'NEG-INMUEBLE', '{"es":"Agente de título de PA","en":"PA title agent"}',
   '{"es":"Revisar el título, vender el seguro de título y llevar el cierre de una compraventa.","en":"Search the title, sell title insurance and handle the closing of a sale."}',
   '{"es":"No es abogado: no da consejo legal.","en":"Not a lawyer: gives no legal advice."}',
   '{"es":"Departamento de Seguros de Pennsylvania","en":"Pennsylvania Insurance Department"}', 'apps02.ins.pa.gov', 'https://apps02.ins.pa.gov/producer/ilist1.asp', 'LICENCIA #', 15)
on conflict (key) do nothing;

-- La clase general y la licencia que la cumple. Lo demás del país lo agrega el equipo en Super Admin › Catálogo, con motivo y auditoría.
insert into license_rules (license_class, scope, kind)
select v.clase, v.scope, v.kind from (values
  ('corredor_inmuebles', 'PA', 'pa_corredor'), ('prestamista_hipotecario', 'US', 'nmls_inm'), ('avaluo_inmuebles', 'PA', 'pa_avaluador'), ('titulo_y_cierre', 'PA', 'pa_titulo')
) v(clase, scope, kind) join license_kinds k on k.key = v.kind
on conflict do nothing;

insert into subcategory_controls (subcategory_id, control, license_need, reason)
select v.sub, v.control, v.need, v.motivo::jsonb from (values
  ('NEG-INMUEBLE-01', 'permiso', 'corredor_inmuebles', null),
  ('NEG-INMUEBLE-02', 'permiso', 'corredor_inmuebles', null),
  ('NEG-INMUEBLE-03', 'permiso', 'corredor_inmuebles', null),
  ('NEG-INMUEBLE-04', 'permiso', 'corredor_inmuebles', null),
  ('NEG-INMUEBLE-28', 'permiso', 'corredor_inmuebles', null),
  ('NEG-INMUEBLE-22', 'permiso', 'prestamista_hipotecario', null),
  ('NEG-INMUEBLE-23', 'permiso', 'prestamista_hipotecario', null),
  ('NEG-INMUEBLE-24', 'permiso', 'prestamista_hipotecario', null),
  ('NEG-INMUEBLE-25', 'permiso', 'avaluo_inmuebles', null),
  ('NEG-INMUEBLE-27', 'permiso', 'titulo_y_cierre', null),
  ('NEG-INMUEBLE-30', 'abogado', null, '{"es":"Orientar a un inquilino sobre sus derechos puede ser consejo legal, y quién puede darlo cambia por estado: lo revisa un abogado.","en":"Advising a tenant on their rights can be legal advice, and who may give it varies by state: an attorney reviews it."}'),
  ('NEG-INMUEBLE-31', 'abogado', null, '{"es":"Un desalojo es un caso de corte con plazos cortos; ayudar sin ser abogado puede dejar a la familia sin defensa.","en":"An eviction is a court case with short deadlines; helping without being an attorney can leave a family without a defense."}'),
  ('NEG-INMUEBLE-32', 'abogado', null, '{"es":"La renta con opción a compra es un contrato que cada estado regula distinto; la persona puede perder lo que adelantó.","en":"Rent-to-own is a contract each state regulates differently; the person can lose what they paid up front."}'),
  ('NEG-INMUEBLE-33', 'abogado', null, '{"es":"Varios estados regulan a quien compra casas en efectivo o cede el contrato; hay que interpretar la ley y es la casa de una familia.","en":"Several states regulate cash home buyers and contract assignments; the law needs interpreting and it is a family''s home."}'),
  ('NEG-INMUEBLE-34', 'abogado', null, '{"es":"Ayudar con una ejecución hipotecaria o una venta corta tiene reglas federales y estatales contra el fraude, y límites para cobrar por adelantado.","en":"Help with foreclosure or a short sale has federal and state anti-fraud rules, and limits on charging up front."}')
) v(sub, control, need, motivo) join subcategories s on s.id = v.sub
on conflict (subcategory_id) do nothing;

commit;
