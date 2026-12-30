// Prueba al revés del guardián comboCobradoCompleto (30 dic, C-6 piezas 9 y 10: un combo o unas libras se cobran enteros o no se venden, y su inventario vuelve una vez).
const PE = 'apps/web/lib/pedir.ts', LP = 'apps/web/lib/linea-pedido.ts', PD = 'apps/web/lib/pedidos.ts', M = 'packages/db/migrations/1500_combos_y_libras_en_el_cobro.sql';
const bien = require('../lib/alreves-casos.cjs')('comboCobradoCompleto', [
  [M, "('comida.cobro_completo', false,", "('comida.cobro_completo', true,", 'nace encendido'],
  [PE, " and flag_en_ciudad('menu_completo', b.city_id) as on", ' as on', 'sin los dos interruptores'],
  [PE, 'if (cobro.on) for (const x of i.rows)', 'for (const x of i.rows)', 'con el cobro apagado'],
  [PE, 'if (it.sinCobro) {', 'if (false) {', 'acepta lo que el cobro no sabe cobrar'],
  [PE, 'cents: fila.cents, grp: it.grp, lb: it.lb }', 'cents: l.cents, grp: it.grp, lb: it.lb }', 'con lo que leyó el servidor'],
  [PE, 'cuenta.set(g.id, total);', 'if (g.id === id) cuenta.set(g.id, total) ;', 'no descuentan su inventario'],
  [PE, 'x.q, x.unit, x.total, x.tax,', 'x.q, x.unit, x.unit * x.q, x.tax,', 'vuelve a multiplicar'],
  [LP, 'if (r.mal) return no(r.mal);', '', 'con un «no» de la cuenta'],
  [LP, ', ...(p ? { p } : {})', '', 'no guarda de qué plato es'],
  [LP, 'n: lb === null ? l.q : Math.ceil(lb)', 'n: l.q', 'no gastan lo mismo que devuelven'],
  [PD, 'from inventario_de_pedido($1::bigint)', 'from operation_lines', 'no vuelven las partes'],
  [M, 'case when l.lb is null then l.qty else ceil(l.lb)::int end', 'l.qty', 'no cuenta las libras'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
