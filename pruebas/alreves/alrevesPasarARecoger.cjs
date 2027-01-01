// Prueba al revés del guardián pasarARecoger (1 ene: un pedido a domicilio pasa a recoger).
const W = 'apps/web/lib/', M = W + 'pasar-a-recoger.ts', S = 'packages/db/migrations/1517_pasar_a_recoger.sql';
const bien = require('../lib/alreves-casos.cjs')('pasarARecoger', [
  [M, 'if (o.drive) return no(', 'if (false) return no(', 'con DoorDash pedido'],
  [M, 'if (visto?.paga !== k.paga) return', 'if (false) return', 'el monto que vio'],
  [M, 'o.duda || o.fallo !== null || ', 'o.fallo !== null || ', 'sin nada pendiente'],
  [M, 'if (!o || !o.on) return nada;', 'if (!o) return nada;', 'interruptor de su ciudad'],
  [M, "array['to', 'drop', ", "array['drop', ", 'la dirección sale'],
  [M, 'idem: llaveRecoger(op, x.pago)', 'idem: `prc-${Date.now()}`', 'con la misma llave'],
  [W + 'cobros.ts', '.devolverLoDeRecoger(opId)', '.loExplicaRecoger(opId, 0)', 'se mira al cobrar'],
  [W + 'reparto-comun.ts', '`(${totalSinCargosSql(a)} - ${recogerQuitaSql(a)})`', '`(${totalSinCargosSql(a)})`', 'sin lo que nunca se cobró'],
  [W + 'vendido-hoy.ts', 'o.total_cents - ${recogerQuitaSql("o")}, p.pagado', 'o.total_cents, p.pagado', 'sin restar'],
  [W + 'repartidor-ofertas.ts', 'if (o?.recoge) {', 'if (false) {', 'ahora se recoge'],
  [S, "(que = 'todo' or s.how <> 'cobrado')", "(que = 'todo' or true)", 'dos veces'],
  [S, ' or o.driver_id is not null or ', ' or ', 'sin repartidor'],
  [S, 'create policy acceso on pickup_switches to tolatino_app using ((select acceso_ve_todo()))', 'create policy acceso on pickup_switches to tolatino_app using (true)', 'solo el equipo y el sistema'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
