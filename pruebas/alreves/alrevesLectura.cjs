// Seguridad · S-01 · Prueba al revés de lecturaSoloAnalitica: (1) se siembra cada defecto (una consulta de Analítica que lee una tabla fuera de la lista,
// en la consulta, en un trozo de SQL importado o por un dbAnalisis() que el guardián no puede leer; una tabla de más en la lista; una migración nueva que
// vuelve a dar select en todas las tablas, el privilegio por defecto, un grant dinámico, un rol, o una tabla fuera de la lista; 0472 sin su revoke) y el
// guardián tiene que fallar por ESO; se restaura. (2) Contra la base de la corrida, como tolatino_lectura: lee cada tabla de la lista y ninguna más (la
// llave, las tarjetas, los papeles del repartidor no); no le queda privilegio por defecto; corre las funciones que llama Analítica; y cada consulta por
// dbAnalisis() pasa la revisión de permisos (explain generic_plan). Al revés de eso último: sin el select de operations, la misma revisión cae.
// Por columnas (users, sessions, operations… con datos de personas): una columna de más o una consulta que lee una fuera de la lista caen en el guardián;
// en la base, ninguna entera, sus columnas son las de la lista y users.phone da permiso negado. El lector ve «"users"» y no deja pasar otro esquema.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'lecturaSoloAnalitica';
const J = 'packages/db/lectura.json', M = 'packages/db/migrations/0472_lectura_solo_analitica.sql', M3 = 'packages/db/migrations/0473_lectura_por_columnas.sql', M9 = 'packages/db/migrations/0809_lectura_solo_lo_que_usa.sql', RD = 'apps/web/lib/reporte-diario.ts',
  AA = 'apps/web/lib/admin-analitica.ts', NV = 'apps/web/lib/noche-vigilar.ts';
function nuevaMigracion() {
  const d = 'packages/db/migrations', u = fs.readdirSync(path.join(R, d)).filter((x) => /^\d{4}_.*\.sql$/.test(x) && !x.includes('_zz_')).sort().pop();
  return `${d}/${String(Number(u.slice(0, 4)) + 1).padStart(4, '0')}_zz_alreves_lectura.sql`;
}
const NUEVA = nuevaMigracion();
// [archivo, texto, cambio, lo que el guardián tiene que nombrar]
const casos = [
  [RD, 'select count(*)::int as n from evt_sobreventa`', 'select count(*)::int as n from evt_sobreventa, payment_methods`', /Analítica lee payment_methods .*no está en/],
  [NV, 'or exists (select 1 from help_requests h where', 'or exists (select 1 from help_requests h join acceso_llave k on true where', /Analítica lee acceso_llave .*no está en/],
  [RD, "dbAnalisis().query<{ n: number }>(`select count(*)::int as n from evt_sobreventa`)", "(() => { const p = dbAnalisis(); return p.query<{ n: number }>(`select count(*)::int as n from evt_sobreventa`); })()", /dbAnalisis\(\) usado sin/],
  [AA, 'conCobros(s, (q) => q.query<', 'conCobros(s, (q) => (q).query<', /conCobros\(…\) se usa \d+ veces y solo/],
  [J, '"tablas": {\n', '"tablas": {\n  "acceso_llave": { "por": "consulta", "motivo": "una tabla que Analítica no lee" },\n', /acceso_llave sobra/],
  [J, '"config_keys": { "por": "cfg_int"', '"config_keys": { "por": "consulta"', /config_keys: «por» dice consulta/],
  [M, 'revoke select on all tables in schema public from tolatino_lectura;\n', '', /le quita a tolatino_lectura el select de todas las tablas/],
  [M, 'alter default privileges in schema public revoke select on tables from tolatino_lectura;\n', '', /el privilegio por defecto/],
  [M, 'app_error_events, ', '', /app_error_events está en .* ninguna migración/],
  // 0473 sin su revoke: users, sessions… quedarían enteras (la vigente es 0472 + 0473).
  [M3, 'revoke select on users, sessions, push_tokens, audit_entries, operations, help_requests, onboarding_drafts, staff_members from tolatino_lectura;\n', '', /sessions: las migraciones le dan la tabla entera/],
  // Seguridad · S-36 · 0809 sin su revoke: Soporte, la lista de espera… quedarían enteras.
  [M9, 'revoke select on users, operations, waitlist_entries, support_cases, ', 'revoke select on users, operations, ', /support_cases: las migraciones le dan la tabla entera/],
  [J, /"support_cases": \{ "por": "consulta", "lee": \[[^\]]*\]/, '"support_cases": { "por": "consulta", "lee": "entera"', /support_cases guarda datos de personas/],
  // Por columnas (las tablas con datos de personas): una columna de más en la lista, una consulta que lee una fuera de ella, la tabla entera, select *.
  [J, '"lee": ["created_at", "home_city_id", "id", "is_test", ', '"lee": ["created_at", "phone", "home_city_id", "id", "is_test", ', /users\.phone sobra/],
  [RD, 'select m.user_id::text as id from staff_members m where', 'select m.user_id::text as id, u.phone::text as tel from staff_members m join users u on u.id = m.user_id where', /Analítica lee users\.phone y no está en sus columnas/],
  [RD, 'select m.user_id::text as id from staff_members m where', 'select m.user_id::text as id, u.email::text as correo from staff_members m join users u on u.id = m.user_id where', /Analítica lee users\.email y no está en sus columnas/],
  [AA, "from operations_cifras o where o.kind = 'trip'", "from operations o where o.details->>'rubro' <> '' and o.kind = 'trip'", /Analítica lee operations\.details y no está en sus columnas/],
  [J, /"users": \{ "por": "consulta", "lee": \[[^\]]*\]/, '"users": { "por": "consulta", "lee": "entera"', /users guarda datos de personas/],
  [RD, 'select m.user_id::text as id from staff_members m', 'select m.*, m.user_id::text as id from staff_members m', /lee todas las columnas de staff_members/],
  [M9, '(created_at, home_city_id, id', '(created_at, id', /users\.home_city_id está en .* ninguna migración/],
  // El lector ve los nombres entre comillas y no deja pasar otro esquema.
  [RD, 'select count(*)::int as n from evt_sobreventa`', 'select count(*)::int as n from evt_sobreventa, "payment_methods"`', /Analítica lee payment_methods .*no está en/],
  [RD, 'select count(*)::int as n from evt_sobreventa`', 'select count(*)::int as n from evt_sobreventa, otro.payment_methods`', /nombra otro\.payment_methods, fuera del esquema public/],
];
// Migraciones nuevas (se crean y se borran), cada una con lo que el guardián tiene que nombrar.
const nuevas = [
  ['grant select on all tables in schema public to tolatino_lectura;', /select en todas las tablas/],
  ['alter default privileges in schema public grant select on tables to tolatino_lectura;', /privilegios por defecto/],
  ['grant select on acceso_llave to tolatino_lectura;', /le dan select a acceso_llave/],
  ['grant select on payment_methods, users to tolatino_app, tolatino_lectura;', /le dan select a payment_methods/],
  ["do $$ begin execute format('grant select on %I to tolatino_lectura', 'payment_methods'); end $$;", /no sabe leer/],
  ['grant tolatino_app to tolatino_lectura;', /no recibe otro rol/],
  ['revoke select on operations from tolatino_lectura;', /operations está en .* ninguna migración/],
  ['grant update on users to tolatino_lectura;', /solo lee/],
  ['grant select (phone) on users to tolatino_lectura;', /le dan users\.phone/],
  ['grant select on users to tolatino_lectura;', /users: las migraciones le dan la tabla entera/],
  ['grant select on payment_methods to public;', /un grant a public/],
  ['alter default privileges in schema public grant select on tables to public;', /privilegios por defecto a public/],
];
let bien = 0, total = 0;
const guardian = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return { falla: false, out: '', lineas: [] }; } catch (e) { const ls = String(e.stderr || e.stdout).split('\n').concat(String(e.stdout).split('\n')); return { falla: true, out: ls.find((l) => l.includes(`[${G}]`)) || '', lineas: ls }; } };
{ total++; const r = guardian(); console.log(`  ${r.falla ? '✗' : '✓'} ${G} en verde sobre el árbol sin tocar${r.falla ? ' → ' + r.out.trim().slice(0, 150) : ''}`); if (!r.falla) bien++; }
for (const [f, a, b, esperado] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (typeof a === 'string' ? !orig.includes(a) : !a.test(orig)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${String(a).slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  const linea = r.lineas.find((l) => esperado.test(l)), ok = r.falla && !!linea;
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${(b.trim() || String(a).trim()).slice(0, 70)})${ok ? ' → ' + linea.trim().slice(0, 150) : ` → no nombra ${esperado}: ${r.out.trim().slice(0, 150)}`}`); if (ok) bien++;
}
for (const [sql, esperado] of nuevas) {
  total++;
  const ruta = path.join(R, NUEVA);
  if (fs.existsSync(ruta)) { console.log(`  ✗ ${G}: ${NUEVA} ya existe (no la piso)`); continue; }
  fs.writeFileSync(ruta, `begin;\n${sql}\ncommit;\n`);
  let r; try { r = guardian(); } finally { fs.unlinkSync(ruta); }
  const linea = r.lineas.find((l) => esperado.test(l)), ok = r.falla && !!linea;
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (migración nueva: ${sql.slice(0, 80)})${ok ? ' → ' + linea.trim().slice(0, 150) : ` → no nombra ${esperado}: ${r.out.trim().slice(0, 150)}`}`); if (ok) bien++;
}

// (2) Contra la base de la corrida.
let base = null; try { base = ENT.DB; } catch (e) { base = null; }
if (!base) { total++; console.log(`  ✗ ${G}: sin base de la corrida (PRUEBAS_DB_CONT): la parte contra la base no corrió`); }
else {
  const psql = (rol, input) => spawnSync('docker', ['exec', '-i', base, 'psql', '-U', rol, '-d', 'tolatino', '-qAt'], { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const NO = /permission denied|no tiene permiso/i;
  const tablas = JSON.parse(fs.readFileSync(path.join(R, J), 'utf8')).tablas, lista = Object.keys(tablas).sort();
  const porCols = lista.filter((t) => Array.isArray(tablas[t].lee));
  // Lo que puede leer, según la base, contra la lista (las de PostGIS que PUBLIC lee no cuentan).
  {
    total++;
    const q = psql('tolatino', `select string_agg(c.relname, ' ' order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and has_any_column_privilege('tolatino_lectura', c.oid, 'SELECT')
        and not exists (select 1 from aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where a.grantee = 0 and a.privilege_type = 'SELECT');
      select count(*) from pg_default_acl d, aclexplode(d.defaclacl) a where a.grantee = 'tolatino_lectura'::regrole;`);
    const [lee, defs] = String(q.stdout).trim().split('\n');
    const ve = (lee || '').split(' ').filter(Boolean), de = ve.filter((t) => !lista.includes(t)), faltan = lista.filter((t) => !ve.includes(t));
    const ok = q.status === 0 && !de.length && !faltan.length && defs === '0';
    console.log(`  ${ok ? '✓' : '✗'} base: tolatino_lectura lee ${ve.length} tablas/vistas = la lista (${lista.length}); privilegios por defecto: ${defs}${de.length ? ' · de más: ' + de.join(', ') : ''}${faltan.length ? ' · faltan: ' + faltan.join(', ') : ''}${q.status === 0 ? '' : ' → ' + String(q.stderr).slice(0, 160)}`); if (ok) bien++;
  }
  // Las de datos de personas: ninguna entera; sus columnas, exactamente las de la lista; el teléfono, negado de verdad.
  {
    total++;
    const q = psql('tolatino', `select c.relname || ':' || has_table_privilege('tolatino_lectura', c.oid, 'SELECT') || ':' || coalesce(string_agg(a.attname, ',' order by a.attname) filter (where has_column_privilege('tolatino_lectura', c.oid, a.attnum, 'SELECT')), '')
      from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      where n.nspname = 'public' and c.relname = any('{${porCols.join(',')}}'::text[]) group by c.relname, c.oid order by 1;`);
    const malas = [];
    for (const l of String(q.stdout).trim().split('\n').filter(Boolean)) {
      const [t, entera, cs] = l.split(':'), esp = [...tablas[t].lee].sort().join(',');
      if (entera !== 'false' || cs !== esp) malas.push(`${t}${entera !== 'false' ? ' (entera)' : ''}: ${cs} ≠ ${esp}`);
    }
    const ok = q.status === 0 && porCols.length >= 8 && String(q.stdout).trim().split('\n').length === porCols.length && !malas.length;
    console.log(`  ${ok ? '✓' : '✗'} base: las ${porCols.length} tablas con datos de personas, por columnas y solo las de la lista${malas.length ? ' → ' + malas.join(' · ').slice(0, 240) : ''}${q.status === 0 ? '' : ' → ' + String(q.stderr).slice(0, 160)}`); if (ok) bien++;
  }
  for (const [t, c] of [['users', 'phone'], ['sessions', 'ip'], ['sessions', 'token_hash'], ['users', 'email'], ['operations', 'details'], ['support_cases', 'summary'],
    ['waitlist_entries', 'user_id'], ['driver_payouts', 'stripe_account_id'], ['community_profiles', 'bio']]) {
    total++;
    const r = psql('tolatino_lectura', `select ${c} from ${t} limit 0;`);
    const ok = NO.test(String(r.stderr));
    console.log(`  ${ok ? '✓' : '✗'} base: tolatino_lectura no lee ${t}.${c}${ok ? '' : ' → ' + (r.status === 0 ? '¡PUDO!' : String(r.stderr).trim().slice(0, 160))}`); if (ok) bien++;
  }
  // Cada tabla de la lista, leída de verdad; las de fuera, negadas.
  {
    total++;
    const r = psql('tolatino_lectura', lista.map((t) => `select 1 from ${t} limit 0;`).join('\n'));
    const ok = r.status === 0 && !NO.test(String(r.stderr));
    console.log(`  ${ok ? '✓' : '✗'} base: tolatino_lectura lee las ${lista.length} de la lista${ok ? '' : ' → ' + String(r.stderr).trim().slice(0, 200)}`); if (ok) bien++;
  }
  for (const t of ['acceso_llave', 'payment_methods', 'driver_documents', 'user_insurances', 'stripe_accounts', 'payments']) {
    total++;
    if (lista.includes(t)) { console.log(`  ✗ base: ${t} está en la lista (este caso mira una de fuera)`); continue; }
    const r = psql('tolatino_lectura', `select 1 from ${t} limit 0;`);
    const ok = NO.test(String(r.stderr));
    console.log(`  ${ok ? '✓' : '✗'} base: tolatino_lectura no lee ${t}${ok ? '' : ' → ' + (r.status === 0 ? '¡PUDO!' : String(r.stderr).trim().slice(0, 160))}`); if (ok) bien++;
  }
  // Las funciones de la base que llaman las consultas (las que corren como quien llama leen sus tablas con este rol).
  {
    total++;
    const r = psql('tolatino_lectura', `select cfg_int('connect_tope_mes_cents') is not distinct from cfg_int('connect_tope_mes_cents');
select count(*) >= 0 from com_activos_por_rango('{}'::text[], now() - interval '30 days');
select count(*) >= 0 from conciliacion_del_dia(current_date - 1);
select count(*) >= 0 from connect_costo_mes();
select count(*) >= 0 from llamada_costo_mes();
select vueltas_atras_del_dia(current_date - 1) >= 0;
select count(*) >= 0 from analitica_cobros('{}'::text[], 30);
select compa_mes() is not null, uuid_o_nulo('x') is null, entero_o_nulo('x') is null;`);
    const ok = r.status === 0 && !/ERROR/.test(String(r.stderr));
    console.log(`  ${ok ? '✓' : '✗'} base: tolatino_lectura corre las funciones que llama Analítica (cfg_int, com_activos_por_rango, conciliacion_del_dia, connect_costo_mes, llamada_costo_mes, vueltas_atras_del_dia, analitica_cobros…)${ok ? '' : ' → ' + String(r.stderr).trim().slice(0, 200)}`); if (ok) bien++;
  }
  // Cada consulta por dbAnalisis(), como la arma el código (los trozos que el lector no arma van como null), por la revisión de permisos del planificador.
  const correrConsultas = async () => {
    const { consultasDeAnalisis } = await import(path.join(R, 'packages/db/lectura.mjs'));
    const { consultas } = consultasDeAnalisis(R);
    const una = (s) => s.replace(/--[^\n]*/g, ' ').replace(/\s+/g, ' ').trim();
    const guion = (antes) => `${antes}\n` + consultas.map((c) => `savepoint s; explain (generic_plan) ${una(c.sql)}; rollback to savepoint s;`).join('\n') + '\nrollback;\n';
    const errores = (r) => String(r.stderr).split('\n').filter((l) => /ERROR/.test(l));
    total++;
    const r = psql('tolatino_lectura', guion('begin;'));
    const err = errores(r), neg = err.filter((l) => NO.test(l));
    const ok = consultas.length >= 50 && neg.length === 0;
    console.log(`  ${ok ? '✓' : '✗'} base: las ${consultas.length} consultas por dbAnalisis() pasan los permisos como tolatino_lectura (${consultas.length - err.length} planificadas; ${err.length - neg.length} sin planificar por otra cosa)${neg.length ? ' → ' + neg[0].slice(0, 200) : ''}`); if (ok) bien++;
    if (err.length - neg.length) for (const l of err.filter((x) => !NO.test(x)).slice(0, 3)) console.log(`      (sin planificar: ${l.slice(0, 160)})`);
    // Al revés: sin el select de operations (el dueño lo quita en una transacción que se deshace), la misma revisión cae.
    total++;
    const r2 = psql('tolatino', guion('begin;\nrevoke select on operations from tolatino_lectura;\nset local role tolatino_lectura;'));
    const neg2 = errores(r2).filter((l) => NO.test(l) && /operations/.test(l));
    const ok2 = neg2.length >= 5;
    console.log(`  ${ok2 ? '✓' : '✗'} al revés: sin el select de operations, ${neg2.length} consultas caen por permisos (la revisión de arriba ve lo que mira)`); if (ok2) bien++;
    const r3 = psql('tolatino', "select has_any_column_privilege('tolatino_lectura', 'operations', 'SELECT');"); // operations va por columnas
    total++;
    const ok3 = String(r3.stdout).trim() === 't';
    console.log(`  ${ok3 ? '✓' : '✗'} base: el select de operations sigue (la transacción del al revés se deshizo)`); if (ok3) bien++;
  };
  module.exports.esperar = correrConsultas();
}
(async () => {
  if (module.exports.esperar) await module.exports.esperar;
  console.log(`\n${bien}/${total} al revés`);
  require('../lib/alreves-fin.cjs')(R, { heredar: true });
  if (bien !== total) process.exit(1);
})();
