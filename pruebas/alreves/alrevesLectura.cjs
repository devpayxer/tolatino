// Seguridad · S-01 · Prueba al revés de lecturaSoloAnalitica: (1) se siembra cada defecto (una consulta de Analítica que lee una tabla fuera de la lista,
// en la consulta, en un trozo de SQL importado o por un dbAnalisis() que el guardián no puede leer; una tabla de más en la lista; una migración nueva que
// vuelve a dar select en todas las tablas, el privilegio por defecto, un grant dinámico, un rol, o una tabla fuera de la lista; 0472 sin su revoke) y el
// guardián tiene que fallar por ESO; se restaura. (2) Contra la base de la corrida, como tolatino_lectura: lee cada tabla de la lista y ninguna más (la
// llave, las tarjetas, los papeles del repartidor no); no le queda privilegio por defecto; corre las funciones que llama Analítica; y cada consulta por
// dbAnalisis() pasa la revisión de permisos (explain generic_plan). Al revés de eso último: sin el select de operations, la misma revisión cae.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'lecturaSoloAnalitica';
const J = 'packages/db/lectura.json', M = 'packages/db/migrations/0472_lectura_solo_analitica.sql', RD = 'apps/web/lib/reporte-diario.ts',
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
];
let bien = 0, total = 0;
const guardian = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return { falla: false, out: '', lineas: [] }; } catch (e) { const ls = String(e.stderr || e.stdout).split('\n').concat(String(e.stdout).split('\n')); return { falla: true, out: ls.find((l) => l.includes(`[${G}]`)) || '', lineas: ls }; } };
{ total++; const r = guardian(); console.log(`  ${r.falla ? '✗' : '✓'} ${G} en verde sobre el árbol sin tocar${r.falla ? ' → ' + r.out.trim().slice(0, 150) : ''}`); if (!r.falla) bien++; }
for (const [f, a, b, esperado] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  const linea = r.lineas.find((l) => esperado.test(l)), ok = r.falla && !!linea;
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${(b.trim() || a.trim()).slice(0, 70)})${ok ? ' → ' + linea.trim().slice(0, 150) : ` → no nombra ${esperado}: ${r.out.trim().slice(0, 150)}`}`); if (ok) bien++;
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
  const lista = Object.keys(JSON.parse(fs.readFileSync(path.join(R, J), 'utf8')).tablas).sort();
  // Lo que puede leer, según la base, contra la lista (las de PostGIS que PUBLIC lee no cuentan).
  {
    total++;
    const q = psql('tolatino', `select string_agg(c.relname, ' ' order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and has_table_privilege('tolatino_lectura', c.oid, 'SELECT')
        and not exists (select 1 from aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where a.grantee = 0 and a.privilege_type = 'SELECT');
      select count(*) from pg_default_acl d, aclexplode(d.defaclacl) a where a.grantee = 'tolatino_lectura'::regrole;`);
    const [lee, defs] = String(q.stdout).trim().split('\n');
    const ve = (lee || '').split(' ').filter(Boolean), de = ve.filter((t) => !lista.includes(t)), faltan = lista.filter((t) => !ve.includes(t));
    const ok = q.status === 0 && !de.length && !faltan.length && defs === '0';
    console.log(`  ${ok ? '✓' : '✗'} base: tolatino_lectura lee ${ve.length} tablas/vistas = la lista (${lista.length}); privilegios por defecto: ${defs}${de.length ? ' · de más: ' + de.join(', ') : ''}${faltan.length ? ' · faltan: ' + faltan.join(', ') : ''}${q.status === 0 ? '' : ' → ' + String(q.stderr).slice(0, 160)}`); if (ok) bien++;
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
    const r3 = psql('tolatino', "select has_table_privilege('tolatino_lectura', 'operations', 'SELECT');");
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
