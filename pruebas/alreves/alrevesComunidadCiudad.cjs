// Prueba al revés del guardián comunidadSoloSuCiudad (OP1 · D, 11 dic): una publicación de otra ciudad se lee por su enlace; comentar y votar, solo en la
// Comunidad de su ciudad (la de su perfil o la que está viendo, de la cookie del servidor). Cada caso pone el defecto; el guardián debe fallar con SU
// renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'comunidadSoloSuCiudad';
const H = 'apps/web/lib/comunidad-hilo.ts', A = 'apps/web/app/(app)/comunidad/acciones.ts', HI = 'apps/web/app/(app)/comunidad/p/[id]/Hilo.tsx';
const casos = [
  // comentar sin mirar la ciudad (la primera vez que sale: en comentar)
  [H, '    const fuera = await fueraDeSuCiudad(c, userId, p.city_id, donde);\n    if (fuera) return fuera;\n    const u = await quien(', '    const u = await quien('],
  // votar (publicación o comentario) sin mirarla
  [H, '    const fuera = await fueraDeSuCiudad(c, userId, t.city_id, donde);\n    if (fuera) return fuera;\n', ''],
  // la encuesta sin mirarla
  [H, 'That poll is gone.");\n    const fuera = await fueraDeSuCiudad(c, userId, p.city_id, donde);\n    if (fuera) return fuera;\n', 'That poll is gone.");\n'],
  // la regla deja cualquier ciudad
  [H, 'coalesce(u.home_city_id = $2 or $3::text = $2, false) as ok', 'true as ok'],
  // la ciudad que está viendo sale de lo que manda el cliente
  [A, 'const dondeEsta = async (u: { id: string }) => (await ubicacion(u)).c.id;', 'const dondeEsta = async (u: { id: string; ciudad?: string }) => u.ciudad ?? null;'],
  // una acción no pasa la ciudad
  [A, 'votarEncuesta(q.u.id, texto(id, 20), Number(opt), await dispositivo(true), await dondeEsta(q.u))', 'votarEncuesta(q.u.id, texto(id, 20), Number(opt), await dispositivo(true), null)'],
  // la pantalla: participa en todas las ciudades
  ['apps/web/app/(app)/comunidad/sesion.ts', 'participa: [...new Set([p.ciudad, loc.c.id]', 'participa: [...new Set([...cs.map((c) => c.id), p.ciudad, loc.c.id]'],
  // la pantalla: la caja de comentar en escritorio para otra ciudad
  [HI, '{D && !h.cerrados && !san && puede && (', '{D && !h.cerrados && !san && ('], // QA1 (sanción) va delante
  // la pantalla: los votos de los comentarios activos
  [HI, 'onUp: puede ? () => void votar(c, 1) : undefined', 'onUp: () => void votar(c, 1)'],
  // la pantalla: los votos de la publicación activos
  ['apps/web/app/(app)/comunidad/p/[id]/Publicacion.tsx', 'onVote={puede ? (v) => void acc.votar(pub, v) : undefined}', 'onVote={(v) => void acc.votar(pub, v)}'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    // Un archivo NUEVO (una migración posterior): se crea y se quita.
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ya existe ${f}`); continue; }
    fs.writeFileSync(ruta, b);
    let r; try { r = correr(G); } finally { fs.unlinkSync(ruta); }
    informe(`${f.split('/').pop()}: nueva`, r);
    continue;
  }
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
