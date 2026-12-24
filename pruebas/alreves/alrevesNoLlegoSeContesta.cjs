// Prueba al revés del guardián noLlegoSeContesta (S-104, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const L = 'apps/web/lib/', R = ENT.RAIZ, G = 'noLlegoSeContesta', F = L + 'citas-flujo.ts', E = L + 'ayuda-etapa.ts', A = L + 'ayuda-cita.ts', N = L + 'cita-no-llego.ts';
let bien = 0, total = 0;
const casos = [
  [F, 'const hasta = await abrirEspera(c, o.id, o.detail);', "const hasta = { es: '', en: '' };", 'no abre el tiempo'],
  [F, '{ dinero: dineroEspera(hasta, queda) }', '{ dinero: QUEDA_BI(queda) }', 'da el depósito por perdido'],
  [E, "hs.status in ('open', 'escalated')", "hs.status = 'open'", 'deja de estar detenido'],
  [E, 'export const PUEDE_SIFUI = `coalesce(${FALTO} and ${SIFUI_HASTA} > now() and ', 'export const PUEDE_SIFUI = `coalesce(${FALTO} and ', 'fuera de su tiempo'],
  [N, 'and ${DESHACE_SQL}`', '`', 'se deshace'],
  [L + 'ayuda.ts', "and reason <> 'sifui'", '', 'pasa al equipo en vez de devolverse'],
  [N, "      await seDebe(c, { opId: x.op, idem: llave,", "      if (false) await seDebe(tx as never, { opId: x.op, idem: llave,", 'no queda escrito'],
  [L + 'barrido.ts', '(await import("./cita-no-llego")).barrerSiFui()', '0', 'nadie corre'],
  [A, 'if (siFui && dec === "alt") return no(', 'if (false) return no(', 'a medias'],
  [A, 'if (siFui && dec === "no" && maxi > 0) {', 'if (false) {', 'sin que nadie lo decida'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  const malo = typeof a === 'function' ? a(orig) : orig.replace(a, () => b);
  if (malo === orig) { console.log(`  ✗ no encontré en ${f}: ${String(a).slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, malo);
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${String(a).trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
