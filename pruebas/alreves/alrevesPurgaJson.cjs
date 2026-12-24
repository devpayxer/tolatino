// Prueba al revés de purgaDentroDeJson (19 dic, 0489, mandato C-1): se inyecta el defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const GEN = 'scripts/datos/mapa.mjs', MAPA = 'packages/db/mapa-de-datos.json', P = 'apps/web/lib/datos/purgar.ts', V = 'apps/web/lib/visitas.ts', S = 'apps/web/lib/solicitudes.ts';
const G = 'purgaDentroDeJson';
const casos = [
  [G, GEN, '){0,24}$`);', '){0,24}.*$`);'], // «quita:» con cualquier cosa detrás
  [G, GEN, 'export const RAICES_QUE_SE_LEEN = ["casa", "to",', 'export const RAICES_QUE_SE_LEEN = ["to",'], // quitar la casa entera
  [G, GEN, '!(VALORES.some((re) => re.test(v)) || QUITA.test(v))', '!(VALORES.some((re) => re.test(v)) || v.startsWith("quita:") || v.includes("#-"))'], // SQL escrito en el mapa
  [G, MAPA, '"details": "quita:casa.dir,accesoNota,', '"details": "quita:accesoNota,'], // la dirección de la casa queda en la cita
  [G, MAPA, '"details": "quita:casa.dir,accesoNota,nombre,', '"details": "quita:casa.dir,accesoNota,nombre,edad,'], // se quita la regla de edad de la puerta que lee Noche
  [G, MAPA, 'to.label,to.street,to.apt,to.zip,', 'to.label,to.apt,to.zip,'], // la calle de entrega queda en el pedido
  [G, MAPA, 'seguro.insurer,seguro.plan,seguro.last4,seguro.nombre', 'seguro.insurer,seguro.plan,seguro.nombre'], // el seguro médico queda
  [G, MAPA, '"form": "quita:nota,acceso,medidas,casa.dir,pieza,parte,lado,medida"', '"form": "quita:acceso,medidas,casa.dir,pieza,parte,lado,medida"'], // la nota de la solicitud queda
  [G, MAPA, '"form": "quita:nota,acceso,medidas,casa.dir,pieza,parte,lado,medida"', '"form": "quita:nota,acceso,medidas,casa.dir,parte,lado,medida"'], // C-2a: la pieza que escribió la persona queda
  [G, P, 'await B.uno("repaso", () => repasarPurgadas());', ''], // las cuentas ya borradas no se repasan
  [G, P, "await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`purga:${u.id}`]);\n", ''], // el repaso sin el candado de la purga
  [G, V, '...(dom ? { dom: true } : {}),', '...(dom ? { dom: true } : {}), telefono: String(f.clave),'], // un dato personal nuevo dentro de details, sin clasificar
  [G, S, 'medidas: medidas || null, cuando: "sem", casa: { dir: casa.dir, tenure: casa.tenure },', 'medidas: medidas || null, cuando: "sem", casa: { dir: casa.dir, tenure: casa.tenure }, correo: nota,'], // lo mismo dentro de form
];
let bien = 0;
for (const [g, f, a, b] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (falla) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
