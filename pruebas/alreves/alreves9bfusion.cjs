// Prueba al revés de los guardianes fusionMueveLoQueDice y purgaConMarca (28 nov, LAUNCH 9b «La fusión de cuentas falla entera si la cuenta comentó
// en la Comunidad» y «El barrido de la purga lee cada minuto TODAS las cuentas borradas de la historia»; 0237, 0238). La fusión mueve lo que el mapa
// dice que mueve: ningún disparador de una tabla «mover» rechaza el cambio de su columna sin fusion_en_curso(old, new), que nunca es nula, y solo
// lib/datos/fusionar.ts pone tl.fusion (local, con el par, antes de mover; vacía después). La purga completa deja users.purged_at (solo si no quedó
// nada, en su transacción), el barrido lee solo las vencidas sin marca por su índice parcial y cada vuelta marca una tanda de las purgadas sin marca.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([nombre]); se restaura. «crear»: se crea el archivo, se corre y se borra.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const M7 = 'packages/db/migrations/0237_fusion_mueve_comentarios_y_acceso.sql', M8 = 'packages/db/migrations/0238_purga_marca_completa.sql',
  F = 'apps/web/lib/datos/fusionar.ts', P = 'apps/web/lib/datos/purgar.ts', E2E = 'pruebas/e2e/datos9d.cjs';
const FM = 'fusionMueveLoQueDice', PM = 'purgaConMarca';
const casos = [
  // fusionMueveLoQueDice: un disparador que vuelve a rechazar el cambio de autor (o de la persona de la lista) sin la excepción de la fusión
  [FM, M7, ' and not fusion_en_curso(old.author_user_id, new.author_user_id) then', ' then'],
  [FM, M7, '(new.user_id <> old.user_id and not fusion_en_curso(old.user_id, new.user_id)) or new.created_at', 'new.user_id <> old.user_id or new.created_at'],
  // la excepción con OTRO par (de la que queda a la fusionada): deja mover lo que no es
  [FM, M7, 'not fusion_en_curso(old.author_user_id, new.author_user_id)', 'not fusion_en_curso(new.author_user_id, old.author_user_id)'],
  // fusion_en_curso que puede ser nula (un «and not null» no rechaza nada); un disparador que lee tl.fusion por su cuenta
  [FM, M7, "select coalesce(coalesce(current_setting('tl.fusion', true), '') = de::text || '>' || a::text, false)", "select current_setting('tl.fusion', true) = de::text || '>' || a::text"],
  [FM, M7, 'and not fusion_en_curso(old.author_user_id, new.author_user_id)', "and coalesce(current_setting('tl.fusion', true), '') = '' and not fusion_en_curso(old.author_user_id, new.author_user_id)"],
  // fusionar: tl.fusion de sesión (queda encendida para quien use la conexión después), sin apagarla al terminar, o desde otro archivo
  [FM, F, "select set_config('tl.fusion', $1::text, true)", "select set_config('tl.fusion', $1::text, false)"],
  [FM, F, "  await c.query(`select set_config('tl.fusion', '', true)`);\n", ''],
  [FM, F, "[`${o.desde}>${o.hacia}`]", "[`${o.hacia}>${o.desde}`]"],
  // la prueba de punta a punta sin la cuenta que comentó o sin el al revés en la base
  [FM, E2E, "'la fusión movió su comentario de la Comunidad a la otra cuenta", "'la fusión movió lo suyo a la otra cuenta"],
  [FM, E2E, '`sin la fusión (o con la de otro par) la base no deja cambiar el autor de un comentario ni la persona de la lista;', '`la fusión;'],
  // purgaConMarca: el barrido otra vez sobre todas las borradas, sin la tanda que marca, la marca de una purga incompleta, la tanda sin su corrida completa
  [PM, P, "u.delete_at is not null and u.delete_at <= now() and u.purged_at is null and u.status <> 'merged'", "u.delete_at is not null and u.delete_at <= now() and u.status <> 'merged'"],
  [PM, P, '  await B.uno("marca", () => marcarPurgadas());\n', ''],
  [PM, P, 'if (pendientes === 0) await c.query(`update users set purged_at = now()', 'await c.query(`update users set purged_at = now()'],
  [PM, P, '\n                and exists (select 1 from purge_runs p where p.user_id = v.id and p.ok)', ''],
  // el índice parcial sin la marca (vuelve a tener todas las purgadas) o solo por la fecha
  [PM, M8, "where delete_at is not null and purged_at is null and status <> 'merged';", "where delete_at is not null and status <> 'merged';"],
  [PM, M8, 'on users (delete_at, id) where', 'on users (delete_at) where'],
  // la prueba de punta a punta sin la marca
  [PM, E2E, "'users.purged_at: la purga completa deja su marca", "'la purga completa"],
];
const crear = [
  // fusionMueveLoQueDice: una migración nueva vuelve a la versión de la 0098 (sin la excepción); otra pone un disparador que no deja actualizar una
  // tabla «mover»; otro archivo de la app enciende tl.fusion
  [FM, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ncreate or replace function com_comments_forma() returns trigger language plpgsql as $$\nbegin\n  if tg_op = 'UPDATE' then\n    if (new.post_id, new.parent_id, new.reply_to_id, new.author_user_id) is distinct from (old.post_id, old.parent_id, old.reply_to_id, old.author_user_id) then\n      raise exception 'un comentario no cambia de publicación, de hilo ni de autor';\n    end if;\n    return new;\n  end if;\n  return new;\nend $$;\ncommit;\n"],
  [FM, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ncreate or replace function zz_favoritos() returns trigger language plpgsql as $$\nbegin\n  raise exception 'un guardado no cambia';\nend $$;\ncreate trigger zz_favoritos before update on favorites for each row execute function zz_favoritos();\ncommit;\n"],
  [FM, 'apps/web/lib/zzfusion.ts', "import \"server-only\";\nimport type { PoolClient } from \"pg\";\nexport const abrir = (c: PoolClient) => c.query(\"select set_config('tl.fusion', 'x', true)\");\n"],
  // purgaConMarca: otro archivo pone la marca
  [PM, 'apps/web/lib/zzpurga.ts', "import \"server-only\";\nimport type { PoolClient } from \"pg\";\nexport const marcar = (c: PoolClient, id: string) => c.query(\"update users set purged_at = now() where id = $1\", [id]);\n"],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, f.split('/').pop(), r);
}
for (const [g, f, c] of crear) {
  const ruta = path.join(R, f), dir = path.dirname(ruta), nuevo = !fs.existsSync(dir);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(ruta, c);
  let r; try { r = correr(g); } finally { fs.unlinkSync(ruta); if (nuevo) try { fs.rmdirSync(dir); } catch { /* no vacía */ } }
  informe(g, `crear ${f.split('/').pop()}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
