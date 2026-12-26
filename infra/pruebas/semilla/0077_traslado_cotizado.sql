-- Semilla de pruebas · 25 dic · Un traslado que se cotiza, para poder abrir «Presupuestos» en el sandbox. SOLO SANDBOX (regla 13: nunca corre contra producción).
-- Traslado de Autos Quisqueya es Free y sin dueño: su ficha solo ofrece «Llamar». Grúas El Primo es Pro, tiene dueño y ubicación, y desde aquí también cotiza
-- traslados: la persona pide con recoger, entregar y fecha, y el dueño contesta desde su panel. No marca ningún auxilio (u:): las urgencias quedan igual.
-- Idempotente: si ya tiene un servicio de traslado, no agrega otro.
begin;
update businesses set subcategory_ids = subcategory_ids || array['NEG-AUTO-39']::text[]
 where id = 'gruas-el-primo' and not ('NEG-AUTO-39' = any(coalesce(subcategory_ids, '{}')));

insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_opts, photos, svc_kind, svc_attrs, subcategory_id, template_id, sort)
select b.id, 'svc', (select s.id from item_sections s where s.business_id = b.id and s.module = 'svc' order by s.sort, s.id limit 1),
       t.name, t.descr, 15000, 60, true, '[]'::jsonb, '{}', 'cotiza', '{"w":"dom"}'::jsonb, 'NEG-AUTO-39', t.id, 1
  from businesses b
  join service_templates t on t.subcategory_id = 'NEG-AUTO-39' and t.key = 'traslado_local_de_un_vehiculo'
 where b.id = 'gruas-el-primo'
   and not exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and i.subcategory_id = 'NEG-AUTO-39' and i.removed_at is null);
commit;
