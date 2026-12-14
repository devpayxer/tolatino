// E5 (BM) · Prueba al revés de rolesMinimoPrivilegio: (1) se siembra cada defecto (un poder de dueño de vuelta al rol de la app, el sandbox o el servidor
// de las pruebas entrando como dueño, la clave a la vista…) y el guardián tiene que fallar; se restaura. (2) Contra la base de la corrida, el rol de la
// app y el de lectura de verdad NO pueden lo que no les toca (DDL, truncate, borrar la auditoría, apagar disparadores, hacerse dueño) y sí lo suyo.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
const R = ENT.RAIZ;
const M0 = 'packages/db/migrations/0390_roles_minimo_privilegio.sql', MI = 'packages/db/migrar.sh', RO = 'packages/db/roles.sh', Y = 'infra/pruebas/docker-compose.yml',
  D = 'infra/pruebas/deploy.sh', B = 'pruebas/servir/base.sh', S = 'pruebas/servir/servir.sh', NUEVA = 'packages/db/migrations/0399_zz_alreves_roles.sql';
const G = 'rolesMinimoPrivilegio';
const casos = [
  [M0, 'nocreaterole noreplication nobypassrls noinherit;', 'nocreaterole noreplication noinherit;'],
  [M0, 'alter function app_events_al_dia() security definer set search_path = public, pg_temp;', 'alter function app_events_al_dia() set search_path = public, pg_temp;'],
  [M0, 'revoke create on schema public from public;', ''],
  [M0, '\nselect tolatino_privilegios();', '\n'],
  [M0, "    execute format('revoke delete on %s from tolatino_app', r.t);", "    execute format('revoke update on %s from tolatino_app', r.t);"],
  [MI, " if exists (select 1 from pg_proc where proname = 'tolatino_privilegios') then perform tolatino_privilegios(); end if;", ''],
  [RO, 'set log_statement = none;\\n', ''],
  [Y, 'DATABASE_URL: postgres://tolatino_app:${DB_APP_PASSWORD}@db:5432/tolatino', 'DATABASE_URL: postgres://tolatino:${POSTGRES_PASSWORD}@db:5432/tolatino'],
  [D, '\n  bash "$REPO/packages/db/roles.sh" "${COMPOSE[@]}"', '\n  true'],
  [B, '( set -a; . "$SEC"; set +a; bash "$RAIZ/packages/db/roles.sh" "$RAIZ/pruebas/fakecompose.sh" x )', 'true'],
  [S, 'VARS=(PORT=$PUERTO DATABASE_URL="$APP_URL" ', 'VARS=(PORT=$PUERTO '],
  [S, 'tiene DATABASE_URL_APP || {', 'tiene DATABASE_URL_APP || true || {'],
  [M0, "c.relname in ('schema_migrations', 'schema_seeds', 'spatial_ref_sys')", "c.relname in ('schema_migrations')"],
  [M0, "    execute format('revoke update on %s from tolatino_app', r.t);", "    null;"],
  [M0, "and c.relname <> all (array['delivery_rates', 'event_changes', 'money_alerts',", "and c.relname <> all (array['delivery_rates', 'event_changes',"],
  [M0, "    execute format('revoke execute on function %s from public', r.f);", "    null;"],
  [M0, "    raise exception 'app_events_mes: % fuera de hoy ± 3 meses', p using errcode = '22008';", "    null;"],
  [M0, 'revoke execute on function app_events_mes(date) from tolatino_app;\n', ''],
  [RO, 'set log_min_error_statement = panic;\\n', ''],
  [RO, "set pg_stat_statements.track = '\"'\"'none'\"'\"';\\n", ''],
  [RO, "set pg_stat_statements.track = '\"'\"'none'\"'\"';\\n%s\\n' \"$sql\" | psql", "%s\\nset pg_stat_statements.track = '\"'\"'none'\"'\"';\\n' \"$sql\" | psql"],
];
// Migraciones nuevas que le devuelven un poder de dueño a un rol de servicio (se crean y se borran).
// Cada una con lo que el guardián tiene que nombrar (no basta con que falle: tiene que fallar por ESO).
const nuevas = [
  ['grant truncate on audit_entries to tolatino_app;', /truncate, references/],
  ['alter role tolatino_app bypassrls;', /bypassrls/],
  ['grant create on schema public to tolatino_app;', /create \(o all\) en el esquema/],
  ['grant tolatino to tolatino_app;', /miembro del dueño/],
  ['alter table users owner to tolatino_app;', /propiedad de un objeto/],
  ['grant insert on users to tolatino_lectura;', /escritura a la lectura/],
  ['create or replace function zz_alreves_definer() returns int language sql security definer set search_path = public, pg_temp as $$ select 1 $$;', /PUBLIC la puede ejecutar/],
  ['create table zz_alreves_sin_permisos (id bigint primary key);', /no termina con «select tolatino_privilegios\(\);»/],
  ['create or replace trigger zz_alreves_t before insert on users for each row execute function hoy_en_ciudad();', /no termina con «select tolatino_privilegios\(\);»/],
  ['create unlogged table zz_alreves_sin_permisos (id bigint primary key);', /no termina con «select tolatino_privilegios\(\);»/],
  ["create table zz_alreves_sin_permisos (id bigint primary key);\ncreate or replace function zz_alreves_cierre() returns void language plpgsql as $$ begin perform 1; end $$;\ndo $$ begin raise notice '%', 'select tolatino_privilegios();'; end $$;", /no termina con «select tolatino_privilegios\(\);»/],
  ["create or replace function zz_alreves_inmutable() returns trigger language plpgsql as $$ begin raise exception 'solo inserción'; end $$;", /no termina con «select tolatino_privilegios\(\);»/],
  ['create or replace function zz_alreves_bloquea() returns void language sql as $$ select 1 from public.audit_entries where false for update $$;', /lista de excepciones de tolatino_privilegios/],
  ["create table zz_alreves_sin_permisos (id bigint primary key);\nselect 'select tolatino_privilegios();';", /no termina con «select tolatino_privilegios\(\);»/],
  ["create table zz_alreves_sin_permisos (id bigint primary key);\n/* fin:\nselect tolatino_privilegios(); */", /no termina con «select tolatino_privilegios\(\);»/],
];
// Archivos nuevos (fuera de las migraciones) que bloquean una tabla de solo inserción que no está en la lista: el guardián mira packages/** y .js/.cjs/.mjs.
const archivosNuevos = [
  ['packages/db/zz-alreves-bloquea.mjs', 'export const q = `select id from audit_entries where false for update`;\n'],
  ['apps/web/lib/zz-alreves-bloquea.cjs', 'module.exports = "insert into public.audit_entries (action) values ($1) on conflict (id) do update set action = excluded.action";\n'],
];
let bien = 0, total = 0;
const guardian = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return { falla: false, out: '', lineas: [] }; } catch (e) { const ls = String(e.stderr).split('\n'); return { falla: true, out: ls.find((l) => l.includes(`[${G}]`) && !l.startsWith('⚠')) || ls.find((l) => l.includes('[')) || '', lineas: ls.filter((l) => l.includes(`[${G}]`) && !l.startsWith('⚠')) }; } };
for (const [f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r.falla ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 60)})${r.out ? ' → ' + r.out.trim().slice(0, 150) : ''}`); if (r.falla) bien++;
}
for (const [sql, esperado] of nuevas) {
  total++;
  const ruta = path.join(R, NUEVA);
  if (fs.existsSync(ruta)) { console.log(`  ✗ ${G}: ${NUEVA} ya existe (no la piso)`); continue; }
  fs.writeFileSync(ruta, `begin;\n${sql}\ncommit;\n`);
  let r; try { r = guardian(); } finally { fs.unlinkSync(ruta); }
  const linea = r.lineas.find((l) => esperado.test(l)), ok = r.falla && !!linea;
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (migración nueva: ${sql})${ok ? ' → ' + linea.trim().slice(0, 150) : ` → no nombra ${esperado}: ${r.out.trim().slice(0, 150)}`}`); if (ok) bien++;
}
for (const [f, txt] of archivosNuevos) {
  total++;
  const ruta = path.join(R, f);
  if (fs.existsSync(ruta)) { console.log(`  ✗ ${G}: ${f} ya existe (no lo piso)`); continue; }
  fs.writeFileSync(ruta, txt);
  let r; try { r = guardian(); } finally { fs.unlinkSync(ruta); }
  const ok = r.falla && r.out.includes(f);
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (archivo nuevo ${f} que bloquea una tabla de solo inserción)${r.out ? ' → ' + r.out.trim().slice(0, 150) : ''}`); if (ok) bien++;
}
// Puerta de apertura: con TOLATINO_FASE=9, una DATABASE_URL de infra/produccion que entra como el dueño (hoy compose-app; lo cambia E6) hace fallar.
{
  total++;
  let r; try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe', env: { ...process.env, TOLATINO_FASE: '9' } }); r = { falla: false, out: '' }; } catch (e) { r = { falla: true, out: String(e.stderr).split('\n').find((l) => l.includes('infra/produccion')) || '' }; }
  const ok = r.falla && /entra como el dueño de la base/.test(r.out);
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (TOLATINO_FASE=9 con producción entrando como tolatino)${r.out ? ' → ' + r.out.trim().slice(0, 150) : ''}`); if (ok) bien++;
}

// (2) Contra la base: el rol de verdad no puede. Cada orden va sola (una transacción que se deshace) y se espera el error de permisos.
let base = null; try { base = ENT.DB; } catch (e) { base = null; }
if (!base) { total++; console.log(`  ✗ ${G}: sin base de la corrida (PRUEBAS_DB_CONT): la parte contra la base no corrió`); }
else {
  const como = (rol, sql) => spawnSync('docker', ['exec', '-i', base, 'psql', '-U', rol, '-d', 'tolatino', '-v', 'ON_ERROR_STOP=1', '-qAt'], { input: `begin;\n${sql}\nrollback;\n`, encoding: 'utf8' });
  const NO = /permission denied|must be owner|must be superuser|must be member|not permitted|no tiene permiso|debe ser dueño/i;
  const negado = [
    ['tolatino_app', 'create table zz_alreves_roles (a int);', 'crear una tabla (DDL)'],
    ['tolatino_app', 'create temp table zz_alreves_roles (a int);', 'crear una tabla temporal'],
    ['tolatino_app', 'truncate audit_entries;', 'vaciar la auditoría (truncate)'],
    ['tolatino_app', 'delete from audit_entries where false;', 'borrar de la auditoría (solo inserción)'],
    ['tolatino_app', 'update audit_entries set reason = reason where false;', 'cambiar la auditoría (solo inserción, ni siquiera sin filas)'],
    ['tolatino_app', "insert into schema_migrations select * from schema_migrations where false;", 'escribir en schema_migrations'],
    ['tolatino_app', 'delete from schema_seeds where false;', 'borrar de schema_seeds'],
    ['tolatino_app', 'update spatial_ref_sys set srid = srid where false;', 'cambiar spatial_ref_sys'],
    ['tolatino_app', 'select app_events_mes(current_date);', 'llamar app_events_mes directo (crea tablas como el dueño)'],
    ['tolatino_app', 'alter table audit_entries disable trigger user;', 'apagar los disparadores de la auditoría'],
    ['tolatino_app', 'alter table users add column zz_alreves int;', 'cambiar una tabla'],
    ['tolatino_app', 'drop table if exists help_chunks;', 'soltar una tabla'],
    ['tolatino_app', 'set role tolatino;', 'hacerse el dueño (set role)'],
    ['tolatino_app', 'alter role tolatino_app bypassrls;', 'darse bypassrls'],
    ['tolatino_app', 'select tolatino_privilegios();', 'tocar sus propios permisos'],
    ['tolatino_app', 'create function zz_alreves_roles() returns int language sql as $$ select 1 $$;', 'crear una función'],
    ['tolatino_lectura', 'update users set id = id where false;', 'escribir (lectura)'],
    ['tolatino_lectura', 'insert into audit_entries default values;', 'insertar (lectura)'],
    ['tolatino_lectura', 'select app_events_al_dia();', 'crear particiones (lectura)'],
  ];
  for (const [rol, sql, que] of negado) {
    total++;
    const r = como(rol, sql), err = `${r.stderr || ''}`;
    const ok = r.status !== 0 && NO.test(err);
    console.log(`  ${ok ? '✓' : '✗'} base: ${rol} no puede ${que}${ok ? '' : r.status === 0 ? ' → ¡PUDO!' : ' → falló con otra cosa: ' + err.trim().slice(0, 160)}`); if (ok) bien++;
  }
  const puede = [
    ['tolatino_app', 'select count(*) >= 0 from users;', 'leer filas'],
    ['tolatino_app', 'update users set id = id where false;', 'escribir filas'],
    ['tolatino_app', 'select app_events_al_dia() >= 0;', 'crear las particiones de app_events (security definer)'],
    ['tolatino_app', 'select pg_advisory_xact_lock(4242);', 'tomar un candado de transacción'],
    ['tolatino_lectura', 'select count(*) >= 0 from audit_entries;', 'leer'],
  ];
  for (const [rol, sql, que] of puede) {
    total++;
    const r = como(rol, sql);
    console.log(`  ${r.status === 0 ? '✓' : '✗'} base: ${rol} sí puede ${que}${r.status === 0 ? '' : ' → ' + String(r.stderr).trim().slice(0, 160)}`); if (r.status === 0) bien++;
  }
  // app_events_mes acotada: con execute y sin ser superusuario (session authorization), un mes lejano se rechaza y el de hoy no.
  {
    total++;
    const r = spawnSync('docker', ['exec', '-i', base, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt'], { encoding: 'utf8', input: `begin;
grant execute on function app_events_mes(date) to tolatino_app;
set local session authorization tolatino_app;
select 'hoy:' || (app_events_mes(current_date) is not null);
savepoint s;
select app_events_mes(date '2000-01-01');
rollback to savepoint s;
select app_events_mes(current_date + 200);
rollback;
` });
    const out = `${r.stdout}\n${r.stderr}`;
    const lejos = (out.match(/fuera de hoy ± 3 meses/g) ?? []).length;
    const ok = /hoy:true/.test(out) && lejos === 2;
    console.log(`  ${ok ? '✓' : '✗'} base: app_events_mes rechaza un mes fuera de hoy ± 3 (2000-01 y +200 días) y acepta el de hoy (sin ser superusuario)${ok ? '' : ' → ' + out.trim().slice(0, 200)}`); if (ok) bien++;
  }
  // Ninguna función security definer la ejecuta PUBLIC; ninguna tabla de solo inserción con disparador de update le da update a la app (salvo la lista).
  {
    total++;
    const q = spawnSync('docker', ['exec', '-i', base, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt'], { encoding: 'utf8', input: `
    select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef and has_function_privilege('public', p.oid, 'EXECUTE')) || ' ' ||
           (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef) || ' ' ||
           (select count(distinct c.oid) from pg_trigger tg join pg_class c on c.oid = tg.tgrelid join pg_namespace n on n.oid = c.relnamespace join pg_proc p on p.oid = tg.tgfoid
             where n.nspname = 'public' and not tg.tgisinternal and tg.tgenabled <> 'D' and (tg.tgtype & 27) = 27
               and p.prosrc ~* '^\\s*begin\\s+raise\\s+exception[^;]*;\\s*end;?\\s*$'
               and c.relname <> all (array['delivery_rates', 'event_changes', 'money_alerts', 'operation_trip_splits', 'purge_runs', 'subscription_events', 'tax_rules'])
               and has_table_privilege('tolatino_app', c.oid, 'UPDATE')) || ' ' ||
           (select count(*) from pg_class c where c.relname in ('schema_migrations', 'schema_seeds', 'spatial_ref_sys') and (has_table_privilege('tolatino_app', c.oid, 'INSERT') or has_table_privilege('tolatino_app', c.oid, 'UPDATE') or has_table_privilege('tolatino_app', c.oid, 'DELETE')));` });
    const [pub, defs, upd, esq] = String(q.stdout).trim().split(' ').map(Number);
    const ok = q.status === 0 && pub === 0 && defs >= 3 && upd === 0 && esq === 0;
    console.log(`  ${ok ? '✓' : '✗'} base: ${defs} funciones security definer, ${pub} con execute de PUBLIC; ${upd} tablas de solo inserción con update para la app; ${esq} tablas del esquema escribibles${q.status === 0 ? '' : ' → ' + String(q.stderr).slice(0, 160)}`); if (ok) bien++;
  }
  // Ninguna tabla de solo inserción (disparador BEFORE DELETE que solo lanza) queda borrable por la app, y ninguna tabla le da truncate.
  total++;
  const q = spawnSync('docker', ['exec', '-i', base, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt'], { encoding: 'utf8', input: `
    select count(*) filter (where has_table_privilege('tolatino_app', c.oid, 'TRUNCATE')) || ' ' ||
           count(*) filter (where has_table_privilege('tolatino_app', c.oid, 'DELETE') and exists (
             select 1 from pg_trigger tg join pg_proc p on p.oid = tg.tgfoid where tg.tgrelid = c.oid and not tg.tgisinternal and tg.tgenabled <> 'D'
               and (tg.tgtype & 1) = 1 and (tg.tgtype & 2) = 2 and (tg.tgtype & 8) = 8
               and p.prosrc ~* '^\\s*begin\\s+raise\\s+exception[^;]*;\\s*end;?\\s*$')) || ' ' ||
           count(*) filter (where not has_table_privilege('tolatino_app', c.oid, 'DELETE'))
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p');` });
  const [trunc, borrables, sinBorrar] = String(q.stdout).trim().split(' ').map(Number);
  const ok = q.status === 0 && trunc === 0 && borrables === 0 && sinBorrar >= 50;
  console.log(`  ${ok ? '✓' : '✗'} base: ninguna tabla con truncate para la app (${trunc}), ninguna de solo inserción borrable (${borrables}); ${sinBorrar} tablas sin delete${q.status === 0 ? '' : ' → ' + String(q.stderr).slice(0, 160)}`); if (ok) bien++;

  // roles.sh y pg_stat_statements: la base de las pruebas no carga el módulo (shared_preload_libraries), así que se levanta una base aparte, SOLO para
  // esto, con el módulo cargado y la misma imagen; ahí corre roles.sh (con su fakecompose) y luego se busca la clave en pg_stat_statements. Al revés:
  // la misma orden SIN el set (una copia de roles.sh sin esa línea, fuera del repo) sí la deja ahí, así se sabe que la prueba ve lo que mira.
  {
    const PG = `${base}-pgss`, img = String(spawnSync('docker', ['inspect', base, '--format', '{{.Config.Image}}'], { encoding: 'utf8' }).stdout).trim();
    const crypto = require('crypto'), os = require('os');
    const hex = () => crypto.randomBytes(24).toString('hex');
    const sh = (args, opt = {}) => spawnSync(args[0], args.slice(1), { encoding: 'utf8', ...opt });
    const enPg = (sql) => sh(['docker', 'exec', '-i', PG, 'psql', '-h', '127.0.0.1', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: sql });
    const conClave = () => Number(String(enPg("select count(*) from pg_stat_statements where query ilike '%password%';").stdout).trim());
    const correr = (guion) => sh(['bash', guion, path.join(R, 'pruebas/fakecompose.sh'), 'x'], { cwd: R, env: { ...process.env, PRUEBAS_DB_CONT: PG, DB_APP_PASSWORD: hex(), DB_LECTURA_PASSWORD: '', DB_MONITOR_PASSWORD: '' } });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-alreves-pgss-'));
    total += 2;
    try {
      sh(['docker', 'rm', '-f', PG]);
      const up = sh(['docker', 'run', '-d', '--name', PG, '-e', 'POSTGRES_USER=tolatino', '-e', 'POSTGRES_DB=tolatino', '-e', `POSTGRES_PASSWORD=${hex()}`, img, '-c', 'shared_preload_libraries=pg_stat_statements', '-c', 'pg_stat_statements.track=all']);
      if (up.status !== 0) throw new Error('no arrancó la base aparte: ' + String(up.stderr).slice(0, 160));
      let listo = false;
      for (let i = 0; i < 90 && !listo; i++) { listo = enPg("select 1 from pg_extension limit 1; select current_setting('shared_preload_libraries');").stdout.includes('pg_stat_statements'); if (!listo) spawnSync('sleep', ['1']); }
      if (!listo) throw new Error('la base aparte no quedó lista en 90 s');
      const prep = enPg('create extension if not exists pg_stat_statements; create role tolatino_app; create role tolatino_lectura; create role tolatino_monitor; select pg_stat_statements_reset();');
      if (prep.status !== 0) throw new Error('preparar: ' + String(prep.stderr).slice(0, 160));
      const r1 = correr(path.join(R, RO));
      const n1 = conClave();
      const ok1 = r1.status === 0 && n1 === 0;
      console.log(`  ${ok1 ? '✓' : '✗'} base aparte con pg_stat_statements: tras roles.sh, ${n1} filas con «password»${r1.status === 0 ? '' : ' → roles.sh: ' + String(r1.stderr).slice(0, 160)}`); if (ok1) bien++;
      const copia = path.join(dir, 'roles-sin-set.sh');
      fs.writeFileSync(copia, fs.readFileSync(path.join(R, RO), 'utf8').replace("set pg_stat_statements.track = '\"'\"'none'\"'\"';\\n", ''));
      const r2 = correr(copia);
      const n2 = conClave();
      const ok2 = r2.status === 0 && n2 > 0;
      console.log(`  ${ok2 ? '✓' : '✗'} al revés: la misma orden sin el set deja ${n2} fila(s) con «password» en pg_stat_statements (la prueba de arriba ve lo que mira)`); if (ok2) bien++;
    } catch (e) { console.log(`  ✗ base aparte con pg_stat_statements: ${String(e.message).slice(0, 200)}`); }
    finally { sh(['docker', 'rm', '-f', PG]); fs.rmSync(dir, { recursive: true, force: true }); }
  }
}
console.log(`\n${bien}/${total} al revés`);
require('../lib/alreves-fin.cjs')(R, { heredar: true });
if (bien !== total) process.exit(1);
