// 31 dic · Prueba al revés del guardián contactoDelRecomendado (el contacto que deja quien recomienda es solo para el equipo): se inyecta el defecto, el guardián
// debe fallar con SU mensaje; se restaura. Cada caso lleva, al final, lo que se rompe.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'contactoDelRecomendado', A = 'apps/web/app/(app)/';
const AC = 'apps/web/app/admin/acciones-colas.ts', CO = A + 'c/[slug]/Comida.tsx', CA = A + 'c/[slug]/CategoriaVista.tsx', SC = A + 'c/[slug]/SemillasComida.tsx', LI = A + 'limpio/Lista.tsx', AR = A + 'c/[slug]/Armazon.tsx', TQ = 'apps/web/lib/toques.ts', NU = 'apps/web/lib/semillas-prueba.ts';
const casos = [
  [AC, '"where", address from recommendations', '"where", address, contact_phone from recommendations', 'crear la semilla vuelve a leer el contacto'],
  [AC, 'name, "where", address, created_by)', 'name, "where", address, phone, created_by)', 'la semilla se guarda con un contacto'],
  [CO, 'select id::text, name, address from seed_listings', 'select id::text, name, address, phone from seed_listings', 'la página de Comida vuelve a pedirlo'],
  [CA, 'select id::text, name, address from seed_listings', 'select * from seed_listings', 'la página de la categoría pide todas las columnas'],
  [AR, 'semillas: { items: { id: string; name: string;', 'semillas: { items: { id: string; phone: string; name: string;', 'el contacto vuelve a viajar a la pantalla'],
  [SC, 'contarToqueSemilla(x.id, "categoria"); router.push(`/publica?semilla=${x.id}`);', 'location.href = `tel:${x.name}`;', 'el botón de hoy vuelve a llamar'],
  [LI, '{hoja.address ? <button', '{"phone" in hoja ? <a href="#">x</a> : null}{hoja.address ? <button', 'la hoja nueva vuelve a llevar un contacto'],
  [TQ, "and s.status = 'shown'", "and s.status = 'shown' and s.phone is not null", 'el toque vuelve a mirar si hay contacto'],
  [NU, null, 'import { db } from "./db";\nexport const x = () => db().query(`select s.*, r.id from seed_listings s join recommendations r on r.seed_id = s.id`);\n', 'otra consulta nueva pide todas las columnas'],
  [NU, null, 'import { db } from "./db";\nexport const x = () => db().query(`select contact_phone from recommendations where id = 1`);\n', 'otro archivo lee el contacto'],
];
let bien = 0;
for (const [f, a, b, que] of casos) {
  const ruta = `${R}/${f}`, nuevo = a === null, orig = nuevo ? null : fs.readFileSync(ruta, 'utf8');
  if (!nuevo && !orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, nuevo ? b : orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { out = String(e.stderr).split('\n').find((l) => l.includes(`[${G}]`)) || ''; falla = !!out; }
  finally { if (nuevo) fs.rmSync(ruta, { force: true }); else fs.writeFileSync(ruta, orig); }
  console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${que})${out ? ' → ' + out.trim().slice(0, 150) : ''}`); if (falla) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
