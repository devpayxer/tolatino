// OA, tanda 3 (docs/diseno/plan/hora-ciudad.md §5) · Los plazos de dinero salen de la zona de la ciudad y, para las cinco ciudades de hoy, NINGÚN cobro, pago ni retención cambia de
// fecha. Se compara lo de antes (la hora del Este escrita) con lo de ahora, leído de los archivos REALES, en 400 instantes de un año y cada media hora de los tres días que rodean
// los dos cambios de hora. Con una ciudad de Los Ángeles (en una transacción que se deshace) la misma comparación SÍ tiene que dar distinto: si no, no estaría mirando nada.
// 1 · Los textos con fecha (aviso del día 25 de Pro, cuota de un plan de pagos, «puedes pedir otro archivo»). Sin base.
// 2 · En la base: la semana y el lunes del repartidor, el martes del banco, la revisión de licencias, cuándo empieza un impuesto.
// 3 · La 1529: una ciudad dice su zona y la zona existe.
// 4 · La 1528: el tope diario de «Confirmar» de un link se cuenta con el día de la ciudad del envío (23:30 en Los Ángeles).
// Uso: node pruebas/e2e/hora-plazos.cjs   (--sin-base: solo la parte 1, y lo dice)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ts = require(path.join(ENT.RAIZ, 'node_modules', 'typescript')), { cargar } = require('../lib/ts-servidor.cjs');
const Z = cargar('apps/web/lib/zona.ts'), NY = 'America/New_York', LA = 'America/Los_Angeles', CINCO = ['hzl', 'alw', 'wbr', 'scr', 'rdg'];
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const lee = (f) => fs.readFileSync(path.join(ENT.RAIZ, f), 'utf8');
const saca = (f, re) => { const m = re.exec(lee(f)); if (!m) throw new Error(`ASSERT ${f}: no encontré ${re}`); return m[1]; };
// Un trozo de TypeScript del archivo real, hecho función.
const hecho = (codigo, args, vals) => new Function(...args, `return (${ts.transpileModule(`const __x = ${codigo};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText.replace(/^const __x = /, '').replace(/;\s*$/, '')});`)(...vals);

const t0 = Date.UTC(2026, 11, 1, 3, 17), paso = Math.floor(365 * 86400e3 / 400), T = Array.from({ length: 400 }, (_, i) => t0 + i * paso);
for (const c of [Date.UTC(2027, 2, 14, 7), Date.UTC(2027, 10, 7, 6)]) for (let k = -72; k <= 72; k++) T.push(c + k * 1800e3);

// ── 1 · Los textos ──
const fecha = hecho(saca('apps/web/lib/datos/exportar.ts', /export const fecha = (.+);\n/), [], []);
const fechaL = hecho(saca('apps/web/lib/layaway.ts', /const fechaL = (.+);\n/), ['fechaEn'], [Z.fechaEn]);
const dia25 = hecho(`(s, tz) => (${saca('apps/web/lib/suscripcion.ts', /"pro_d25", \{ negocio: await nombre\(s\.business_id\), dia: (\{.+?\}) \}\);\n/)})`, [], []);
const de = (loc, o, t, tz = NY) => new Intl.DateTimeFormat(loc, { ...o, timeZone: tz }).format(new Date(t));
const zonas = CINCO.map((id) => saca('packages/db/migrations/0005_ciudades_datos.sql', new RegExp(`\\('${id}',[^\\n]*?0\\.06, '([^']+)'`)));
ok(zonas.every((z) => z === NY), 'las cinco ciudades nacen en la hora del Este');
const DM = { day: 'numeric', month: 'short' }, DL = { day: 'numeric', month: 'long' }, SEM = { weekday: 'short', day: 'numeric', month: 'short' };
const distintos = (tz) => { const d = { archivo: 0, cuota: 0, pro: 0 };
  for (const t of T) { const iso = new Date(t).toISOString(), c = fechaL(iso, tz), p = dia25({ trial_ends_at: iso }, tz);
    if (fecha(new Date(t), false, tz) !== de('es-US', DL, t) || fecha(new Date(t), true, tz) !== de('en-US', DL, t)) d.archivo++;
    if (c.es !== de('es-US', SEM, t) || c.en !== de('en-US', SEM, t)) d.cuota++;
    if (p.es !== de('es-US', DM, t).replace(/\./g, '') || p.en !== de('en-US', DM, t)) d.pro++; }
  return d; };
const hoyD = distintos(NY), laD = distintos(LA);
for (const [k, q] of [['archivo', '«puedes pedir otro archivo el…»'], ['cuota', 'la fecha de la cuota de un plan'], ['pro', 'el aviso del día 25 de Pro']]) {
  ok(hoyD[k] === 0, `${q}: idéntico a antes en ${T.length} instantes, ES y EN`);
  ok(laD[k] > 0, `${q}: en Los Ángeles sale su propio día (${laD[k]} instantes distintos)`);
}
ok(fechaL(null, NY).es === '' && fechaL(null, NY).en === '', 'sin cuota siguiente, sin fecha');

if (process.argv.includes('--sin-base')) { console.log(`SOLO LA PARTE 1 ${n} ✓ · sin base: faltan la 2 (fechas del dinero) y la 3 (zona de una ciudad)`); process.exit(0); }

// ── 2 · Las fechas del dinero, con el SQL real ──
const RD = 'apps/web/lib/repartidor-dinero.ts', PB = 'apps/web/lib/pagos-banco.ts', LI = 'apps/web/lib/licencias.ts', AP = 'apps/web/app/admin/acciones-planes.ts';
const en = (sql) => sql.replace(/now\(\)/g, 't.t'), conZona = (f, c) => en(hecho(saca(f, new RegExp(`const ${c} = (.+);\\n`)), [], [])('ci.timezone'));
const BANCO_HOY = saca(PB, /b\.city_id as city, (to_char\(.+?'YYYY-MM-DD'\)) as hoy/), BANCO_DIA = saca(PB, /not a\.payouts_paused and (extract\(dow .+?cfg_int\('pagos_banco_dia'\)) order by/);
const LIC = saca(LI, /l\.next_review < (\(now\(\) at time zone .+?\)::date) or/), IMP = saca(AP, /else (make_timestamptz\([^)]*\)) end, \$5, \$6\)/), IMP_L = saca(AP, /select timezone as tz, (extract\(year .+?)::int as a, extract\(month/);
ok(saca(AP, /(const \[anio, mes\] = cuando === "enero" \|\| l\.m === 12 \? \[l\.a \+ 1, 1\] : \[l\.a, l\.m \+ 1\];\n    const n = \(await c\.query<\{ id: string; desde: string; dia)/) && /at time zone timezone\)$/.test(IMP_L), 'el impuesto empieza el día 1 del mes (o del año) que viene, contado en su ciudad');
const imp = (y, m) => IMP.replace('$8::int', y).replace('$9::int', m).replace('$10::text', 'ci.timezone');
const A = (c) => `extract(${c} from t.t at time zone ci.timezone)::int`;
const PARES = { // qué: [antes (la hora del Este escrita), ahora (el archivo real)]
  semana: [`to_char((t.t at time zone '${NY}') - interval '7 days', 'IYYY-"W"IW')`, conZona(RD, 'SEMANA_QUE_PAGA')],
  lunes: [`extract(isodow from t.t at time zone '${NY}')::int = coalesce(cfg_int('repartidor_pago_dia'), 1)`, conZona(RD, 'ES_DIA_DE_PAGO')],
  banco: [`to_char((t.t at time zone '${NY}')::date, 'YYYY-MM-DD')`, en(BANCO_HOY)],
  martes: [`extract(dow from t.t at time zone '${NY}')::int = cfg_int('pagos_banco_dia')`, en(BANCO_DIA)],
  llega: [`(t.t at time zone '${NY}')::date + 2`, 'fecha_en_ciudad(ci.id, t.t) + 2'],
  licencia: [`(t.t at time zone '${NY}')::date`, en(LIC)],
  impuesto_mes: [`(date_trunc('month', t.t at time zone '${NY}') + interval '1 month') at time zone '${NY}'`, `case when ${A('month')} = 12 then ${imp(`${A('year')} + 1`, '1')} else ${imp(A('year'), `${A('month')} + 1`)} end`],
  impuesto_ano: [`(date_trunc('year', t.t at time zone '${NY}') + interval '1 year') at time zone '${NY}'`, imp(`${A('year')} + 1`, '1')],
};
const cuenta = Object.entries(PARES).map(([k, [a, b]]) => `count(*) filter (where (${a}) is distinct from (${b})) as ${k}`).join(', ');
const inst = `(select to_timestamp(x::float8 / 1000) as t from unnest(array[${T.join(',')}]::bigint[]) x) t`;
const mala = (z) => `do $$ begin insert into cities (id, name, state, status, center, tax_rate${z === null ? '' : ', timezone'}) values ('zz-mala', 'Prueba', 'CA', 'off', st_geogfromtext('POINT(-118 34)'), 0${z === null ? '' : `, '${z}'`}); perform set_config('tl.entro', current_setting('tl.entro') || 'X', true); exception when check_violation or not_null_violation or invalid_parameter_value then perform set_config('tl.entro', current_setting('tl.entro') || '-', true); end $$;`;
const q = `begin; set local timezone = 'UTC';
  insert into cities (id, name, state, status, center, tax_rate, timezone) values ('zz-la', 'Prueba Pacífico', 'CA', 'off', st_geogfromtext('POINT(-118.24 34.05)'), 0, '${LA}');
  select 'tz=' || timezone from cities where id = 'zz-la';
  select 'cinco=' || row_to_json(r) from (select count(*) as filas, ${cuenta} from cities ci, ${inst} where ci.id in (${CINCO.map((x) => `'${x}'`)})) r;
  select 'la=' || row_to_json(r) from (select count(*) as filas, ${cuenta} from cities ci, ${inst} where ci.id = 'zz-la') r;
  set local tl.entro = '';
  ${[null, '', 'Hazleton5', 'Marte/Olimpo', `posix/${NY}`].map(mala).join('\n  ')}
  select 'malas=' || current_setting('tl.entro');
  rollback; select 'queda=' || count(*) from cities where id like 'zz-%';`;
const r = Object.fromEntries(execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: q }).toString().trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const cinco = JSON.parse(r.cinco), la = JSON.parse(r.la);
ok(Number(cinco.filas) === 5 * T.length, `se comparan ${T.length} instantes en cada una de las cinco ciudades`);
const DICE = { semana: 'la semana que se le paga al repartidor', lunes: 'el lunes en que se le paga', banco: 'la fecha del pago al banco', martes: 'el martes en que sale', llega: 'el día en que llega', licencia: 'el día en que vuelve una licencia a revisión', impuesto_mes: 'el impuesto desde el mes que viene', impuesto_ano: 'el impuesto desde enero' };
for (const k of Object.keys(PARES)) {
  ok(Number(cinco[k]) === 0, `${DICE[k]}: la misma que antes en las cinco ciudades`);
  ok(Number(la[k]) > 0, `${DICE[k]}: en Los Ángeles, la suya (${la[k]} instantes distintos)`);
}
// ── 3 · La 1529 ──
ok(r.malas === '-----', `una ciudad sin zona, con la zona vacía, inventada («Hazleton5», «Marte/Olimpo») o de las copias del sistema no entra (${r.malas})`);
ok(r.tz === LA, 'una zona que existe entra (cambiarla en una ciudad que ya está lo mira ciu9i)');
ok(r.queda === '0', 'las ciudades de ejemplo no quedan guardadas');
// ── 4 · La 1528: «Confirmar» de un link cuenta el día de la ciudad del ENVÍO ──
async function linkDeLosAngeles() {
  const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg')), C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  try {
    await C.query('begin');
    await C.query(`insert into cities (id, name, state, status, center, tax_rate, timezone) values ('zz-la', 'Prueba Pacífico', 'CA', 'off', st_geogfromtext('POINT(-118.24 34.05)'), 0, '${LA}')`);
    // Solo la fila del link (sin el envío que la lleva): con los disparadores apagados (también al actualizarla) y dentro de esta transacción, que se deshace.
    await C.query('set local session_replication_role = replica');
    const h = 'a'.repeat(64);
    await C.query(`insert into shipment_links (operation_id, city_id, role, party_id, token_hash, expires_at, confirm_n) values (-1, 'zz-la', 'counterpart', -1, $1, now() + interval '1 day', 0)`, [h]);
    await C.query(`insert into platform_config (key, value) values ('link_confirmar_dia', to_jsonb(5)) on conflict (key) do update set value = excluded.value`);
    const reloj = (t) => C.query(`create or replace function hoy_en_ciudad(p_city text) returns date language sql stable as $f$
      select (timestamptz '${t}' at time zone coalesce((select c.timezone from cities c where c.id = p_city), 'America/New_York'))::date $f$`);
    const pasa = async () => (await C.query('select link_confirmar_pasa($1) as p', [h])).rows[0].p;
    const cuenta = async () => (await C.query('select confirm_n as n, confirm_day::text as d from shipment_links where token_hash = $1', [h])).rows[0];
    await reloj('2027-01-10 07:00:00Z');   // 23:00 del 9 en Los Ángeles, 02:00 del 10 en el Este
    const gasto = []; for (let i = 0; i < 5; i++) gasto.push(await pasa());
    await reloj('2027-01-10 07:30:00Z');   // 23:30 en Los Ángeles
    ok(gasto.every(Boolean) && (await pasa()) === false && (await cuenta()).d === '2027-01-09', 'a las 23:30 de Los Ángeles el tope gastado sigue gastado (allá todavía es el 9)');
    await reloj('2027-01-10 08:01:00Z');   // 00:01 del 10 en Los Ángeles
    ok((await pasa()) === true && (await cuenta()).n === 1 && (await cuenta()).d === '2027-01-10', 'a su medianoche vuelve a 1');
  } finally {
    await C.query('rollback');
    await C.end();
  }
}
// ── 5 · Los filtros de un día del Este (licencias y «cada semana») alcanzan para cualquier ciudad ──
// El filtro escrito en el archivo y la cuenta exacta en la hora de la ciudad se comparan en los 48 medios días de un día de invierno y de uno de verano, con Honolulu (detrás) y San Juan
// (una hora delante del Este en invierno): toda fecha que la cuenta de la ciudad aceptaría tiene que pasar el filtro.
function margenes() {
  const LB = 'apps/web/lib/licencias.ts', MB = 'apps/web/lib/mandao-barrido.ts', src = lee(LB);
  const F = [...src.matchAll(/\.expires_on (between \(now\(\) at time zone 'America\/New_York'\)::date - \d+ and \(now\(\) at time zone 'America\/New_York'\)::date(?: \+ \d+)?)/g)].map((m) => m[1]);
  const S = saca(MB, /r\.next_on <= (\(now\(\) at time zone 'America\/New_York'\)::date \+ \d+) order by/);
  ok(F.length === 3, 'las tres cuentas de licencias traen su filtro');
  // lo exacto, en días desde hoy EN LA CIUDAD: el aviso (−7 a 30), la de licor por vencer (0 a 30), la vencida (60 días atrás hasta ayer)
  const EXACTO = [[-7, 30], [0, 30], [-60, -1]];
  const base = `with z(z) as (values ('Pacific/Honolulu'), ('America/Puerto_Rico'), ('America/New_York'), ('America/Los_Angeles'), ('Pacific/Guam')),
    t(t) as (select b + make_interval(mins => 30 * k) from (values (timestamptz '2027-01-15 00:00-05'), (timestamptz '2027-07-15 00:00-04')) x(b), generate_series(0, 47) k)
    `;
  const uno = (sql) => execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: sql }).toString().trim();
  EXACTO.forEach(([a, b], i) => {
    const r = uno(`${base}select count(*) filter (where not (d ${en(F[i])})) from z, t, lateral (select (t.t at time zone z.z)::date + g as d from generate_series(${a}, ${b}) g) x`);
    ok(r === '0', `licencias, filtro ${i + 1}: ninguna fecha de Honolulu, San Juan o Guam se queda fuera (${r})`);
  });
  // «cada semana»: toca si su ventana empieza en 24 horas o menos en la hora de la ciudad; la fecha más tardía que puede tocar es la de allá dentro de 24 horas
  const r = uno(`${base}select count(*) filter (where not (((t.t + interval '24 hours') at time zone z.z)::date <= ${en(S)})) from z, t`);
  ok(r === '0', `«cada semana»: el filtro alcanza la fecha de cualquier ciudad (${r})`);
}
margenes();

linkDeLosAngeles().then(() => console.log(`LISTO ${n} ✓`), (e) => { console.error(e.message); process.exit(1); });
