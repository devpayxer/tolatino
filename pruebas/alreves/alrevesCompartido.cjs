// Prueba al revés de purgaNoSacaLoCompartido (29 nov, revisión de Fable de 415550c, punto 5; 0250): la purga de una cuenta no saca del almacén un
// archivo que otra fila viva usa (la foto de la galería de un negocio copiada en una novedad de quien se purga). sacarAnotadas mira archivoEnUso antes
// de borrar (por la llave primaria y por las copias), fotosFuera solo se llama desde ahí, quien borra fotos con sus variantes dice por qué no rompe una
// copia, la base guarda shared_at y Privacidad no las cuenta como «fuera del almacén»; y la prueba lo mira.
// Cada caso mete el defecto y el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'purgaNoSacaLoCompartido';
const P = 'apps/web/lib/datos/purgar.ts', U3 = 'apps/web/app/admin/U360.tsx', SQL = 'packages/db/migrations/0250_almacen_huerfanas.sql',
  RT = 'apps/web/lib/datos/retener.ts', NV = 'apps/web/lib/novedades.ts';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // (1) Sin mirar si otra fila viva usa el archivo, o mirando solo una parte.
  [P, '      if (await archivoEnUso(f.url)) {', '      if (false) {', 'sacarAnotadas mira archivoEnUso ANTES de sacar la foto'],
  [P, "\n         or exists (select 1 from media where url = $1 and url like '/medios/%' and strpos(url, id::text) = 0 and purged_at is null)", '', 'archivoEnUso busca otra fila viva por la llave primaria'],
  [P, 'select exists (select 1 from media where id = $2::uuid and url = $1 and purged_at is null)', 'select exists (select 1 from media where id = $2::uuid and url = $1)', 'archivoEnUso busca otra fila viva por la llave primaria'],
  // (2) y (3) Alguien más borra fotos sin mirarlo.
  [RT, 'import { db } from "../db";\n', 'import { db } from "../db";\nexport const sacarDeUna = async () => (await import("./purgar")).fotosFuera([]);\n', 'fotosFuera (borra la maestra, sus variantes y su copia de revisión) solo se llama desde sacarAnotadas'],
  [NV, 'import { quedanEnHoy } from "./hoy";\n', 'import { quedanEnHoy } from "./hoy";\nimport { borrarObjeto } from "./medios";\nimport { clavesVariantes } from "./fotos-variantes";\nexport const quitarFoto = async (k: string) => { await borrarObjeto(k); for (const v of clavesVariantes(k)) await borrarObjeto(v); };\n', 'borra una foto con sus variantes y no está en BORRAN_FOTOS'],
  // (4) La base y Privacidad.
  [SQL, 'alter table media_deletions add column if not exists shared_at timestamptz;\n', '', 'media_deletions.shared_at'],
  [U3, 'v: String(x.purga.fotos - x.purga.fotosEsperan - x.purga.fotosCompartidas)', 'v: String(x.purga.fotos - x.purga.fotosEsperan)', 'Privacidad no cuenta como «fuera del almacén» la foto que se quedó'],
  // (5) La prueba deja de mirarlo.
  ['pruebas/e2e/huerf9b.cjs', '`la purga de quien publicó la novedad NO saca del almacén la foto de la galería del negocio', '`la purga de quien publicó la novedad no rompe la galería', 'la prueba no comprueba «la purga de quien publicó la novedad NO saca'],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(path.dirname(f))}/${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
