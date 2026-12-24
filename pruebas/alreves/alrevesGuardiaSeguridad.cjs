// Prueba al revés de guardiaDeSeguridad (Hogar H-3, 24 dic). Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad en la base y en el servidor: pruebas/e2e/hogar-guardia.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const G = 'guardiaDeSeguridad', L = 'apps/web/lib/guardia.ts', SG = 'apps/web/lib/seguridad-cita.ts', M = 'packages/db/migrations/0848_guardia_de_seguridad.sql';
const casos = [
  ['apps/web/lib/admin-notif.ts', 'n.ref_id = sc.number and caso_reservado(sc.id, $3::uuid)', 'n.ref_id = sc.number and false'], // el registro de avisos se lo dice a la otra parte
  ['apps/web/lib/soporte-equipo.ts', 'if ([k, d].some((x) => x.topic === "seguridad" && x.operation_id))', 'if (false)'], // unirlo lo calla
  ['apps/web/lib/soporte-equipo.ts', 'if (k.topic === "seguridad" && k.operation_id)', 'if (false)'], // ligarlo a otra cosa le quita la reserva
  [SG, 'g.llamarGuardia(r.numero!)', 'g.RONDAS'], // no suena en el momento
  ['apps/web/lib/barrido.ts', '["guardia", async', '["guardiaX", async'], // el barrido no sigue
  [L, 'guardia_llama(c.id) as staff', "(select array_agg(m.user_id) from staff_members m) as staff"], // a cualquiera
  [M, ' and not caso_reservado(c.id, m.user_id)', ''], // a la otra parte de la visita
  [M, 'cuenta_que_queda(m.user_id) is distinct from cuenta_que_queda(c.user_id)', 'true'], // a quien lo abrió
  [M, "and p.action = 'editar' and p.allowed", "and p.action = 'ver' and p.allowed"], // a quien solo mira
  [M, "(cardinality(m.cities) = 0 or c.city_id = any (m.cities))", 'true'], // a otra ciudad
  [L, ' and c.assigned_staff_id is null', ''], // sigue sonando ya tomado
  [L, ' and c.assigned_staff_id is null and', ' and c.assigned_staff_id is null and c.escalated_to is null and'], // pasarlo a otra área lo calla
  [L, '{ num: x.num, ciudad: x.ciudad }', '{ num: x.num, ciudad: x.ciudad, quien: x.uid }'], // lleva un dato de más
  [M, "('sop_seguridad', 'crit'", "('sop_seguridad', 'mod'"], // de noche no suena
  [M, 'revoke update, delete on safety_pages from tolatino_app;', ''], // las llamadas se cambian
  [L, 'if (!s.puede("sop", "editar")) return false;', ''], // entra cualquiera
  ['apps/web/lib/citas-panel.ts', 'import "server-only";', 'import "server-only";\nconst _x = "select 1 from safety_pages";'], // el panel lo lee
  [L, 'export const RONDAS = 24;', '// tope\nexport const RONDAS = 24;', false], // control: un comentario
];
let bien = 0;
if (!SOLO_TEXTOS) LOTE.preparar(casos.map(() => G), R); // un proceso por guardián, con el árbol limpio
for (const [f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { if (SOLO_TEXTOS) execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(G, R); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer && (!falla || out.includes(G));
  console.log(`  ${ok ? '✓' : '✗'} ${G} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
