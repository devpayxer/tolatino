// Prueba al revés de citaDelNegocioConfirmada (23 dic, Citas · salidas; guardianes/fragmentos/cita-del-negocio-confirmada.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/cita-negocio-salidas.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'citaDelNegocioConfirmada', L = 'apps/web/lib/', N = L + 'citas-negocio.ts', A = 'apps/web/app/panel/acciones-citas.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [N, '    if (conDinero(o) && pagar !== true) return SIN_COBROS;\n', '', 'pide el permiso de Cobros, antes'],
  [N, 'o.pay === "held" || ((o.pay === "captured"', '((o.pay === "captured"', '«con dinero» cuenta lo retenido'],
  [N, 'D = await saldar(deuda!)', 'D = await saldarLoQueSea(deuda!)', 'se devuelve todo lo pagado'],
  [L + 'citas-salidas.ts', 'por: x.razon === "negocio" ? "business" : "policy"', 'por: "policy"', 'se devuelve todo lo pagado'],
  [N, 'if (mot.length < 4) return no(', 'if (mot.length < 0) return no(', 'cancela con un motivo'],
  [N, '  if (hacen.length) L = L.filter((p) => hacen.some((h) => h.id === p.id && h.si));\n', '', 'hace ese servicio'],
  [N, 'trabaja(x, p, i, m, o.dur) /* su licencia ya se miró para ese día, también lejano */ && !E.occ', '!E.occ', 'trabaja a esa hora'],
  [N, 'puede_atender($1, d.svc, m.id, d.at)', 'd.svc is not null', 'licencia verificada'],
  [N, "    L = L.filter((p) => E.lic.some((l) => l.id === p.id && l.ymd === o.ymd && l.svc === svc));", '', 'licencia verificada'],
  [N, 'p.recibe && (p.lic == null || p.lic > 0) && (!marcados', 'p.recibe && (!marcados', 'licencia verificada'],
  [N, 'if (sillas && pagada && de === "renter") return nadie(', 'if (false) return nadie(', 'silla rentada'],
  [N, '|| (await sigueLibre(c, o, o.ymd, hm2m(o.hm), a))) return no("Esa persona', ') return no("Esa persona', 'se vuelve a mirar a la persona'],
  [N, '  const abierta = await propuestaAbierta(c, o.id);\n  if (abierta) return { no: HAY_CAMBIO[abierta] };\n', '', 'una sola propuesta abierta: se mira'],
  [L + 'visitas-cambio.ts', 'await propuestaAbierta(c, ', 'await otraCosa(c, ', 'el cliente también la mira'],
  [L + 'citas-salidas.ts', ", case when o.status = 'confirmed' and o.scheduled_at > now() then o.scheduled_at end)", ')', 'vence sola'],
  [L + 'citas-salidas.ts', "then cita_tope_envio(o.sent_at) end, case when o.status = 'confirmed'", "then null end, case when o.status = 'confirmed'", 'lo que vive la retención'],
  [L + 'citas-salidas.ts', 'now() + make_interval(hours => ${cfgSql("cita_prop_h")}), ($4::date', "now() + interval '2 hours', ($4::date", 'vence sola'],
  [L + 'citas-flujo.ts', 'const hasta = await abrirPropuesta(c, {', 'const hasta = await otraCuenta(c, {', 'usa el mismo plazo'],
  [L + 'citas-flujo.ts', 'const hasta = await abrirPropuesta(c, {', "await c.query(`insert into change_proposals (operation_id, kind, proposed, side) values ($1, 'time', $2, 'business')`); const hasta = await abrirPropuesta(c, {", 'un solo plazo para todas'],
  [L + 'citas-flujo.ts', 'alt = !ok && o.status === "change_proposed"', 'alt = o.status === "change_proposed"', '«No puedo» con otra hora propuesta'],
  [L + 'citas-flujo.ts', "where operation_id = $1::bigint and side = 'business' and status = 'open'`, [o.id]);\n", "where operation_id = $1::bigint and status = 'open'`, [o.id]);\n", '«No puedo» con otra hora propuesta'],
  [N, "p.kind = 'time' and p.side = 'business' and p.status = 'open'", "p.kind = 'time' and p.status = 'open'", 'retirar cierra solo la propuesta del negocio'],
  [N, 'const o = await citaDelNegocio(c, negocio, numero, true);\n    if (!o) return NO_ES;\n    if (!proponible(o)) return YA;\n    const p =', 'const o = await citaDelNegocio(c, negocio, numero, false);\n    if (!o) return NO_ES;\n    if (!proponible(o)) return YA;\n    const p =', 'retirarHora trabaja dentro del candado'],
  [N, 'const o = await citaDelNegocio(c, negocio, numero, true);\n    if (!o) return NO_ES;\n    // E-4', 'const o = await citaDelNegocio(c, negocio, numero, false);\n    if (!o) return NO_ES;\n    // E-4', 'cancelarCitaNegocio trabaja dentro del candado'],
  [N, '&& o.fin >= 0;', '&& o.fin >= -60;', 'desde que termina la franja'],
  [N, 'if (!proponible(o) && !nueva) return YA;', 'if (o.status !== "confirmed") return YA;', 'desde que termina la franja'],
  [N, 'if (!negocioCancela(o) && !deQuienSeFue) return o.status', 'if (o.status !== "confirmed") return o.status', 'con algo aprobado, no'],
  [L + 'citas-salidas.ts', '(!o.aprobado && (o.detail === "est"', '((o.detail === "est"', 'con algo aprobado, no'],
  [N, 'pagar: boolean, yo: string | null = null): Promise<SalidasNegocio | null> {\n  if (!NUM.test(numero) || soloLectura()) return null;', 'pagar: boolean, yo: string | null = null): Promise<SalidasNegocio | null> {\n  if (!NUM.test(numero)) return null;', 'al equipo que solo mira'],
  [A, '(c, x) => auditar(c, a, "cita.pasar", { cita: numero, antes: x.de, ahora: x.a })', 'undefined', 'deja su rastro'],
  [A, '(c, x) => auditar(c, a, "cita.retirar", { cita: numero, propuesta: `${x.ymd} ${x.hora}` })', 'undefined', 'deja su rastro'],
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
