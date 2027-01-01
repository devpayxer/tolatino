// Prueba al revés del guardián envioPorDistancia (31 dic, C-7a: el envío por tramos de millas).
const PE = 'apps/web/lib/pedir.ts', TR = 'apps/web/lib/tramos-envio.ts', TP = 'apps/web/lib/tramos-panel.ts', AC = 'apps/web/app/panel/acciones-comida.ts', M = 'packages/db/migrations/1504_envio_por_distancia.sql';
const bien = require('../lib/alreves-casos.cjs')('envioPorDistancia', [
  [PE, "b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.tramos_envio', b.city_id) then ds.tramos", 'true then ds.tramos', 'donde la ciudad los tiene'],
  [PE, 'zone_mi: zonaDe(b.zone_mi, b.tramos)', 'zone_mi: b.zone_mi', 'la zona llega hasta el último'],
  [PE, 'if (W.min && sub < W.min)', 'if (D.min && sub < D.min)', 'su tramo, su mínimo'],
  [PE, 'envio = D.free && sub >= D.free ? 0 : W.fee;', 'envio = D.free && sub >= D.free ? 0 : D.fee;', 'no mira la distancia'],
  ['apps/web/lib/fogon.ts', '? 0 : W.fee;', '? 0 : b.fee_cents;', 'no sale de envioPara'],
  ['apps/web/lib/medida.ts', '? 0 : W.fee;', '? 0 : b.fee_cents;', 'no sale de envioPara'],
  [TR, 'T.find((y) => mi <= y.mi)', 'T.find((y) => mi >= y.mi)', 'el primero que alcanza'],
  [TP, 'if (!b?.on) return', 'if (false) return', 'que la ciudad los tenga'],
  [AC, 'await entrar(id, "dlv")', 'await entrar(id, "ord")', 'pide el permiso Entrega'],
  [M, 'not between 1 and 5', 'not between 1 and 50', 'hasta 5 tramos'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
