// Prueba al revés de cotizadoVale (24 dic, Seguridad · S-107; guardianes/fragmentos/cotizado-vale.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/cotizado-vale.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cotizadoVale', OT = 'apps/web/lib/oficios-texto.ts', V = 'apps/web/lib/visitas.ts', S = 'apps/web/lib/solicitudes.ts', SC = 'apps/web/lib/solicitudes-comun.ts', CP = 'apps/web/lib/cita-precio.ts', N = 'apps/web/app/(app)/n/[id]/', P = 'apps/web/app/(app)/pre/[num]/Solicitud.tsx';
let bien = 0;
// [archivo, texto (una vez), cambio, mensaje que tiene que salir (null = control)]
const casos = [
  [OT, 'return { total: cot.lo + mas,', 'return { total: Math.max(lista, cot.lo + mas),', 'manda lo cotizado y los extras'],
  [OT, 'mas = extras + (falta ? 0 : op);', 'mas = extras;', 'las opciones con precio'],
  [OT, 'v.cot ? "fijo" : k);', 'k);', 'es un precio cerrado'],
  [V, 'k: kDeCita(rubro, s.k, vale),', 'k: s.k,', 'es un precio cerrado'],
  [V, ', u: sinContar(calc.u, true) });', ' });', 'una cantidad que no se cotizó'],
  [OT, 'abierto: cot.hi > cot.lo || cot.ver === true || falta,', 'abierto: false,', 'quedan abiertos'],
  [OT, '(v.cot || v.abierto) && v.total > 0', 'v.abierto && v.total > 0', 'paraDeposito'],
  [OT, 'sinMedida(det) || (precioDe(det).desde &&', 'sinMedida(det) || (false &&', 'sinPrecio'],
  ['apps/web/lib/citas-salidas.ts', '${SIN_PRECIO("o")}', 'false', 'daría por final un precio que nadie acordó'], // el otro cierre que se vio al unir (24 dic)
  ['apps/web/lib/cita-precio.ts', "in ('auto', 'hogar') and (${CITA_DESDE(o)} or", "in ('auto') and (${CITA_DESDE(o)} or", 'daría por final un precio que nadie acordó'],
  ['apps/web/lib/citas-flujo.ts', 'const falta = sinPrecio(o.det) &&', 'const falta = sinMedida(o.det) &&', '«Sí, se hizo» a domicilio'], // el hueco que se vio al unir (24 dic)
  ['apps/web/lib/cita-cuenta-db.ts', ' and not x.abierto', '', 'no «Sin cargo de visita»'],
  [V, 'if (vale.cot) Object.assign(calc, {', 'if (vale.abierto) Object.assign(calc, {', 'guardan lo que dice valeCita'],
  [V, '...(vale.abierto ? { desde: true,', '...(vale.cot ? { desde: true,', 'guardan lo que dice valeCita'],
  [V, "(visto?.hasta ?? null) !== vale.hasta", "false", 'lo cotizado que la pantalla enseñó'],
  [V, 'if (pre && JSON.stringify(pre.cot ?? null) !==', 'if (false && JSON.stringify(pre!.cot ?? null) !==', 'lo cotizado que la pantalla enseñó'],
  [V, 'if (cotEnPausa(P.s.k, !!P.x.off.cot, !!f.pre)) {', 'if (false) {', 'cotizaciones en pausa'],
  [S, 'const COT = `case when t.item_id = $4::bigint and', 'const COT = `case when', 'solo para el servicio cotizado'],
  [SC, 'const suya = pq ? d.reply?.visita ?? d.vista ?? d.precio :', 'const suya = pq ? d.precio :', 'salen de visitaDe'],
  [SC, 'k === "cotiza" && pausa && !conCot;', 'k === "cotiza" && pausa && conCot;', 'cotizaciones en pausa'],
  [CP, " and ce.status = 'answered'", '', 'hasta que contestan el estimado'],
  [OT, 'est.estimado?.st === "answered"', 'est.estimado', 'solo un estimado contestado'],
  [`${N}visita/Visita.tsx`, ', al), hasta: vale.hasta }', ', al) }', 'mandan el tope que se vio'],
  [`${N}Oficios.tsx`, '(cotEnPausa(s.k, op.cotOff, pre) && !a.walk) || ', '', 'cotizaciones en pausa'],
  ['apps/web/lib/admin-tx.ts', "as aprobado, ${CITA_DESDE(\"o\")} as desde, ${CITA_HASTA(\"o\")} as hasta, coalesce(", "as aprobado, false as desde, null::int as hasta, coalesce(", 'dice también si su precio está abierto'],
  ['docs/ayuda/pre-estimado.md', '- **Lo que te contestan es lo que vale tu cita.**', '- **Lo que te contestan vale en tu cita.**', null],
  ['apps/web/lib/admin-tx.ts', "in ('auto', 'hogar') and not ${CITA_DESDE(\"o\")} then (select t.total from cita_total_final(o.id) t) else", "in ('auto', 'hogar') then (select t.total from cita_total_final(o.id) t) else", 'la lista diría $0'], // el fallo que se vio al unir (24 dic)
  ['apps/web/lib/compa/contexto-vecino.ts', "in ('auto', 'hogar') and not ${CITA_DESDE(\"o\")}", "in ('auto', 'hogar')", 'la lista diría $0'],
  ['apps/web/lib/vehiculos.ts', "o.status = 'done' or ${CITA_DESDE(\"o\")} then", "o.status = 'done' then", 'la lista diría $0'],
  ['apps/web/lib/admin-buscar.ts', '${CITA_DESDE("o")} as desde', 'false as desde', 'dice también si su precio está abierto'],
  ['apps/web/lib/citas-panel.ts', '...precioVivo(r.total, r.det, est, r.st === "done"),', 'total: r.total, desde: false, hasta: null,', 'precioVivo'],
  ['apps/web/lib/admin-colas.ts', '${CITA_DESDE("o")} as desde', 'false as desde', 'dice también si su precio está abierto'],
  ['apps/web/app/admin/Colas.tsx', 'h.desde ? precioCitaL(h.total, h, !en) : usd(h.aprobado ?? h.total)', 'usd(h.total)', 'precioCitaL'],
  ['apps/web/app/(app)/cita/[num]/ayuda/AyudaCita.tsx', 'precioCitaL(c.total, c, es)', 'dinero(c.total)', 'precioCitaL'],
  ['apps/web/app/(app)/cita/[num]/Estado.tsx', '`${precioCitaL(c.total, c, es)} · `', '`${dinero(c.total)} · `', 'en sus tres sitios'],
  ['apps/web/app/admin/Transacciones.tsx', 'x.desde ? precioCitaL(x.total, x, !en) : !x.total', '!x.total', 'precioCitaL'],
  // HGR-60 · la casa que se cotizó
  [V, 'and ($3::uuid is null or h.id = $3::uuid) order by h.is_default desc', 'and ($3::uuid is null or true) order by h.is_default desc', 'va a la casa que se cotizó'],
  [V, 'select home_id::text as h from service_requests where user_id = $1 and number = $2', 'select home_id::text as h from service_requests where $1::text is not null and number = $2', 'va a la casa que se cotizó'],
  [V, 'if (!casa && casaPre) {', 'if (false) {', 'va a la casa que se cotizó'],
  [`${N}visita/page.tsx`, 'if (pre?.casa && op.rubro === "hogar") op.casas = op.casas.filter((x) => x.id === pre.casa).map((x) => ({ ...x, def: true }));', '', 'enseña la casa que se cotizó'],
  [`${N}Oficios.tsx`, 'bad = !casaCot && (', 'bad = (', 'no enseña ni juzga la casa principal'],
  [`${N}visita/Visita.tsx`, 'fijo = vehFijo || !!casaPre', 'fijo = vehFijo', 'enseña la casa que se cotizó'],
  // La fila de la pantalla de siempre y la de la nueva (cliente.limpio), cada una por separado.
  [P, 'onClick={() => reservar(z?.svc ?? x.item ?? "", x.negocio.id)', 'onClick={() => reservar(x.item ?? "", x.negocio.id)', 'salen de visitaDe'],
  [P, '? () => reservar(z?.svc ?? x.item ?? "", x.negocio.id)', '? () => reservar(x.item ?? "", x.negocio.id)', 'salen de visitaDe'],
  [P, 'escoger={(x) => { const z = visitaDe(x, true);', 'escoger={(x) => { const z = visitaDe(x, false);', 'salen de visitaDe'],
  [P, 'precio: st === "see" && ver ? (ver.cents ? dinero(ver.cents)', 'precio: st === "see" && ver ? (ver.cents ? dinero(0)', 'salen de visitaDe'],
  [P, '${ver.cents ? dinero(ver.cents) : dg!.corto.toLowerCase()}', '${dg!.corto.toLowerCase()}', 'salen de visitaDe'],
  ['apps/web/lib/mi-casa.ts', 'import "server-only";\n', 'import "server-only";\nimport { valeCita } from "./oficios-texto";\nexport const otra = () => valeCita({ k: "fijo" }, 1, 0, null);\n', 'y nadie más'],
];
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = msg === null ? l.length === 0 : l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg ?? 'control: no cae'}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos bien · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
