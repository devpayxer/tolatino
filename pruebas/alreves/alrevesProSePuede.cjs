// Prueba al revés de proSePuede (24 dic, Profesionales · PR-2a A y B; guardianes/fragmentos/pro-se-puede.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura
// y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/pro-se-puede.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'proSePuede', L = 'apps/web/lib/', S = L + 'citas-salud.ts', U = L + 'pro-publico.ts', N = 'apps/web/app/(app)/n/[id]/', K = 'apps/web/app/(app)/cita/[num]/CasoPro.tsx';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [S, 'G: T.filter((p) => p.lic == null || p.lic > 0)', 'G: T', 'toma un servicio quien recibe citas'],
  [S, 'who.length && (cat === "NEG-PRO" || W.some(', 'who.length && (W.some(', 'toma un servicio quien recibe citas'],
  [S, 'quienToma(await gente(c, x, s.id), s.who, cat);', '{ G: await gente(c, x, s.id), sinLic: false };', 'usan la misma regla de quién atiende'],
  [S, '|| x.off.citas || x.off.svc) return null;', ') return null;', 'con las citas apagadas o pausadas'],
  [S, 'if (x.plan !== "pro" && !citasSinTope(cat) && (await mesLleno(negocio, x.mes))) return null;', '', 'con el tope del mes lleno'],
  [U, 'booking: hay.size > 0', 'booking: true', 'ofrece pedir solo lo que alguien puede tomar'],
  [N + 'tramite/page.tsx', '!s.toma.length', 's.k === "walk"', 'vuelve a la ficha'],
  [N + 'Pro.tsx', '!walk && !s.toma.length;', 'false;', 'dice que se llame'],
  [L + 'servicios.ts', '!toman(s.id, hacen(s.id)).length', 'false', 'el panel avisa lo que nadie puede tomar'],
  [L + 'pro-comun.ts', 'dice: p.licRev ? {', 'dice: false ? {', 'se dice en revisión'],
  [N + 'tramite/Tramite.tsx', '= licenciaDice(pp, prof?.lic)', '= { titulo: pp.lic?.titulo ?? null, dice: { es: "", en: "" } }', 'con una sola función (licenciaDice)'],
  [K, 'marca.v === verV ? marca.l : []', 'marca.l', 'son de la versión que se está mirando'],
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
