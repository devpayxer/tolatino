// Prueba al revés del guardián archivoPorPersonaConIndice (28 nov, LAUNCH 9b «El archivo de datos lee tablas sin índice por la columna de la persona»):
// toda tabla del mapa de datos que el archivo de una persona lee por su columna (datosDeCuenta) lleva un índice btree que EMPIEZA por esa columna, sin
// «where» o con «where <columna> is not null» (0233). Se inyecta el defecto, el guardián debe fallar con SU mensaje ([archivoPorPersonaConIndice]); se
// restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'archivoPorPersonaConIndice', M = 'packages/db/migrations/0233_archivo_indice_por_persona.sql', X = 'apps/web/lib/datos/exportar.ts', MJ = 'packages/db/mapa-de-datos.json';
const casos = [
  // Falta el índice de compa_messages (el de siempre: solo el parcial de sender = 'user').
  [M, 'create index if not exists compa_messages_user_id_archivo_idx on compa_messages (user_id, id) where user_id is not null;\n', ''],
  // Un parcial que la consulta no cumple.
  [M, 'on compa_messages (user_id, id) where user_id is not null;', "on compa_messages (user_id, id) where sender = 'user';"],
  // La persona en segundo lugar (recorre el índice entero).
  [M, 'on post_saves (user_id, post_id);', 'on post_saves (post_id, user_id);'],
  // Otro método que no es btree.
  [M, 'on search_logs (user_id, id) where user_id is not null;', 'on search_logs using gin (user_id) where user_id is not null;'],
  // Una expresión en vez de la columna.
  [M, 'on push_tokens (user_id, id);', 'on push_tokens ((user_id::text), id);'],
  // El nombre de otro índice que ya existe: «if not exists» lo salta y la tabla se queda sin el suyo.
  [M, 'create index if not exists waitlist_entries_user_id_archivo_idx on waitlist_entries', 'create index if not exists user_vehicles_user_id_archivo_idx on waitlist_entries'],
  // Una migración lo borra después.
  [M, '\ncommit;\n', '\ndrop index if exists user_blocks_user_id_archivo_idx;\ncommit;\n'],
  // Las sanciones sin su índice por (target_kind, target_id): el que queda es parcial.
  ['packages/db/migrations/0019_usuarios.sql', 'create index if not exists sanctions_target_idx on sanctions (target_kind, target_id, starts_at desc);', 'create index if not exists sanctions_target_idx on sanctions (starts_at desc);'],
  // El mapa empieza a exportar una columna que no tiene el índice (sponsorships.ended_by; 28 nov: post_votes, el caso de antes, ya tiene el suyo por la 0235).
  [MJ, '{ "col": "ended_by", "accion": "guardar", "porque": "auditoria", "fusion": "no" }] },', '{ "col": "ended_by", "accion": "guardar", "porque": "auditoria", "exporta": "patrocinios_que_terminaste", "fusion": "no" }] },'],
  // datosDeCuenta cambia el filtro o la consulta y el guardián ya no mira lo que de verdad se lee.
  [X, 'if (!f.exporta || f.rol !== "persona") continue;', 'if (!f.exporta) continue;'],
  [X, 'where ${ident(f.columna)} = $1::uuid${NO_ES_SUYA[f.tabla] ?? ""} order by', 'where ${ident(f.columna)}::text = $1${NO_ES_SUYA[f.tabla] ?? ""} order by'],
  [X, "from sanctions where target_kind = 'user' and target_id = $1::text order by", "from sanctions where target_id = $1::text and target_kind = 'user' order by"],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(G, f.split('/').pop(), r);
}
// Una migración NUEVA (que no existía) con el índice de una tabla que lo pierde: vuelve a pasar (el guardián lee todas las migraciones, no una lista).
{
  const ruta = path.join(R, M), orig = fs.readFileSync(ruta, 'utf8'), nueva = path.join(R, 'packages/db/migrations/9998_alreves_indice.sql');
  const linea = 'create index if not exists search_logs_user_id_archivo_idx on search_logs (user_id, id) where user_id is not null;\n';
  fs.writeFileSync(ruta, orig.replace(linea, ''));
  fs.writeFileSync(nueva, `begin;\n${linea.replace('search_logs_user_id_archivo_idx', 'search_logs_persona_otra_idx')}commit;\n`);
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); fs.rmSync(nueva, { force: true }); }
  total++; const ok = !r[0]; if (ok) bien++;
  console.log(`  ${ok ? '✓' : '✗'} ${G}: el índice en otra migración también cuenta${r[1] ? ' → ' + r[1].trim().slice(0, 170) : ''}`);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
