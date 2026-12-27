// Prueba al revés de compaCrisisYEsIA (23 dic, Confianza §4): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo
// queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/compa-crisis.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'compaCrisisYEsIA', L = 'apps/web/lib';
const CR = `${L}/compa/crisis.ts`, C = `${L}/compa/conversacion.ts`, K = `${L}/compa/canales.ts`, MS = `${L}/mensajes.ts`, MC = `${L}/moderacion-comun.ts`, P = 'apps/web/app/panel/CompaPanel.tsx';
// [guardián, archivo, texto, defecto, mensaje que tiene que salir]
const casos = [
  [G, CR, '  "\\\\bsuicid", "\\\\bautolesion",', '  "\\\\bautolesion",', 'no reconoce la crisis'],
  [G, CR, '"\\\\bkill(ing)? myself\\\\b', '"\\\\bkill(ing)? me\\\\b', 'toma por crisis'],
  [G, CR, 'export const CRISIS_CANAL_DIA = 10;', 'export const CRISIS_CANAL_DIA = 1;', 'al menos 10 veces al día'],
  [G, C, '    return crisisApp(q, {', '    const r = await crisisApp(q, {', 'sale CADA vez'],
  [G, C, "`select (s.enabled and b.status = 'active') as si from businesses b join", "`select (s.enabled and not exists (select 1 from chat_messages)) as si from businesses b join", 'sale CADA vez'],
  [G, K, 'if (f?.si) return { result: "limite" };', '', 'no sigue al modelo'],
  [G, MC, 'call or text 988 (Spanish available)', 'call a line (Spanish available)', 'no dice 988'],
  [G, C, '  if (esCrisisCompa(crudo)) {', '  if (esCrisisCompa(crudo) && false) {', 'turno: la crisis va antes'],
  [G, C, '  if (!x.persona && esCrisisCompa(crudo)) {', '  if (false) {', 'turnoPanel: la crisis va antes'],
  [G, C, '  if (x.crisis) return crisisAuto(N, lang, x.borrador);', '', 'respuestaAuto: la crisis va antes'],
  [G, C, '  if (esCrisisCompa(ctx.ultimo)) return crisisCopiloto(s.id, ctx, eq);', '', 'borradorCopiloto: la crisis va antes'],
  [G, C, 'if (!crisis && !(await debeContestarAuto(', 'if (!(await debeContestarAuto(', 'no se salta el apagado o el límite del hilo'],
  [G, C, 'if (!x.crisis && conv.seguidas >= ', 'if (conv.seguidas >= ', 'de un negocio la crisis no se salta'],
  [G, C, '  if (!crisis && (!d.ok || (await alTope()))) return { ok: false, msg: NO_DISP };', '  if (!d.ok) return { ok: false, msg: NO_DISP };', 'el borrador del negocio no contesta'],
  [G, C, 'if (!crisis && (!d.ok || (await alTope()))) return { ok: false, apagado: true', 'if (!d.ok || (await alTope())) return { ok: false, apagado: true', 'Pruébalo como cliente'],
  [G, MS, '    if (crisis && lee) await c.query(', '    if (false) await c.query(', 'no llama a El Compa ya'],
  [G, C, 'l = det?.tipo === "emergencia" ? ', 'l = false ? ', 'pasa primero por la emergencia'],
  [G, K, '  if (hoy > lim && !crisis) {', '  if (hoy > lim) {', 'después de STOP y antes del límite'],
  [G, K, 'if (!(await canalEncendido(canal)) || (!crisis && ', 'if ((!crisis && ', 'un canal apagado sigue apagado'],
  [G, K, 'corta: { es: "El Compa, IA:"', 'corta: { es: ""', 'sale sin «El Compa, IA:»'],
  [G, K, 'const DE_PERSONA_O_BAJA = ["baja", "alta", "soporte", "aviso"];', 'const DE_PERSONA_O_BAJA = ["baja", "alta"];', 'persona o STOP/START'],
  [G, K, 'YA_SE_PRESENTA.test(texto)) return texto;', 'false) return texto;', 'repite la marca'],
  [G, K, 'o = { ...o, texto: marca(o.texto), ...(o.guardar === undefined ? {} : { guardar: marca(o.guardar) }) };', '', 'antes de recortar'],
  [G, P, '"ASISTENTE AUTOMÁTICO", "AUTOMATIC ASSISTANT"', '"SIN IA", "NO AI"', 'asistente automático'],
];
let bien = 0;
for (const [g, f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${g} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
