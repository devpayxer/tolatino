// OP1 · A · El día de pago de una fecha de evento cuenta por su NOCHE (0396): lo que termina antes de las 6 a. m. (hora de la ciudad) es de la noche
// anterior para el corte y la transferencia del lunes (evt_pago_dia). Una fiesta del domingo que termina el lunes a las 2 a. m. se paga ESE lunes (antes,
// una semana después); lo que termina a las 6:00 ya es del día. Lo decide la BASE al crear la liquidación (event_settlements_antes): la prueba crea la fila
// como la crea el barrido (insert into event_settlements (event_date_id)) dentro de una transacción que se deshace, con la fecha movida a cada caso.
// También: el cambio de horario (marzo), la zona de la CIUDAD (no la del servidor) y la lectura del panel (lib/evt-liquidacion, coalesce de pay_on).
// No deja nada: cada caso va en BEGIN … ROLLBACK.
const ENT = require('../lib/entorno.cjs');
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
// Varias sentencias en UNA sesión (psql por la entrada): cada resultado en su línea.
const bloque = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim().split('\n').filter((l) => l && !/^(BEGIN|ROLLBACK|UPDATE \d+|INSERT \d+ \d+|SET)$/.test(l));

(async () => {
  const t0 = Date.now();
  // La zona de la ciudad solo se cambia DENTRO de una transacción que se deshace; aun así, al salir se comprueba que quedó como estaba (y si no, se devuelve).
  const ciudad = sql(`select d.city_id from event_dates d where not exists (select 1 from event_settlements s where s.event_date_id = d.id) order by d.id limit 1`);
  const TZ0 = sql(`select timezone from cities where id = '${ciudad}'`);
  try {
  // Una fecha de la semilla sin liquidación (la prueba no crea ninguna que quede).
  const F = sql(`select d.id from event_dates d join cities ci on ci.id = d.city_id where not exists (select 1 from event_settlements s where s.event_date_id = d.id) order by d.id limit 1`);
  ok(/^\d+$/.test(F), `hay una fecha sin liquidación para probar (${F})`);
  const TZ = sql(`select ci.timezone from event_dates d join cities ci on ci.id = d.city_id where d.id = ${F}`);
  ok(TZ === 'America/New_York', `la ciudad de la fecha está en America/New_York (${TZ})`);
  // El día de pago que da la BASE al crear la liquidación de una fecha que termina a esa hora LOCAL (zona de la ciudad).
  const payOn = (finLocal, zona = null) => bloque(`BEGIN;
${zona ? `update cities set timezone = '${zona}' where id = (select city_id from event_dates where id = ${F});` : ''}
update event_dates d set starts_at = (timestamp '${finLocal}' - interval '5 hours') at time zone ci.timezone, doors_at = (timestamp '${finLocal}' - interval '5 hours') at time zone ci.timezone,
       ends_at = timestamp '${finLocal}' at time zone ci.timezone, local_date = (timestamp '${finLocal}' - interval '5 hours')::date
  from cities ci where ci.id = d.city_id and d.id = ${F};
insert into event_settlements (event_date_id) values (${F}) returning pay_on::text;
ROLLBACK;`).at(-1);
  // ISO: 2026-12-12 sábado · 13 domingo · 14 lunes · 15 martes · 21 lunes.
  const casos = [
    ['2026-12-12 23:30', '2026-12-14', 'sábado 11:30 p. m. → el lunes'],
    ['2026-12-13 02:00', '2026-12-14', 'fiesta del sábado que termina el domingo 2 a. m. → noche del sábado → el lunes'],
    ['2026-12-13 23:59', '2026-12-14', 'domingo 11:59 p. m. → el lunes'],
    ['2026-12-14 02:00', '2026-12-14', 'fiesta del domingo que termina el lunes 2 a. m. → noche del domingo → ESE lunes (antes: el lunes siguiente)'],
    ['2026-12-14 05:59', '2026-12-14', 'lunes 5:59 a. m. → todavía la noche del domingo → ese lunes'],
    ['2026-12-14 06:00', '2026-12-21', 'lunes 6:00 a. m. → ya es del lunes → el lunes siguiente'],
    ['2026-12-15 01:00', '2026-12-21', 'martes 1 a. m. → noche del lunes → el lunes siguiente'],
    // Cambio de horario (domingo 14 de marzo de 2027, 2 a. m. → 3 a. m.): la noche sigue siendo la de la hora LOCAL.
    ['2027-03-15 02:30', '2027-03-15', 'cambio de horario · lunes 15 de marzo 2:30 a. m. → noche del domingo → ese lunes'],    // La madrugada MISMA del cambio de hora (domingo): marzo (2 a. m. salta a 3) y noviembre (1-2 a. m. se repite). Nada de eso pasa por el lunes.
    ['2027-03-14 03:30', '2027-03-15', 'madrugada del cambio de marzo · domingo 3:30 a. m. (recién saltó la hora) → noche del sábado → el lunes 15'],
    ['2027-03-14 05:59', '2027-03-15', 'madrugada del cambio de marzo · domingo 5:59 a. m. → noche del sábado → el lunes 15'],
    ['2026-11-01 05:30', '2026-11-02', 'madrugada del cambio de noviembre · domingo 5:30 a. m. → noche del sábado → el lunes 2'],
    ['2026-11-01 06:00', '2026-11-02', 'madrugada del cambio de noviembre · domingo 6:00 a. m. → ya es del domingo → el lunes 2'],
  ];
  for (const [fin, esp, que] of casos) { const r = payOn(fin); ok(r === esp, `${que} (pay_on ${r}, esperado ${esp})`); }
  // La zona es la de la CIUDAD: la misma hora local en otra zona da la misma noche (la base no usa la hora del servidor).
  ok(payOn('2026-12-14 02:00', 'America/Los_Angeles') === '2026-12-14', 'en una ciudad de otra zona (Los Ángeles), lunes 2 a. m. LOCAL → ese lunes');
  // La función de la noche, sola (la que usan el disparador y el panel).
  ok(sql(`select evt_noche_de(timestamptz '2026-12-14 07:00:00+00', 'America/New_York')::text`) === '2026-12-13', 'evt_noche_de: lunes 2 a. m. de Nueva York es la noche del domingo');
  // Los instantes exactos de la madrugada del cambio de hora (en UTC, sin ambigüedad): la 1:30 que se repite en noviembre cuenta las dos veces como la
  // noche del sábado; el corte de las 6 a. m. es el de la hora LOCAL de ese día (EST en noviembre, EDT en marzo), no seis horas fijas desde UTC.
  const noche = (utc) => sql(`select evt_noche_de(timestamptz '${utc}+00', 'America/New_York')::text`);
  for (const [utc, esp, que] of [
    ['2026-11-01 05:30', '2026-10-31', 'nov · 1:30 a. m. EDT (la primera)'],
    ['2026-11-01 06:30', '2026-10-31', 'nov · 1:30 a. m. EST (la repetida)'],
    ['2026-11-01 10:59', '2026-10-31', 'nov · 5:59 a. m. EST'],
    ['2026-11-01 11:00', '2026-11-01', 'nov · 6:00 a. m. EST → ya es del domingo'],
    ['2027-03-14 06:59', '2027-03-13', 'mar · 1:59 a. m. EST (antes del salto)'],
    ['2027-03-14 07:00', '2027-03-13', 'mar · 3:00 a. m. EDT (después del salto)'],
    ['2027-03-14 09:59', '2027-03-13', 'mar · 5:59 a. m. EDT'],
    ['2027-03-14 10:00', '2027-03-14', 'mar · 6:00 a. m. EDT → ya es del domingo'],
  ]) { const r = noche(utc); ok(r === esp, `evt_noche_de en el cambio de hora · ${que} → ${esp} (${r})`); }
  ok(sql(`select evt_pago_dia(evt_noche_de(timestamptz '2026-11-01 06:30+00', 'America/New_York'))::text`) === '2026-11-02', 'nov · la 1:30 repetida se paga el lunes 2 (no se pierde ni se adelanta una semana)');
  // El panel (Eventos y Cobros) muestra el día de una fecha SIN liquidación todavía con la misma regla que la base (lib/evt-liquidacion › coalesce).
  const L = fs.readFileSync(path.join(ENT.RAIZ, 'apps/web/lib/evt-liquidacion.ts'), 'utf8');
  ok(/coalesce\(s\.pay_on, evt_pago_dia\(evt_noche_de\(d\.ends_at, ci\.timezone\)\)\)/.test(L), 'el panel lee el día de pago con la regla de la noche (evt_noche_de), como la base');
  ok(!/evt_pago_dia\(\(d\.ends_at at time zone/.test(L), 'ningún día de pago del panel sale del día del fin a secas');
  } finally {
    if (sql(`select timezone from cities where id = '${ciudad}'`) !== TZ0) sql(`update cities set timezone = '${TZ0}' where id = '${ciudad}'`);
  }
  console.log(`\nevt6noche: ${n} comprobaciones en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
