// Prueba al revés del guardián reclamoFrenaLosPasos (S-85, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'reclamoFrenaLosPasos', F = 'apps/web/lib/citas-flujo.ts', E = 'apps/web/lib/ayuda-etapa.ts', A = 'apps/web/lib/ayuda-cita.ts', X = 'const freno = await frenoPorReclamo(c, o.id, paso); if (freno) return { ok: false, msg: freno };';
let bien = 0, total = 0;
const casos = [
  [F, X, '', 'sin mirar si el cliente reclamó'],
  [F, (o) => o.replace(X, '').replace('if (paso === "llego") { if (o.detail || o.det?.rubro === "pro") return ya;', (z) => `${z} ${X}`), null, 'antes de todos los pasos'],
  [F, (o) => { const Y = X.replace('paso)', '"cambio")'); return o.replace(Y, ''); }, null, 'citaCambio mueve la hora'],
  ['apps/web/lib/citas-negocio.ts', X.replace('paso)', '"pasar")'), '', 'pasarCita cambia a quien atiende'],
  [F, X.replace('paso)', '"eta")'), '', 'citaEta sigue adelante'],
  ['apps/web/lib/estimados.ts', X.replace('paso)', '"estimado")'), '', 'mandarEstimado sigue adelante'],
  ['apps/web/lib/estimados.ts', X.replace('paso)', '"extra")'), '', 'pedirExtra sigue adelante'],
  ['apps/web/lib/citas-negocio.ts', X.replace('paso)', '"cambio")'), '', 'el negocio propone otra hora'],
  [F, X.replace('paso)', '"cliente")'), '', 'el cliente acepta la otra hora'],
  ['apps/web/lib/visitas-cambio.ts', 'const freno = await frenoPorReclamo(c, o.id, "cliente"); if (freno) return await mal({ ok: false, msg: freno });', '', 'el cliente cambia la hora'],
  ['apps/web/lib/citas.ts', 'const freno = cam ? await frenoPorReclamo(c, cam.id, "cliente") : null;', 'const freno = null;', 'el cliente cambia la cita al reservar'],
  [E, "status in ('open', 'escalated')`, [opId]", "status = 'open'`, [opId]", 'está en revisión'],
  [A, 'if (noAtendio && dec === "no") await (await import("./citas-no-atendida")).avisarSiAtendio(numero); else ', '', 'con su plazo'],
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
