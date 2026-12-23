// Prueba al revés de E7 (10 dic): migraciones a escala y candados. Cada caso rompe a propósito una migración, migrar.sh, su prueba, la app o el plan, y
// el guardián tiene que fallar con SU mensaje (el texto de cada caso); después se restaura y los guardianes quedan limpios:
//   migracionConTransaccion · el archivo «sin transacción» de un índice concurrente con dos órdenes, sin sus topes, sin «if not exists», antes de la
//   0335; migrar.sh deja de quitar lo que queda a medias o de comprobar que el índice quedó válido; migrar.test.sh pierde sus casos.
//   migracionConTope · un archivo sin transacción sobre una tabla grande sin «set lock_timeout» / «set statement_timeout».
//   migracionGrandeSinBloqueo · dentro de una transacción, sobre una tabla grande: un índice sin concurrently, una restricción validada, una columna
//   nueva con references, un «set not null»; (C-2b) el «validate constraint» en el mismo archivo que su «add … not valid» (también dentro de do $$).
//   configFijaEnLaBase · el trigger deja pasar una clave fija, deja quitarla o volverla editable, una migración lo quita, la app escribe la marca de
//   migración, cambiarConfig deja de decirlo; (revisión) con mayúsculas, esquema o comentarios, «disable trigger», «alter/drop function», la marca en un
//   .sh o una semilla .sql.
//   candadoDeSesionCerrado · un candado de sesión nuevo (también en mayúsculas o en una función de una migración), uno más en un archivo de la lista,
//   uno sin su unlock, el plan deja de decir «modo sesión».
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const M = 'packages/db/migrar.sh', MT = 'pruebas/infra/migrar.test.sh', F9 = 'docs/diseno/plan/fase9-apertura.md';
const NUEVA = 'packages/db/migrations/0999_alreves_escala.sql', VIEJA = 'packages/db/migrations/0300_alreves_escala.sql';
const CFG = 'packages/db/migrations/0337_configuracion_fija_en_la_base.sql', CF = 'apps/web/lib/config.ts';
const ZZ = 'apps/web/lib/zz-alreves-candado.ts';
const MARCA = '-- migrar: sin transaccion, indice concurrente\n';
const TOPES = "set lock_timeout = '5s';\nset statement_timeout = '5min';\n";
const TX = (q) => `begin;\nset local lock_timeout = '5s';\nset local statement_timeout = '1min';\n${q}\ncommit;\n`;
const casos = [
  ['migracionConTransaccion', NUEVA, null, `${MARCA}${TOPES}create index concurrently if not exists alreves_i on cities (id);\nupdate cities set id = id where false;\n`, 'trae UNA sola orden'],
  ['migracionConTransaccion', NUEVA, null, `${MARCA}${TOPES}create index concurrently if not exists alreves_i on cities (id);\ncreate index concurrently if not exists alreves_j on cities (id);\n`, 'trae UNA sola orden'],
  ['migracionConTransaccion', NUEVA, null, `${MARCA}create index concurrently if not exists alreves_i on cities (id);\n`, 'empieza con «set lock_timeout = …;» y «set statement_timeout = …;»'],
  ['migracionConTransaccion', NUEVA, null, `${MARCA}${TOPES}create index concurrently alreves_i on cities (id);\n`, 'trae UNA sola orden'],
  ['migracionConTransaccion', NUEVA, null, `${MARCA}${TOPES}\\! touch /tmp/alreves\ncreate index concurrently if not exists alreves_i on cities (id);\n`, 'no lleva ningún «\\»'],
  ['migracionConTransaccion', M, "    case \"$orden\" in create\\ *) crea=1 ;; esac\n", "    grep -qi create \"$f\" && crea=1\n", 'migrar.sh aplica el archivo sin transacción'],
  ['migracionConTransaccion', M, 'if ! psql -v tl_m_nombre="$n" <<< "delete from $tabla where name = :\'tl_m_nombre\';" >/dev/null; then', 'if ! psql -v tl_m_nombre="$n" <<< "delete from $tabla where name = :\'tl_m_nombre\';" >/dev/null || true; then', 'migrar.sh aplica el archivo sin transacción'],
  ['migracionConTransaccion', VIEJA, null, `${MARCA}${TOPES}create index concurrently if not exists alreves_i on cities (id);\n`, 'solo desde la 0335'],
  ['migracionConTransaccion', M, '    if quitar_a_medias "$ix"; then echo "[migrar] $n: el índice $ix había quedado', '    if false; then echo "[migrar] $n: el índice $ix había quedado', 'migrar.sh aplica el archivo sin transacción'],
  ['migracionConTransaccion', M, '    if [ -n "$ix" ] && a_medias "$ix"; then\n      echo "ERROR:', '    if false; then\n      echo "ERROR:', 'migrar.sh aplica el archivo sin transacción'],
  ['migracionConTransaccion', M, '    if [ -n "$ix" ] && quitar_a_medias "$ix"; then echo "[migrar] $n: se quitó', '    if false; then echo "[migrar] $n: se quitó', 'migrar.sh aplica el archivo sin transacción'],
  ['migracionConTransaccion', M, 'x.indisvalid and x.indisready;")" != "$crea" ]; then', 'x.indisready;")" = "x" ]; then', 'migrar.sh aplica el archivo sin transacción'],
  ['migracionConTransaccion', M, '&& { en_transaccion "$f" || [ -n "$ix" ]; } && [ "$intento"', '&& en_transaccion "$f" && [ "$intento"', 'migrar.sh aplica el archivo sin transacción'],
  ['migracionConTransaccion', MT, 'ok "falla (un unique con repetidos)', 'echo "falla (un unique con repetidos)', 'migrar.test.sh prueba contra Postgres 16 el índice concurrente'],
  ['migracionConTransaccion', MT, 'ok "la app escribe en la tabla (30 s)', 'echo "la app escribe en la tabla (30 s)', 'migrar.test.sh prueba contra Postgres 16 el índice concurrente'],
  ['migracionConTope', NUEVA, null, `${MARCA}create index concurrently if not exists alreves_i on media (id);\n`, 'toca la tabla grande «media»'],
  ['migracionConTope', NUEVA, null, `${MARCA}set local lock_timeout = '5s';\nset local statement_timeout = '5min';\ncreate index concurrently if not exists alreves_i on media (id);\n`, 'toca la tabla grande «media»'],
  ['migracionGrandeSinBloqueo', NUEVA, null, TX('create index if not exists alreves_i on ticket_scans (id);'), 'un índice sobre la tabla grande «ticket_scans»'],
  ['migracionGrandeSinBloqueo', NUEVA, null, TX('create unique index alreves_i on notifications (id);'), 'un índice sobre la tabla grande «notifications»'],
  ['migracionGrandeSinBloqueo', NUEVA, null, TX("alter table media add constraint alreves_c check (id is not null);"), 'una restricción validada recorre la tabla grande'],
  ['migracionGrandeSinBloqueo', NUEVA, null, TX("alter table payments add column alreves_x int, add constraint alreves_f foreign key (alreves_x) references cities (id);"), 'una restricción validada recorre la tabla grande'],
  ['migracionGrandeSinBloqueo', NUEVA, null, TX('alter table shipments add column if not exists alreves_x bigint references users (id);'), 'una columna nueva con references'],
  ['migracionGrandeSinBloqueo', NUEVA, null, TX('alter table users alter column alreves_x set not null;'), '«set not null» o cambiar el tipo'],
  ['migracionGrandeSinBloqueo', NUEVA, null, TX("alter table operations add constraint alreves_c check (id is not null) not valid;\nalter table operations validate constraint alreves_c;"), 'en el mismo archivo (la misma transacción) que su «add … not valid»'],
  ['migracionGrandeSinBloqueo', NUEVA, null, TX("do $$\nbegin\n  if not exists (select 1 from pg_constraint where conname = 'alreves_c') then\n    alter table operations add constraint alreves_c check (id is not null) not valid;\n  end if;\nend $$;\nalter table operations validate constraint alreves_c;"), 'en el mismo archivo (la misma transacción) que su «add … not valid»'],
  ['configFijaEnLaBase', CFG, 'if not found or c.editable or config_fija_por_migracion() then return new; end if;', 'if true then return new; end if;', 'platform_config_fija: una clave con editable = false'],
  ['configFijaEnLaBase', CFG, "  if tg_op = 'DELETE' or new.editable", '  if new.editable', 'config_keys_fija: una clave fija no se vuelve editable'],
  ['configFijaEnLaBase', CFG, 'create trigger config_keys_fija before update or delete on', 'create trigger config_keys_fija before update on', 'los triggers platform_config_fija'],
  ['configFijaEnLaBase', CFG, "select coalesce(current_setting('tolatino.config_fija', true), '') = 'migracion'", "select true", 'la salida es solo la marca'],
  ['configFijaEnLaBase', NUEVA, null, TX('drop trigger if exists platform_config_fija on platform_config;'), 'quita el trigger platform_config_fija sin volver a ponerlo'],
  ['configFijaEnLaBase', CF, '/* La única escritura de un valor del catálogo.', "/* set_config('tolatino.config_fija', 'migracion', true): la única escritura de un valor del catálogo.", 'escribe la marca de migración de las claves fijas'],
  ['configFijaEnLaBase', CF, '    if (!x.editable) return { ok: false, msg: `Todavía', '    if (x.editable === null) return { ok: false, msg: `Todavía', 'cambiarConfig sigue diciendo'],
  // Revisión de E7: mayúsculas, esquema, comentarios y las otras formas de apagarlo no lo esconden; la marca fuera de la app también cuenta.
  ['configFijaEnLaBase', NUEVA, null, TX('DROP TRIGGER IF EXISTS Platform_Config_Fija ON public.platform_config;'), 'quita el trigger platform_config_fija sin volver a ponerlo'],
  ['configFijaEnLaBase', NUEVA, null, TX('alter table public.platform_config\n  disable trigger platform_config_fija;'), 'apaga un trigger de platform_config'],
  ['configFijaEnLaBase', NUEVA, null, TX('alter table config_keys disable trigger all;'), 'apaga un trigger de platform_config'],
  ['configFijaEnLaBase', NUEVA, null, TX('ALTER FUNCTION public.config_fija_por_migracion() OWNER TO tolatino;'), 'cambia o quita (alter / drop function)'],
  ['configFijaEnLaBase', NUEVA, null, TX('drop function if exists config_keys_fija() cascade;'), 'cambia o quita (alter / drop function)'],
  ['configFijaEnLaBase', CFG, 'if not found or c.editable or config_fija_por_migracion() then return new; end if;', 'if true then return new; end if;\n  -- if not found or c.editable or config_fija_por_migracion() then return new; end if;', 'platform_config_fija: una clave con editable = false'],
  ['configFijaEnLaBase', 'scripts/zz-alreves-marca.sh', null, "#!/bin/bash\npsql -c \"set tolatino.config_fija = 'migracion'\" -c \"update platform_config set value = '1'\"\n", 'escribe la marca de migración'],
  ['configFijaEnLaBase', 'packages/db/seeds/zz_alreves_marca.sql', null, "SET LOCAL TOLATINO.CONFIG_FIJA = 'migracion';\n", 'escribe la marca de migración'],
  ['candadoDeSesionCerrado', ZZ, null, "export const tomar = (c: { query: (q: string) => unknown }) => c.query(`SELECT PG_TRY_ADVISORY_LOCK(42)`);\n", 'usa un candado de sesión'],
  ['candadoDeSesionCerrado', NUEVA, null, TX("create or replace function alreves_candado() returns void language plpgsql as $$ begin perform Pg_Advisory_Lock(hashtext('x')); end $$;"), 'usa un candado de sesión'],
  ['candadoDeSesionCerrado', ZZ, null, "export const tomar = (c: { query: (q: string) => unknown }) => c.query(`select pg_try_advisory_lock(42)`);\n", 'usa un candado de sesión'],
  ['candadoDeSesionCerrado', 'apps/web/lib/suscripcion.ts', "pg_advisory_unlock(hashtext('sub:'", "pg_advisory_lock(hashtext('sub:'", 'cambió el número de candados de sesión (1 → 2)'],
  ['candadoDeSesionCerrado', 'apps/web/lib/barrido.ts', 'select pg_advisory_unlock($1)', 'select 1', 'un candado de sesión sin su pg_advisory_unlock'],
  ['candadoDeSesionCerrado', F9, 'o con el pooler en modo sesión**', 'o con un pooler**', '§3.5 dice que la app va a Postgres directo o con el pooler en modo sesión'],
];
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); }
};
const informe = (g, que, msg, lineas) => {
  total++;
  const l = soloTextos ? lineas[0] : lineas.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${g} al revés (${que}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 200) : lineas.length ? ' → otro mensaje: ' + lineas[0].trim().slice(0, 160) : ' → el guardián NO falló'}`);
  if (l) bien++;
};
for (const [g, f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: ${f} ya existe (el caso lo crea)`); continue; }
    fs.writeFileSync(ruta, b);
    try { informe(g, path.basename(f), msg, correr(g)); } finally { fs.rmSync(ruta, { force: true }); }
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { informe(g, path.basename(f), msg, correr(g)); } finally { fs.writeFileSync(ruta, orig); }
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R)) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
