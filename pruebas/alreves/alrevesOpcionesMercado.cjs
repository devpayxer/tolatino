// Prueba al revés de opcionesMercado (P-1, DA): cada caso mete UN defecto en lib/merc-opciones.ts, lib/mercado.ts, lib/nota-linea.ts, lib/admin-tx.ts o la página
// del panel; el guardián tiene que fallar con SU mensaje (y solo ese); después se restaura y vuelve a quedar limpio. De punta a punta: pruebas/e2e/prd1-corte.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'opcionesMercado', ORDEN = `node guardianes/run.mjs --solo ${G}`;
const O = 'apps/web/lib/merc-opciones.ts', M = 'apps/web/lib/mercado.ts', N = 'apps/web/lib/nota-linea.ts', T = 'apps/web/lib/admin-tx.ts', P = 'apps/web/lib/merc-publico.ts', PG = 'apps/web/app/panel/[id]/[[...r]]/page.tsx';
// [archivo, texto que se cambia (aparece UNA vez), por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  [O, ' and g.business_id = ${i}.business_id', '', 'grupos de otro negocio', 'los grupos son los vivos del mismo negocio'],
  [O, 'sel.length > g.max || ', '', 'sin tope de opciones', 'sin pasar de max_pick'],
  [O, ' || (g.req && !sel.length)', '', 'un obligatorio sin elegir', 'sin pasar de max_pick'],
  [O, ' || new Set(sel).size !== sel.length', '', 'la misma opción dos veces', 'no va dos veces'],
  [O, '!o || o.off || ', '!o || ', 'una opción apagada', 'una opción apagada'],
  [O, '!Array.isArray(k) || k[i] !== o.es', 'k && k[i] !== o.es', 'la etiqueta, opcional', 'la etiqueta que vio la persona'],
  [O, ' || !Array.isArray(c) || c[i] !== o.cents', '', 'sin comparar los centavos vistos', 'los centavos que vio la persona'],
  [O, ' || o.cents !== 0) return cambio;', ') return cambio;', 'el cuerpo viejo con una opción que cuesta', 'el cuerpo viejo (o)'],
  [O, 'extra: ops.reduce((a, o) => a + o.cents, 0)', 'extra: 0', 'las opciones no suman', 'lo que suman las opciones'],
  [M, '!it.puede || sinOpciones(G)', '!it.puede', 'pedir lo que no tiene opciones encendidas', 'sin nada encendido no se pide'],
  [M, 'const unit = it.cents + E.extra;', 'const unit = it.cents;', 'el precio sin las opciones', 'más sus opciones'],
  [M, 'tot: unit * q,', 'tot: it.cents * q,', 'el estimado sin las opciones', 'el total de la línea lleva sus opciones'],
  [M, 'x.peso ? 1 : x.q, x.unit, x.tot,', 'x.peso ? 1 : x.q, x.it.cents, x.tot,', 'el pesaje sin las opciones', 'la línea guarda el precio con sus opciones'],
  [M, 'cuenta.set(it.id, (cuenta.get(it.id) ?? 0) + q);', 'cuenta.set(it.id, q);', 'existencias por línea', 'la suma de todas las líneas'],
  [M, '(select x.instructions from operation_lines x where x.id = $8::bigint and x.operation_id = $1::bigint)', 'null', 'el sustituto pierde la nota', 'el sustituto hereda la nota'],
  [M, 'const x = notaLinea(l?.nota); if (!x.ok) return', 'const x = notaLinea(l?.nota); if (false) return', 'la nota sin filtro', 'la nota pasa por notaLinea'],
  [N, 'PII.test(leido) || ', '', 'teléfonos en la nota', 'notaLinea rechaza'],
  [M, 'case when $2::boolean then null else l.instructions end as nota', 'l.instructions as nota', 'la nota al equipo', 'la vista del equipo sale sin la nota'],
  [PG, 'M.vistaMercado(ruta.det.slice(5), { negocio: d.id, equipo: !!acc.soloVer }', 'M.vistaMercado(ruta.det.slice(5), { negocio: d.id }', 'el panel en solo lectura con la nota', 'el panel en solo lectura pide el pedido como equipo'],
  [T, 'l.options as ops\n', 'l.options as ops, l.instructions as nota\n', 'la nota en Transacciones', 'no se lee para el equipo ni para el repartidor'],
  [P, 'ago: x.ago || sinOpciones(grp)', 'ago: x.ago', 'la ficha ofrece lo que no tiene opciones', 'la ficha y el pedido leen todos los grupos'],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { const l = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); return l.length ? l : [`[reventó] ${String(e.stderr || e.message).trim().slice(0, 200)}`]; }
};
let bien = 0, pendiente = null;
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { if (pendiente) fs.writeFileSync(pendiente[0], pendiente[1]); process.exit(1); });
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), veces = orig.split(a).length - 1;
  if (veces !== 1) { console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser una)`); continue; }
  pendiente = [ruta, orig]; fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l; try { l = correr(); } finally { fs.writeFileSync(ruta, orig); pendiente = null; }
  const va = l.length > 0 && l.every((x) => x.includes(msg));
  if (va) bien++;
  console.log(`  ${va ? '✓' : '✗'} ${que}${va ? '' : ` → ${l[0]?.trim().slice(0, 200) ?? 'el guardián no falló'}`}`);
}
const limpio = !correr().length && require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
