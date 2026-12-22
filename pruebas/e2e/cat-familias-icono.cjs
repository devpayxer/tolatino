// 22 dic (S-1b) · Una categoría con catálogo no tiene familias con el ícono de reserva: cada familia encendida (catalog_families) de toda categoría con perfiles cargados,
// esté o no encendida, tiene su ícono en lib/categoria-vista.ts (ICONO_FAMILIA), ese ícono existe en el paquete y no se repite en la misma fila. También: el ejemplo de la
// nota de la reserva sale de la especialidad y ninguno habla de salud (lib/nota-ejemplo.ts).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/cat-familias-icono.cjs (solo la base; no necesita el servidor)
const ENT = require('../lib/entorno.cjs');
const { execSync } = require('child_process'), fs = require('fs'), path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) { console.error('  ✗', m); process.exit(1); } n++; console.log('  ✓', m); };
const { ICONO_FAMILIA } = cargarApp('apps/web/lib/categoria-vista.ts', { 'apps/web/lib/db.ts': { db: () => ({}) } });
const { notaEjemplo } = cargarApp('apps/web/lib/nota-ejemplo.ts', {});
const datos = fs.readFileSync(path.join(ENT.RAIZ, 'packages/ui/src/core/iconos-categoria-datos.ts'), 'utf8');
const F = sql(`select f.category_id || '|' || f.key from catalog_families f where f.status = 'on' and exists (select 1 from subcategory_profiles p join subcategories s on s.id = p.subcategory_id where s.category_id = f.category_id) order by 1`).split('\n').filter(Boolean).map((l) => l.split('|'));
const cats = [...new Set(F.map(([c]) => c))];
ok(['NEG-AUTO', 'NEG-BELL', 'NEG-HOGAR'].every((c) => cats.includes(c)), `con catálogo cargado: ${cats.join(', ')}`);
for (const c of cats) {
  const K = F.filter(([x]) => x === c).map(([, k]) => k), I = K.map((k) => ICONO_FAMILIA[c]?.(k));
  const faltan = K.filter((k, i) => !I[i] || !datos.includes(`"${I[i]}":`));
  ok(!faltan.length, `${c}: sus ${K.length} familias tienen ícono en el paquete${faltan.length ? ` · faltan: ${faltan.join(', ')}` : ''}`);
  ok(new Set(I).size === I.length, `${c}: ninguno se repite`);
}
// Decisión DM · el nombre corto de «deco» en Fiestas (0573), y «papelería» suma las invitaciones sin quitar la librería.
ok(sql(`select name->>'es' || '|' || (name->>'en') from catalog_families where category_id = 'NEG-FIESTA' and key = 'deco'`) === 'Decoración, flores y más|Decor, flowers & more', 'Fiestas: «Decoración, flores y más», en los dos idiomas');
ok(sql(`select count(*) from synonyms where active and target_kind = 'query' and (term, target) in (('papeleria', 'invitacion'), ('stationery', 'invitation'))`) === '2', '«papelería» y «stationery» encuentran también las invitaciones');
const S = sql(`select id from subcategories where category_id = 'NEG-BELL' order by id`).split('\n'), malo = /alerg|embaraz|pregnan|medic|enferm|dolor|pain|piel|skin|lesi|injur|cirug|surg/i;
ok(S.every((s) => { const e = notaEjemplo([s]); return [e.a, e.k].every((b) => b.es && b.en && b.es !== b.en && !malo.test(b.es + b.en)); }), `${S.length} especialidades: ejemplo en ES y EN, ninguno de salud`);
ok(notaEjemplo(['NEG-BELL-01']).a.es !== notaEjemplo(['NEG-BELL-17']).a.es && notaEjemplo(['NEG-BELL-01', 'NEG-BELL-17']) === notaEjemplo([]), 'cambia con la especialidad; con varias distintas, el general');
console.log(`\ncat-familias-icono · ${n} comprobaciones en verde`);
