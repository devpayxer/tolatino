// Prueba al revés del guardián noLlegoSeContesta (S-104, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const L = 'apps/web/lib/', R = ENT.RAIZ, G = 'noLlegoSeContesta', F = L + 'citas-flujo.ts', E = L + 'ayuda-etapa.ts', A = L + 'ayuda-cita.ts', N = L + 'cita-no-llego.ts', P = 'apps/web/app/panel/Citas.tsx';
let bien = 0, total = 0;
const casos = [
  [F, 'if (!pro) { // S-104 · puede contestar «Sí fui»; hasta entonces el depósito no es de nadie\n        const hasta = await abrirEspera(c, o.id, o.detail);', "if (!pro) {\n        const hasta = { es: '', en: '' };", '«No llegó» no abre el tiempo'],
  [F, '\n      const hasta = await abrirEspera(c, o.id, o.detail);', "\n      const hasta = { es: '', en: '' };", '«No había nadie» no abre el tiempo'],
  [F, 'if (P && rep) {', 'if (rep || E) {', '«No había nadie» no abre el tiempo'],
  [F, '{ dinero: dineroEspera(hasta, queda, "casa") }', '{ dinero: QUEDA_BI(queda) }', 'de «No había nadie» da el depósito por perdido'],
  [F, 'dineroEspera(hasta, queda, vuelve ? "vuelve" : "ausente")', 'QUEDA_BI(queda)', 'de «No había nadie» da el depósito por perdido'],
  [P, 'items: [{ l: E2("No había nadie", "Nobody home"), v: "secondary", icon: null, off: c.pending, onClick: () => abreNoLlego(c, x.numero) }] });\n      else if', 'items: [{ l: E2("No había nadie", "Nobody home"), v: "secondary", icon: null, off: c.pending, onClick: () => paso(c, who, "nadie") }] });\n      else if', 'al primer toque'],
  [P, 'niega = Q.equipo ? null : alEquipo ? S1(E2("No se hizo", "It did not happen"), "nosehizo", "secondary") : {', 'niega = Q.equipo ? null : alEquipo ? S1(E2("No se hizo", "It did not happen"), "nosehizo", "secondary") : who.numero ? S1(E2("No llegó", "No-show"), "nollego", "secondary") : {', 'al primer toque'],
  [P, 'if (c.ui.nlNum !== x.numero) return null;', 'if (c.ui.nlNum !== x.numero) { marcar(); return null; }', 'sin que la confirmen'],
  [P, 'if (noHubo) return { blocks: [...out, ...noHubo,', 'if (noHubo) out.push(...noHubo); if (!x) return { blocks: [...out, ...noHubo,', 'se ven los otros pasos'],
  [P, '{ motivo: d.m || null, nota: d.t, foto: d.foto })', 'null)', 'sin su formulario'],
  [F, ' && rubro === "auto" && !aDom(o.det) && !o.det?.emer;', ' && rubro === "auto";', 'fuera del taller'],
  [F, 'enManosDelEquipo(o.det, o.detail)) return no(', 'false) return no(', 'en manos del equipo, el negocio marca'],
  [L + 'citas-salidas.ts', 'return !!s?.eq && ', 'return !!s && !s && ', 'ya no mira'],
  [P, '!Q.no && !Q.equipo,', '!Q.no,', 'el panel ofrece'],
  [P, '...(noTrajo ? [noLlegoB(c, x)] : [])', '...(noTrajo ? [S1("No", "nollego", "secondary")] : [])', 'al primer toque'],
  [N, " - 'nl' - 'ausencia'", " - 'nl'", 'al deshacerlo queda'],
  [N, " and not o.details ? 'ausencia' and ", ' and ', 'se cierra solo por el silencio'],
  [F, '{ dinero: dineroEspera(hasta, queda, bellDom(o.det) ? "casa" : "local") }', '{ dinero: QUEDA_BI(queda) }', 'de «No llegó» da el depósito por perdido'],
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
