// Prueba al revés de visitaDePlanSeRepone y avisoSinHueco (24 dic, S-88; guardianes/fragmentos/): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/plan-visita-repuesta.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, V = 'visitaDePlanSeRepone', H = 'avisoSinHueco', L = 'apps/web/lib/', P = L + 'planes.ts', W = 'apps/web/app/(app)/';
// [guardián, archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [V, P, 'where o.number = $1 for update of s`, [plan]', 'where o.number = $1`, [plan]', 'dos reposiciones'],
  [V, P, '  if (v.repuesta) return', '  if (false) return', 'dos reposiciones'],
  [V, P, "o.details->>'repuestaPor' = 'nadie'", 'true', 'no cuenta una reposición por mes'],
  [V, P, 'v.por === "nadie" || !!(await', '!!(await', 'no cuenta una reposición por mes'],
  [V, L + 'citas-flujo.ts', 'P ? await P.reponerVisita(c, o.id, "nadie") : null', 'null', 'no la repone'],
  [V, L + 'citas-negocio.ts', 'reponerVisita(c, o.id, "negocio")', 'planVista("", "")', 'no la repone'],
  [V, P, '.anotarNuevaEnTx(c, "plan_visit_lost"', '.anotarNuevaEnTx(c, "served_unbilled"', 'no le llega al equipo de dinero'],
  [V, L + 'cambio-cita.ts', ' && !det?.repone) return "plan"', ') return "plan"', 'no puede escoger la hora'],
  [V, L + 'citas-negocio.ts', 'avisarReposicion(numero, rep, "negocio", dinero)', 'planVista("", "")', 'el aviso no dice'],
  [V, W + 'cita/[num]/Estado.tsx', 'if (dePlan && c.st === "done" && c.noshow)', 'if (false)', 'No se cobró nada'],
  [V, L + 'ayuda-cita.ts', '(conDep || o.plan)', 'conDep', 'pide un depósito'],
  [V, W + 'n/[id]/plan/Plan.tsx', 'una vez al mes sin costo. La siguiente cuenta como hecha.', 'cuando se pueda.', 'no se dice antes'],
  [V, P, 'await quitarProxima(!!sd);', 'await quitarProxima(true);', 'pierde una ya pagada'],
  [V, P, "and p.kind = 'plan' and p.status in ('captured', 'partially_refunded')`, [plan]", "and p.kind = 'plan'`, [plan]", 'pierde una ya pagada'],
  [V, P, 'number <> all($2::text[])`, [y.num, await repuestasPagadas(c, y.num)]', "not (details ? 'repone')`, [y.num]", 'pierde una ya pagada'],
  [V, P, 'de: v.de ?? v.ymd', 'de: v.ymd', 'cuenta en el mes en que cae'],
  [V, P, '    await candadoCitas(c, subId);\n', '', 'esperaCuenta toma el plan antes que las citas'],
  [V, L + 'citas-flujo.ts', 'avisarReposicion(numero, rep, "otro")', 'planVista("", "")', 'no le llega a la persona con su fecha'],
  [V, 'apps/web/app/admin/acciones-colas.ts', 'avisarReposicion(r.num, r.visita, "otro")', 'planVista("", "")', 'no le llega a la persona con su fecha'],
  [H, P, '{ plan: a.plan, negocio: a.nombre, dia: diaL }', '{ plan: a.plan, negocio: "", dia: diaL }', '«plan_activo» sale con el hueco {negocio}'],
  [H, L + 'evt-cambios.ts', 'codigo: { es: "Tu boleto", en: "Your ticket" }', 'codigo: ""', '«bol_anulado» sale con el hueco {codigo}'],
  [H, L + 'ayuda.ts', 'cliente: h.cliente ?? { es: "Un cliente", en: "A customer" }', 'cliente: h.cliente ?? ""', '«biz_help» sale con el hueco {cliente}'],
];
let bien = 0;
for (const [G, f, a, b, msg] of casos) {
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
