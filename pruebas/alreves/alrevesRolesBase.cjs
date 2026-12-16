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
// Seguridad · S-01 · Producción entra a la base con un rol propio por servicio, nunca como el dueño: escrito tal cual, por variable (con su valor por
// defecto o en un archivo de entorno), en un archivo de entorno, o con una variable que no se puede leer. Falla siempre (no solo con TOLATINO_FASE=9),
// y por ESO (el mensaje lo nombra).
const CA = 'infra/produccion/compose-app.yml', DP = 'infra/produccion/deploy.sh', EC = 'infra/produccion/entorno.conf', EE = 'infra/ensayo/entorno.conf',
  CB = 'infra/produccion/compose-base.yml', TS = 'infra/produccion/tolatino-sync', PQ = 'infra/comun/monitoreo/postgres-consultas.yml';
const ANA = '      DATABASE_URL_ANALISIS: postgres://tolatino_lectura:${DB_LECTURA_PASSWORD}@${REPLICA_HOST}:5432/tolatino\n';
const casosS01 = [
  [CA, 'DATABASE_URL: postgres://tolatino_app:${DB_APP_PASSWORD}@', 'DATABASE_URL: postgres://tolatino:${POSTGRES_PASSWORD}@', /entra como «tolatino»|DATABASE_URL de tolatino_app/],
  [CA, 'DATABASE_URL_ANALISIS: postgres://tolatino_lectura:${DB_LECTURA_PASSWORD}@', 'DATABASE_URL_ANALISIS: postgres://tolatino:${POSTGRES_PASSWORD}@', /entra como «tolatino»/],
  [CA, ANA, ANA + '      DATABASE_URL_RESPALDO: postgres://${DB_USUARIO:-tolatino}:${POSTGRES_PASSWORD}@${DB_HOST}:5432/tolatino\n', /DATABASE_URL_RESPALDO de producción entra como «tolatino»/],
  [CA, ANA, ANA + '      DATABASE_URL_RESPALDO: postgres://%74olatino:${POSTGRES_PASSWORD}@${DB_HOST}:5432/tolatino\n', /DATABASE_URL_RESPALDO de producción entra como «tolatino»/],
  [CA, ANA, ANA + '      DATABASE_URL_RESPALDO: ${DATABASE_URL_RESPALDO}\n', /DATABASE_URL_RESPALDO de producción viene de una variable que no se puede leer/],
  [CA, ANA, ANA + '      PGUSER: tolatino\n', /PGUSER de la app de producción/],
  [EC, 'TOLATINO_ENTORNO=produccion\n', 'TOLATINO_ENTORNO=produccion\nDATABASE_URL=postgres://tolatino:x@10.40.0.2:5432/tolatino\n', /DATABASE_URL de producción entra como «tolatino»/],
  [EE, '\n', '\nDATABASE_URL_ANALISIS=postgres://tolatino:x@10.50.0.4:5432/tolatino\n', /DATABASE_URL_ANALISIS de producción entra como «tolatino»/],
  [DP, '\nhost tolatino tolatino_app $RED_RED scram-sha-256\n', '\n', /pg_hba de producción deja entrar a tolatino_app/],
  [DP, '\\nhost tolatino tolatino_lectura %s scram-sha-256', '', /pg_hba de producción deja entrar a tolatino_app/],
  [DP, 'VAPID_PRIVADA DB_APP_PASSWORD DB_LECTURA_PASSWORD \\', 'VAPID_PRIVADA \\', /hace nacer DB_APP_PASSWORD y DB_LECTURA_PASSWORD/],
  // El usuario o las opciones por parámetros de la URL, y otras formas de nombrar la conexión (DSN, *_URL, DATA_SOURCE_NAME), también en archivos sin extensión.
  [CA, ANA, ANA + '      DATABASE_URL_RESPALDO: postgres://tolatino_app:${DB_APP_PASSWORD}@${DB_HOST}:5432/tolatino?user=tolatino\n', /user=\/options=/],
  [CA, ANA, ANA + '      DATABASE_URL_RESPALDO: postgres://tolatino_app:${DB_APP_PASSWORD}@${DB_HOST}:5432/tolatino?sslmode=disable&options=-c%20role%3Dtolatino\n', /user=\/options=/],
  [CA, ANA, ANA + '      PG_DSN: postgres://tolatino:${POSTGRES_PASSWORD}@${DB_HOST}:5432/tolatino\n', /PG_DSN de producción entra como «tolatino»/],
  [CA, ANA, ANA + '      RESPALDO_URL: postgresql://tolatino:${POSTGRES_PASSWORD}@${DB_HOST}:5432/tolatino\n', /RESPALDO_URL de producción entra como «tolatino»/],
  [CB, 'DATA_SOURCE_NAME: postgresql://tolatino_monitor:${DB_MONITOR_PASSWORD}@', 'DATA_SOURCE_NAME: postgresql://tolatino:${POSTGRES_PASSWORD}@', /DATA_SOURCE_NAME de producción entra como «tolatino»/],
  [TS, '\n', '\nDATABASE_URL=postgres://tolatino:x@10.40.0.2:5432/tolatino\n', /tolatino-sync:\d+ — DATABASE_URL de producción entra como «tolatino»/],
  // pg_hba se recarga después de escribirlo, en la base y en la réplica.
  [DP, '  psql_local -c "select pg_reload_conf()" >/dev/null || log "base: pg_hba no se recargó', '  true || log "base: pg_hba no se recargó', /paso_base: después de escribir pg_hba/],
  [DP, '"${C[@]}" exec -T db psql -U tolatino -d tolatino -qAt -c "select pg_reload_conf()"', '"${C[@]}" exec -T db psql -U tolatino -d tolatino -qAt -c "select 1"', /paso_replica: después de escribir pg_hba/],
  [DP, '  diag "base antes"\n  "${C[@]}" up -d --build --remove-orphans\n  for _ in $(seq 1 60); do psql_local -c "select 1" >/dev/null 2>&1 && break; sleep 5; done\n', '  diag "base antes"\n  for _ in $(seq 1 60); do psql_local -c "select 1" >/dev/null 2>&1 && break; sleep 5; done\n', /paso_base: después de escribir pg_hba/],
  // roles.sh: cada rol de servicio vuelve a su forma y ninguno es dueño de una tabla, antes de las claves.
  ['packages/db/roles.sh', 'alter role tolatino_app nosuperuser nobypassrls nocreaterole nocreatedb noreplication;\n', '', /roles.sh devuelve tolatino_app a su forma/],
  ['packages/db/roles.sh', 'alter role tolatino_monitor nosuperuser nobypassrls nocreaterole nocreatedb noreplication;\n', 'alter role tolatino_monitor nosuperuser;\n', /roles.sh devuelve tolatino_monitor a su forma/],
  ['packages/db/roles.sh', "  if exists (select 1 from pg_class c join pg_roles r on r.oid = c.relowner where r.rolname in ('tolatino_app', 'tolatino_lectura', 'tolatino_monitor')) then", "  if exists (select 1 from pg_class c join pg_roles r on r.oid = c.relowner where r.rolname in ('tolatino_lectura')) then", /se detiene si un rol de servicio es dueño/],
  // El exportador: con tolatino_monitor, su clave y solo monitor_cifras().
  [DP, '\nhost tolatino tolatino_monitor 172.16.0.0/12 scram-sha-256\n', '\n', /DB_MONITOR_PASSWORD nace en la base/],
  [DP, 'RESPALDO_LLAVE DB_MONITOR_PASSWORD; do secreto_nace', 'RESPALDO_LLAVE; do secreto_nace', /DB_MONITOR_PASSWORD nace en la base/],
  [PQ, '    select * from monitor_cifras()\n', '    select count(*)::float8 as push_cola from push_outbox\n', /solo lee monitor_cifras/],
];
for (const [f, a, b, esperado] of casosS01) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  const linea = r.lineas.find((l) => esperado.test(l)), ok = r.falla && !!linea;
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés S-01 (${f.split('/').pop()}: ${(b.trim() || a.trim()).slice(-70)})${ok ? ' → ' + linea.trim().slice(0, 150) : ` → no nombra ${esperado}: ${r.out.trim().slice(0, 150)}`}`); if (ok) bien++;
}
// Una unidad de systemd nueva en producción con la conexión del dueño (los .service también se miran).
{
  total++;
  const f = 'infra/produccion/zz-alreves.service', ruta = path.join(R, f);
  if (fs.existsSync(ruta)) console.log(`  ✗ ${G}: ${f} ya existe (no lo piso)`);
  else {
    fs.writeFileSync(ruta, '[Service]\nEnvironment=DATABASE_URL=postgres://tolatino:$CLAVE@10.40.0.2:5432/tolatino\n');
    let r; try { r = guardian(); } finally { fs.unlinkSync(ruta); }
    const linea = r.lineas.find((l) => l.includes(f) && /entra como «tolatino»/.test(l)), ok = r.falla && !!linea;
    console.log(`  ${ok ? '✓' : '✗'} ${G} al revés S-01 (unidad .service nueva con la conexión del dueño)${ok ? ' → ' + linea.trim().slice(0, 150) : ' → ' + r.out.trim().slice(0, 150)}`); if (ok) bien++;
  }
}
// Y sin TOLATINO_FASE: ya no es un aviso (la puerta está cerrada siempre). Producción como el dueño falla también sin la variable.
{
  total++;
  const ruta = path.join(R, CA), orig = fs.readFileSync(ruta, 'utf8');
  fs.writeFileSync(ruta, orig.replace('DATABASE_URL: postgres://tolatino_app:${DB_APP_PASSWORD}@', () => 'DATABASE_URL: postgres://tolatino:${POSTGRES_PASSWORD}@'));
  let r; const env = { ...process.env }; delete env.TOLATINO_FASE;
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe', env }); r = { falla: false, out: '' }; } catch (e) { r = { falla: true, out: String(e.stderr).split('\n').find((l) => l.includes('infra/produccion')) || '' }; } finally { fs.writeFileSync(ruta, orig); }
  const ok = r.falla && /Seguridad · S-01/.test(r.out);
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (sin TOLATINO_FASE, producción entrando como tolatino falla igual)${r.out ? ' → ' + r.out.trim().slice(0, 150) : ''}`); if (ok) bien++;
}

// (2) Contra la base: el rol de verdad no puede. Cada orden va sola (una transacción que se deshace) y se espera el error de permisos.
let base = null; try { base = ENT.DB; } catch (e) { base = null; }
if (!base) { total++; console.log(`  ✗ ${G}: sin base de la corrida (PRUEBAS_DB_CONT): la parte contra la base no corrió`); }
else {
  const como = (rol, sql) => spawnSync('docker', ['exec', '-i', base, 'psql', '-U', rol, '-d', 'tolatino', '-v', 'ON_ERROR_STOP=1', '-qAt'], { input: `begin;\n${sql}\nrollback;\n`, encoding: 'utf8' });
  const NO = /permission denied|must be owner|must be superuser|must be member|not permitted|no tiene permiso|debe ser dueño/i;
  // Seguridad · S-01 · roles.sh contra la base: con tolatino_app dueño de una tabla y con createdb, se detiene ANTES de las claves (la de la app no
  // cambia), y el rol ya volvió a su forma (sin createdb). Se deja todo como estaba (la tabla se borra; la clave nunca se tocó).
  {
    const dueno = (sql) => spawnSync('docker', ['exec', '-i', base, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-v', 'ON_ERROR_STOP=1', '-qAt'], { input: sql, encoding: 'utf8' });
    const huella = () => String(dueno("select md5(coalesce(rolpassword, '')) from pg_authid where rolname = 'tolatino_app';").stdout).trim();
    const antes = huella();
    dueno('create table if not exists zz_alreves_de_la_app (id int); alter table zz_alreves_de_la_app owner to tolatino_app; alter role tolatino_app createdb;');
    let r; try {
      r = spawnSync('bash', [path.join(R, 'packages/db/roles.sh'), path.join(R, 'pruebas/fakecompose.sh'), 'x'], { cwd: R, encoding: 'utf8', env: { ...process.env, DB_APP_PASSWORD: require('crypto').randomBytes(24).toString('hex'), DB_LECTURA_PASSWORD: '', DB_MONITOR_PASSWORD: '' } });
    } finally { dueno('drop table if exists zz_alreves_de_la_app; alter role tolatino_app nocreatedb;'); }
    const forma = String(dueno("select rolcreatedb from pg_roles where rolname = 'tolatino_app';").stdout).trim();
    const ok = r.status !== 0 && /dueño de una tabla/.test(String(r.stderr)) && huella() === antes && forma === 'f';
    total++; console.log(`  ${ok ? '✓' : '✗'} base: roles.sh se detiene si tolatino_app es dueño de una tabla, antes de las claves (la clave no cambia), y el rol vuelve a su forma (sin createdb)${ok ? '' : ` → rc ${r.status}, clave igual: ${huella() === antes}, createdb: ${forma}, ${String(r.stderr).trim().slice(0, 200)}`}`); if (ok) bien++;
  }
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
    // Seguridad · S-01 B4 · las funciones que corren como su dueño no las llama la lectura (salvo analitica_cobros, la suya).
    ['tolatino_lectura', "select acceso_exigir_pago(1, 'zz');", 'llamar una función de la app que corre como su dueño (acceso_exigir_pago)'],
    ['tolatino_lectura', "select * from negocio_cuenta_cobro('zz');", 'llamar una función de la app que corre como su dueño (negocio_cuenta_cobro)'],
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
  // Seguridad · S-01 B4 · De las funciones que corren como su dueño, la lectura ejecuta solo analitica_cobros y el monitor solo monitor_cifras; ninguna
  // la ejecuta otro rol que la app (inventario: revoke from public y grant a quien de verdad la llama).
  {
    total++;
    const q = spawnSync('docker', ['exec', '-i', base, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt'], { encoding: 'utf8', input: `
    select coalesce(string_agg(p.oid::regprocedure::text || '>' || r.rolname, ' ' order by 1), '-') from pg_proc p join pg_namespace n on n.oid = p.pronamespace, aclexplode(p.proacl) a join pg_roles r on r.oid = a.grantee
     where n.nspname = 'public' and p.prosecdef and a.privilege_type = 'EXECUTE' and r.rolname not in ('tolatino', 'tolatino_app')
       and (p.oid::regprocedure::text, r.rolname) not in (('analitica_cobros(text[],integer)', 'tolatino_lectura'), ('monitor_cifras()', 'tolatino_monitor'));` });
    const fuera = String(q.stdout).trim();
    const ok = q.status === 0 && fuera === '-';
    console.log(`  ${ok ? '✓' : '✗'} base: las funciones security definer las ejecuta solo la app (la lectura, analitica_cobros; el monitor, monitor_cifras)${ok ? '' : ' → ' + (fuera || String(q.stderr)).slice(0, 200)}`); if (ok) bien++;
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
    const conClave = () => Number(String(enPg("select count(*) from pg_stat_statements where query ilike '%password%' or query ilike '%acceso_llave%';").stdout).trim()); // Seguridad · S-03: la llave tampoco
    const correr = (guion) => sh(['bash', guion, path.join(R, 'pruebas/fakecompose.sh'), 'x'], { cwd: R, env: { ...process.env, PRUEBAS_DB_CONT: PG, DB_APP_PASSWORD: hex(), DB_ACCESO_LLAVE: crypto.randomBytes(32).toString('hex'), DB_LECTURA_PASSWORD: '', DB_MONITOR_PASSWORD: '' } });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-alreves-pgss-'));
    total += 2;
    try {
      sh(['docker', 'rm', '-f', PG]);
      const up = sh(['docker', 'run', '-d', '--name', PG, '-e', 'POSTGRES_USER=tolatino', '-e', 'POSTGRES_DB=tolatino', '-e', `POSTGRES_PASSWORD=${hex()}`, img, '-c', 'shared_preload_libraries=pg_stat_statements', '-c', 'pg_stat_statements.track=all']);
      if (up.status !== 0) throw new Error('no arrancó la base aparte: ' + String(up.stderr).slice(0, 160));
      let listo = false;
      for (let i = 0; i < 90 && !listo; i++) { listo = enPg("select 1 from pg_extension limit 1; select current_setting('shared_preload_libraries');").stdout.includes('pg_stat_statements'); if (!listo) spawnSync('sleep', ['1']); }
      if (!listo) throw new Error('la base aparte no quedó lista en 90 s');
      const prep = enPg('create extension if not exists pg_stat_statements; create role tolatino_app; create role tolatino_lectura; create role tolatino_monitor; create table acceso_llave (id smallint primary key, llave bytea not null, puesta_en timestamptz not null default now()); select pg_stat_statements_reset();');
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
