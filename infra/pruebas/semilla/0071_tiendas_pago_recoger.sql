-- Semilla de pruebas · Productos P-1 · SOLO SANDBOX (regla 13). En una base nueva las migraciones corren antes de la marca «entorno» = «pruebas» (semilla 0000),
-- así que la 0540 deja apagado «tiendas.pago_recoger»; aquí se enciende, para que una base nueva quede igual que el sandbox que ya existía. Solo si la base dice que
-- es de pruebas; en otra no hace nada. Solo toca el interruptor que nadie ha movido (sin quién lo cambió). Idempotente. Nada se borra.
begin;
update feature_flags set enabled = true, updated_at = now()
 where key = 'tiendas.pago_recoger' and not enabled and updated_by is null
   and exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb);
-- Las prendas de diario van exentas de impuesto (0); estas tres estaban gravadas en los datos de ejemplo. Lo ya apartado guarda el de su línea y no cambia.
update items set tax_pct = 0, updated_at = now()
 where business_id = 'moda-para-el-y-los-ninos' and module = 'shop' and name->>'es' in ('Camisa de vestir', 'Conjunto de niño', 'Camiseta con tu logo') and tax_pct <> 0
   and exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb);
commit;
