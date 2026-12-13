// 13 dic (main 49065017261: stripe9q roja un sábado a las 23:30 de Nueva York; LAUNCH «pruebas que dependen de la hora en que corren») · Prueba al revés
// de la parte nueva del guardián liquidacionDelMartesSinReloj: una prueba que lee pay_on, evt_pago_dia o evt_noche_de y fija el fin de una fecha de
// evento desde el reloj (now() con horas, o now() + make_interval(days …) sin hora local fija), en un update o en un insert (values o select), falla.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([nombre]); se restaura. «crear»: se crea el archivo, se corre y se borra.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'liquidacionDelMartesSinReloj';
const casos = [
  // stripe9q vuelve a terminar F1 «ahora + N días + 2 h» (insert … select, el rojo del 12 dic)
  ['pruebas/e2e/stripe9q.cjs', "(x.d + time '20:00') at time zone 'America/New_York', (x.d + time '22:00') at time zone 'America/New_York',", "(x.d + time '20:00') at time zone 'America/New_York', now() + make_interval(days => $3::int) + interval '2 hours',"],
  // din9t3 vuelve a «hace 10 días + 2 h» (insert … values)
  ['pruebas/e2e/din9t3.cjs', "((now() at time zone 'America/New_York')::date - 10 + time '22:00') at time zone 'America/New_York',", "now() - interval '10 days' + interval '2 hours',"],
  // equipo9b2, igual
  ['pruebas/e2e/equipo9b2.cjs', "((now() at time zone 'America/New_York')::date - 10 + time '22:00') at time zone 'America/New_York',", "now() - interval '10 days' + interval '2 hours',"],
  // evt6e: terminar() vuelve a «ahora − N días + 3 h» (update)
  ['pruebas/e2e/evt6e.cjs', "ends_at = (d.x + time '23:00') at time zone 'America/New_York',", "ends_at = now() - make_interval(days => ${dias}) + interval '3 hours',"],
  // barr9t9b pierde su excepción (GUARDIAN-OK con motivo)
  ['pruebas/e2e/barr9t9b.cjs', " -- GUARDIAN-OK: ventanas de venta relativas a ahora a propósito;", " -- ventanas de venta relativas a ahora a propósito;"],
];
const crear = [
  // update con make_interval(days) a secas y evt_noche_de
  ['pruebas/e2e/zzhora1.cjs', "sql(`update event_dates set ends_at = now() + make_interval(days => 1) where id = 1`);\nsql(`select evt_noche_de(ends_at, 'America/New_York') from event_dates where id = 1`);\nconsole.log('✓');\n"],
  // insert … values con «ahora + 1 día + 2 h» y evt_pago_dia
  ['pruebas/e2e/zzhora2.cjs', "sql(`insert into event_dates (event_id, city_id, starts_at, ends_at, local_date) values (1, 'hzl', now() + interval '1 day', now() + interval '1 day' + interval '2 hours', current_date + 1)`);\nsql(`select evt_pago_dia(current_date)`);\nconsole.log('✓');\n"],
  // insert … select con clock_timestamp() + horas y pay_on
  ['pruebas/e2e/zzhora3.cjs', "sql(`insert into event_dates (event_id, city_id, starts_at, ends_at) select 1, 'hzl', clock_timestamp(), clock_timestamp() + interval '90 minutes' from events limit 1`);\nsql(`select pay_on from event_settlements`);\nconsole.log('✓');\n"],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  informe(f.split('/').pop(), r);
}
for (const [f, c] of crear) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, c);
  let r; try { r = correr(); } finally { fs.unlinkSync(ruta); }
  informe(`crear ${f.split('/').pop()}`, r);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
