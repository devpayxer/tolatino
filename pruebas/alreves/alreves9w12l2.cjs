// Prueba al revés de adminReparto12l2 (9w-12l2: «Cada semana», calificación del Mandao y mensajes del viaje en el Super Admin; tramoQuitar con la ciudad del rol).
// Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const AD = 'apps/web/lib/admin-reparto-9w.ts', CS = 'apps/web/lib/cada-semana-admin.ts', AV = 'apps/web/app/admin/acciones-reparto-vivo.ts', AR = 'apps/web/app/admin/acciones-reparto.ts', RA = 'apps/web/lib/repartidor-admin.ts', PG = 'apps/web/app/admin/transacciones/cada-semana/page.tsx';
const G = 'adminReparto12l2';
const casos = [
  [G, CS, 's.puede("tx", "aprobar")', 's.puede("tx", "ver")', 'pausar un «Cada semana» con solo «ver»'],
  [G, CS, 'm.length < 3 || m.length > 200', 'm.length > 200', 'pausar sin motivo'],
  [G, CS, 'r.city_id = any($2::text[])', 'true or $2::text[] is null', 'pausar uno de otra ciudad'],
  [G, CS, 'for update', '', 'dos equipos pausan a la vez sin candado'],
  [G, CS, 'esSuPersona(c, s.id, r.usuario)', 'esSuPersona(c, s.id, null)', 'el equipo pausa el «Cada semana» de su propia persona'],
  [G, CS, 'reason: m }', 'reason: null }', 'la auditoría sin motivo'],
  [G, AV, 's.puede("tx", "aprobar")) return no(E2("Tu rol no cambia los «Cada semana».', 's.puede("tx", "ver")) return no(E2("Tu rol no cambia los «Cada semana».', 'la acción sin el permiso de aprobar'],
  [G, AD, 'r.id < $3::bigint', 'r.id <> $3::bigint', 'la lista sin cursor'],
  [G, AD, 'm.stars is not null', 'true', 'el detalle no lee la calificación'],
  [G, AD, 'm.note is not null as "conNota"', 'm.note as "conNota"', 'la nota escrita sale al detalle'],
  [G, RA, 'm.note is not null as "conNota"', 'm.note as "conNota"', 'la nota escrita sale al 360°'],
  [G, RA, "m.stars is not null and ($2::text[] is null or m.city_id = any($2::text[]))\n        order by", "m.stars is not null\n        order by", 'el 360° sin la ciudad del rol en la calificación'],
  [G, AD, 'from delivery_leg_contacts c', 'from delivery_leg_events c', 'el detalle no muestra los mensajes del viaje'],
  [G, AR, 'where l.id = $1::bigint and ($2::text[] is null or sh.city_id = any($2::text[]))', 'where l.id = $1::bigint', 'tramoQuitar lee el tramo de otra ciudad'],
  [G, PG, 'requerir("tx", "ver")', 'requerir("tx", "aprobar")', 'la página con otro permiso'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
