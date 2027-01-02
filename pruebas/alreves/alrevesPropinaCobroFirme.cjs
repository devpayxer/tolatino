// Prueba al revés del guardián propinaCobroFirme (conectar Comida, 5; 1521: la propina de después va detrás de un cobro firme y de hoy).
const PD = 'apps/web/lib/propina-despues.ts', PC = 'apps/web/lib/propina-comun.ts', M = 'packages/db/migrations/1521_propina_despues_cobro_sano.sql';
const bien = require('../lib/alreves-casos.cjs')('propinaCobroFirme', [
  [M, " and cobro_en_disputa(p.id)) then", ') then', 'con su cobro en disputa'],
  [M, 'if operacion_de_banco_anterior(new.business_id, new.operation_id) then', 'if false then', 'con otra cuenta de banco'],
  [M, "and o.kind = 'order') then return new", "and o.kind = 'order' and o.status <> 'done') then return new", 'lo que no es un pedido'],
  [M, "create trigger payments_tip_firme before insert on payments for each row when (new.kind = 'tip')", "create trigger payments_tip_firme before insert on payments for each row when (new.kind = 'full')", 'ya no corre en cada propina'],
  [PD, ' and not cobro_en_disputa(p.id)', '', 'no mira la disputa'],
  [PD, 'propinaDespues(x.propina)', 'propinaElegida(x.propina, 2000)', 'en un solo sitio'],
  [PC, 'SUMAS_DESPUES.find((n) => k === `s${n}`)', '[100, 300].find((n) => k === `s${n}`)', 'en un solo sitio'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
