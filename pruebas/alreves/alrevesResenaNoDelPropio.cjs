// Prueba al revés de resenaNoDelPropio (29 nov, 0242): el dueño y el equipo activo no reseñan su propio negocio. Cada caso rompe una de las tres
// puntas a propósito (el chequeo del servidor, el disparador de la base, el botón de la ficha) y el guardián tiene que fallar con SU mensaje;
// después se restaura y los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'resenaNoDelPropio';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const MIG = 'packages/db/migrations/0242_resena_no_del_propio_negocio.sql';
// [archivo, texto a cambiar, texto roto, parte del mensaje que debe salir]
const casos = [
  // El servidor deja de mirar si quien escribe es del negocio.
  ['apps/web/lib/resenas.ts', 'if (await esDelNegocio(c, b.id, userId)) return no(', 'if (false) return no(', 'no mira esDelNegocio(c, …) dentro de la transacción'],
  // El servidor mira, pero después de escribir.
  ['apps/web/lib/resenas.ts', '    if (await esDelNegocio(c, b.id, userId)) return no("No puedes reseñar tu propio negocio.", "You can\'t review your own business.");\n', '', 'no mira esDelNegocio(c, …) dentro de la transacción'],
  // Otra frase: ya no es la del catálogo.
  ['apps/web/lib/resenas.ts', 'You can\'t review your own business.', 'Not allowed.', 'no rechaza con «No puedes reseñar tu propio negocio.»'],
  // El equipo activo ya no cuenta.
  ['apps/web/lib/resenas.ts', "m.user_id = $2::uuid and m.status = 'active')`, [negocio, userId])", "m.user_id = $2::uuid and m.status = 'removed')`, [negocio, userId])", 'esDelNegocio tiene que mirar el dueño'],
  // La base: el disparador desaparece (la migración ya no lo crea).
  [MIG, 'create trigger reviews_no_del_propio before insert on reviews', 'create trigger reviews_otro_nombre before insert on reviews', 'ninguna migración deja puesto el disparador reviews_no_del_propio'],
  // La base: la función deja de rechazar al equipo.
  [MIG, "or exists (select 1 from business_members m where m.business_id = new.business_id and m.user_id = new.user_id and m.status = 'active')", '', 'la función reviews_no_del_propio tiene que rechazar'],
  // La pantalla: el botón de la ficha vuelve a mostrarse al dueño.
  ['apps/web/app/(app)/n/[id]/Resenas.tsx', 'const boton = r.propio ? null : ', 'const boton = ', 'el botón se esconde con r.propio'],
  ['apps/web/app/(app)/n/[id]/FichaNueva.tsx', 'rs.r.propio ? undefined : <button', '<button', 'el botón se esconde con r.propio'],
];
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
