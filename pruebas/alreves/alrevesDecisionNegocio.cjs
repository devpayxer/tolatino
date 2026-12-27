// Prueba al revés de Hogar 2 (23 dic): decisionLlegaAlNegocio. Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad en la base y en el servidor: pruebas/e2e/admin-citas-cierre.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const G = 'decisionLlegaAlNegocio', AC = 'apps/web/app/admin/acciones-colas.ts', DN = 'apps/web/lib/admin-dinero.ts';
const casos = [
  [G, AC, 'if ("decision" in r && r.decision) await avisarDecisionAlNegocio', 'if (false) await avisarDecisionAlNegocio'], // no avisa al decidir
  [G, AC, 'await avisarDecisionAlNegocio(id, r.ayuda,', 'void (id, r.ayuda,'], // no avisa al reponer la visita de un plan
  [G, AC, 'await avisarDecisionAlNegocio(id, r.ayuda, { decision: { es: `repusimos', 'void (id, r.ayuda, { decision: { es: `repusimos'], // ni al reponer el pedido
  [G, AC, ': devuelto ? { es:', ': devuelto ? null : false ? { es:'], // devuelve y no lo dice
  [G, AC, 'return { ok: true as const, decision, mensaje: E2("Resuelta. La cita', 'return { ok: true as const, mensaje: E2("Resuelta. La cita'], // la cancelada no avisa
  [G, AC, ', unaVez: `sop_decidido:${caso}`', ''], // puede salir dos veces
  [G, AC, '{ num: h.hnum, sobre:', '{ num: h.hnum, motivo: "x", sobre:'], // lleva lo que se le escribió al cliente
  [G, DN, "count(*) filter (where status in ('captured', 'partially_refunded', 'refunded'))::int as n", 'count(*)::int as n'], // cuenta las soltadas
  [G, 'apps/web/lib/admin-usuarios.ts', 'sum(p.amount_cents) filter (where p.status in', 'sum(p.amount_cents - p.refunded_cents) filter (where p.status in'], // neto
  [G, 'apps/web/lib/admin-tx.ts', '(rubro === "salud" || rubro === "pro")', '(rubro === "pro")'], // sale el motivo de salud
  [G, 'packages/db/migrations/0842_aviso_decision_negocio.sql', "true, false, 'negocio', false,", "true, false, 'cliente', false,"],
  [G, AC, 'const SOBRE: Record', '// los nombres\nconst SOBRE: Record', false], // control: un comentario
];
let bien = 0;
if (!SOLO_TEXTOS) LOTE.preparar(casos.map((c) => c[0]), R); // un proceso por guardián, con el árbol limpio
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { if (SOLO_TEXTOS) execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(g, R); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer && (!falla || out.includes(g));
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
