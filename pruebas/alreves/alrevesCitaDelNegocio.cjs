// Prueba al revés de citaDelNegocioConfirmada (23 dic, Citas · salidas; guardianes/fragmentos/cita-del-negocio-confirmada.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/cita-negocio-salidas.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'citaDelNegocioConfirmada', L = 'apps/web/lib/', N = L + 'citas-negocio.ts', A = 'apps/web/app/panel/acciones-citas.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [N, '    if (conDinero(o) && pagar !== true) return SIN_COBROS;\n', '', 'pide el permiso de Cobros, antes'],
  [N, 'o.pay === "held" || ((o.pay === "captured"', '((o.pay === "captured"', '«con dinero» cuenta lo retenido'],
  [N, 'd = await devolverTodo(o, {', 'd = await devolverLoQueSea(o, {', 'se devuelve todo lo pagado'],
  [N, 'idem: llaveNegocio(numero), por: "business"', 'idem: numero, por: "business"', 'se devuelve todo lo pagado'],
  [N, 'if (mot.length < 4) return no(', 'if (mot.length < 0) return no(', 'cancela con un motivo'],
  [N, '  if (hacen.length) L = L.filter((p) => hacen.some((h) => h.id === p.id && h.si));\n', '', 'hace ese servicio'],
  [N, 'trabaja(x, p, i, m, o.dur) && !occ', '!occ', 'trabaja a esa hora'],
  [N, "status = 'valid' and (expires_on is null or expires_on >= $2::date)", "status <> 'withdrawn' and $2::date is not null", 'licencia verificada'],
  [N, '    L = L.filter((p) => lic.has(p.id));\n', '', 'licencia verificada'],
  [N, 'if (sillas && pagada && de === "renter") return nadie(', 'if (false) return nadie(', 'silla rentada'],
  [N, '|| (await sigueLibre(c, o, o.ymd, hm2m(o.hm), a))) return no("Esa persona', ') return no("Esa persona', 'se vuelve a mirar a la persona'],
  [N, '  if (await propuestaAbierta(c, o.id)) return { no: HAY_CAMBIO };\n', '', 'una sola propuesta abierta: se mira'],
  [L + 'visitas-cambio.ts', 'await propuestaAbierta(c, ', 'await otraCosa(c, ', 'el cliente también la mira'],
  [N, 'make_interval(hours => $4::int), o.scheduled_at, ', 'make_interval(hours => $4::int), ', 'vence sola'],
  [N, 'const o = await citaDelNegocio(c, negocio, numero, true);\n    if (!o) return NO_ES;\n    if (!cancelable(o)) return YA;', 'const o = await citaDelNegocio(c, negocio, numero, false);\n    if (!o) return NO_ES;\n    if (!cancelable(o)) return YA;', 'cancelarCitaNegocio trabaja dentro del candado'],
  [N, 'pagar: boolean): Promise<SalidasNegocio | null> {\n  if (!NUM.test(numero) || soloLectura()) return null;', 'pagar: boolean): Promise<SalidasNegocio | null> {\n  if (!NUM.test(numero)) return null;', 'al equipo que solo mira'],
  [A, '(c, x) => auditar(c, a, "cita.pasar", { cita: numero, antes: x.de, ahora: x.a })', 'undefined', 'deja su rastro'],
  [A, 'mot, a.yo.id, !!(await accesoPanel(id, "pay")),', 'mot, a.yo.id, true,', 'si quien toca tiene el permiso de Cobros'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
