// Prueba al revés de todoElPais (23 dic, carril PAÍS; guardianes/fragmentos/todo-el-pais.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo
// queda limpio. Solo textos (sin base). Lo que pasa de verdad en otra zona: pruebas/e2e/pais-zona.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'todoElPais', A = 'apps/web/app/(app)/', M = 'packages/db/migrations/0780_de_quien_es_la_hora.sql', J = 'guardianes/todo-el-pais.json', PM = 'apps/web/lib/repartidor-papeles.ts';
const ZONA = 'una zona horaria escrita a mano', FORMATO = 'una fecha sin decir en qué zona sale', ESTADO = 'nombra un estado', SINZ = 'sale en la zona de la base o en el día de UTC';
const uno = (k) => { const e = Object.entries(JSON.parse(fs.readFileSync(path.join(R, J), 'utf8'))[k])[0]; return e; };
// La lista de «zona» quedó vacía (tope 0): «no crece» se prueba metiendo una en ella; «lo que no está permitido falla», con la de «formato».
const [fz, nz] = uno('formato'), fila = `"${fz}": ${nz}`;
// [archivo, texto (una vez; una función cambia el archivo entero), defecto, mensaje que tiene que salir]
// De la casa: una línea excusada vale UNA vez; otra igual, o una nueva en el mismo archivo, cuenta; y la que ya no existe se quita de la lista.
const [fc, [[lc]]] = Object.entries(JSON.parse(fs.readFileSync(path.join(R, J), 'utf8')).casa).find(([f]) => f.endsWith('lib/reporte-diario.ts'));
const LI = 'apps/web/lib/licencias.ts', HOY = "(now() at time zone 'America/New_York')::date";
const casos = [
  [fc, (t) => t + "\nexport const zzCasa = `select (now() at time zone 'America/New_York')::date`;\n", null, ZONA],
  [fc, (t) => t.replace(lc, () => `${lc}\n${lc}`), null, ZONA],
  [fc, (t) => t.replace(lc, () => '// quitada'), null, 'que ya no existe'],
  [LI, `al.expires_on between ${HOY} - 61 and ${HOY} + 1`, `al.expires_on between ${HOY} - 61 and ${HOY}`, ZONA],
  [LI, `l.expires_on between ${HOY} - 8 and ${HOY} + 31`, `l.expires_on between ${HOY} - 7 and ${HOY} + 30`, ZONA],
  ['apps/web/lib/mandao-barrido.ts', `r.next_on <= ${HOY} + 2 order by`, `r.next_on <= ${HOY} + 1 order by`, ZONA],
  [A + 'compa/e/[token]/EnlaceCompa.tsx', 'fechaEn(iso, false, tz, ', 'fechaEn(iso, false, "America/New_York", ', ZONA],
  [A + 'compa/e/[token]/EnlaceCompa.tsx', 'fechaEn(iso, false, tz, ', 'fechaEn(iso, false, "America/Chicago", ', ZONA],
  [A + 'compa/e/[token]/EnlaceCompa.tsx', 'fechaEn(iso, false, tz, ', 'fechaEn(iso, false, ZONA_CASA, ', ZONA],
  [A + 'compa/e/[token]/EnlaceCompa.tsx', 'fechaEn(iso, false, tz, ', "fechaEn(iso, false, nada ?? 'America/New_York', ", ZONA],
  [A + 'compa/e/[token]/EnlaceCompa.tsx', 'import { fechaEn } from', 'import { fechaEn, ZONA_CASA as T } from', ZONA],
  [A + 'compa/e/[token]/EnlaceCompa.tsx', 'es: boolean; tz: string;', 'es: boolean; tz?: string;', ZONA],
  [A + 'compa/e/[token]/EnlaceCompa.tsx', 'fechaEn(iso, false, tz, ', 'fechaEn(iso, false, Intl.DateTimeFormat("en", { timeZone: undefined }).resolvedOptions().timeZone, ', ZONA],
  [A + 'compa/e/[token]/EnlaceCompa.tsx', 'fechaEn(iso, false, tz, ', 'fechaCasa(iso, false, ', ZONA],
  [A + 'publica/PasosFH.tsx', 'hoyEn(tz, new Date(ms))', 'hoyEn(undefined, new Date(ms))', ZONA],
  [A + 'publica/PasosFH.tsx', 'hoyEn(tz, new Date(ms))', '[0, 1, new Date(ms).getDate()].join("-")', FORMATO],
  [A + 'publica/PasosFH.tsx', 'hoyEn(tz, new Date(ms))', 'hoyEn()', ZONA],
  ['apps/web/lib/jobs.ts', '((now() at time zone zona_ciudad(j.city_id))::date', "((now() at time zone 'America/New_York')::date", ZONA],
  [M, 'commit;', "create or replace function zz_hoy() returns date language sql stable as $$ select (now() at time zone 'America/New_York')::date $$;\ncommit;", ZONA],
  [M, "'America/New_York')\n$$;\ncreate or replace function zona_negocio", "'America/New_York') || coalesce(p_city, 'America/New_York')\n$$;\ncreate or replace function zona_negocio", ZONA],
  [PM, (t) => t.replaceAll('hoy_en_ciudad(', 'hoy_de_antes('), null, 'un filtro con margen que ya no decide'],
  [A + 'recuperar/Recuperar.tsx', 'time: fechaEn(rc.created_at, es, tz, ', 'time: new Date(rc.created_at).toLocaleTimeString("es-US", ', FORMATO],
  [A + 'recuperar/Recuperar.tsx', 'time: fechaEn(rc.created_at, es, tz, ', 'time: new Date(rc.created_at).toLocaleString("es-US", ', FORMATO],
  [A + 'recuperar/Recuperar.tsx', 'pedido={rc ? fechaEn(rc.created_at, es, tz, ', 'pedido={rc ? new Date(rc.created_at).toLocaleString("es-US", ', FORMATO], // la pantalla nueva
  [A + 'publica/vista.ts', '${diaMes}', '${diaMes}, PA', ESTADO],
  [A + 'publica/vista.ts', '${diaMes}', '${diaMes} Pensilvania', ESTADO],
  ['apps/web/lib/jobs.ts', (t) => t + "\nexport const zz = `select to_char(o.created_at, 'YYYY-MM-DD') from operations o`;\n", null, SINZ],
  ['apps/web/lib/jobs.ts', (t) => t + "\nexport const zz2 = () => new Date(Date.now() + 864e5).toISOString().slice(0, 10);\n", null, SINZ],
  [M, 'commit;', "create or replace function zz_dia() returns text language sql stable as $$ select to_char(now(), 'YYYY-MM-DD') $$;\ncommit;", SINZ],
  ['apps/web/lib/compa/admin-compa.ts', 'to_char(priced_at', 'to_char(created_at', SINZ],
  [J, fila, `"${fz}": ${nz + 1}`, 'solo baja'],
  [J, fila, `"${fz}": ${nz - 1}`, FORMATO],
  [J, '"zona": {}', '"zona": {"apps/web/lib/jobs.ts": 1}', 'solo baja'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  let nuevo;
  if (typeof a === 'function') { nuevo = a(orig); if (nuevo === orig) { console.log(`  ✗ nada que cambiar en ${f}`); continue; } }
  else { const n = orig.split(a).length - 1; if (n !== 1 && !(f === J && n > 1)) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; } nuevo = orig.replace(a, () => b); }
  fs.writeFileSync(ruta, nuevo);
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${path.basename(f)} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
