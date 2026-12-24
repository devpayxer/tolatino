// 23 dic (dinero) · Las cadenas mensuales de un patrocinio, para pat002, pat003 y pat9tmes. Un período que ya pasó entero no se cobra, así que las fechas fijas de 2026 ya no se
// renuevan en el barrido: se calculan con la fechasPeriodo REAL (lib/patrocinio.ts) contra la base (calcular, en una transacción que se deshace) y la renovación
// de verdad se prueba con cadenas cuyo período siguiente es el que corre hoy (cadena31, cadenaDia, cadenaCorrida), cualquier día en que corra la prueba.
const ENT = require('./entorno.cjs');
const path = require('path');
const { cargarApp } = require('./ts-servidor.cjs');
const ultimo = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();   // m de 1 a 12
const fecha = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const mover = (y, m, n) => { const k = y * 12 + m - 1 + n; return [Math.floor(k / 12), (k % 12) + 1]; };
// El borde de un mes para un día: ese día, o el último del mes.
const borde = (y, m, dia) => fecha(y, m, Math.min(dia, ultimo(y, m)));
// El último borde que ya llegó (hoy cuenta) y su mes.
const ultimoBorde = (hoy, dia) => { const [y, m] = hoy.split('-').map(Number); return borde(y, m, dia) <= hoy ? [y, m] : mover(y, m, -1); };
/* Una cadena que empezó un 31 (el k-ésimo mes de 31 días hacia atrás) y cuyo último mes ya terminó: { bordes: [inicio, …, fin], sigue: el fin del mes que toca hoy }. */
function cadena31(hoy, k = 1) {
  const f = ultimoBorde(hoy, 31), b = [borde(...f, 31)];
  for (let n = -1, van = 0; van < k; n--) { const x = mover(...f, n); b.unshift(borde(...x, 31)); if (ultimo(...x) === 31) van++; }
  return { bordes: b, sigue: borde(...mover(...f, 1), 31) };
}
/* Lo mismo con un día que tienen todos los meses. */
function cadenaDia(hoy, dia, meses = 1) {
  const f = ultimoBorde(hoy, dia), b = [];
  for (let n = -meses; n <= 0; n++) b.push(borde(...mover(...f, n), dia));
  return { bordes: b, sigue: borde(...mover(...f, 1), dia) };
}
/* Una que ya venía corrida de antes: empezó el último día de un mes y siguió en 27 (nunca es el último día de un mes). */
function cadenaCorrida(hoy) { const c = cadenaDia(hoy, 27, 1), [y, m] = c.bordes[0].split('-').map(Number); return { bordes: [borde(...mover(y, m, -1), 31), ...c.bordes], sigue: c.sigue }; }

/* Siembra la cadena de bordes y le pide a fechasPeriodo los `veces` meses que siguen, cada uno sembrado antes de pedir el otro. Devuelve «desde → hasta» en la hora de la
   ciudad. x: { tabla, negocio, categoria | evento, payer }. Todo se deshace. */
async function calcular(x, bordes, veces) {
  const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
  const { fechasPeriodo } = cargarApp('apps/web/lib/patrocinio.ts'), ev = x.tabla === 'event_sponsorships', C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  try {
    await C.query('begin');
    const pared = async (t) => (await C.query(`select to_char($1::timestamptz at time zone 'America/New_York', 'YYYY-MM-DD HH24:MI') as p`, [t])).rows[0].p;
    const poner = (a, z) => C.query(`insert into ${x.tabla} (business_id, ${ev ? 'event_id' : 'category_id'}, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, ended_at, end_kind)
      values ($1, $2, 'hzl', $3::timestamp at time zone 'America/New_York', $4::timestamp at time zone 'America/New_York', 'month', 'terminado', 1000, $5, now(), 'vencio')`, [x.negocio, ev ? x.evento : x.categoria, a, z, x.payer]);
    for (let i = 1; i < bordes.length; i++) await poner(`${bordes[i - 1]} 00:00`, `${bordes[i]} 00:00`);
    const L = []; let fin = bordes[bordes.length - 1];
    for (let i = 0; i < veces; i++) {
      const f = await fechasPeriodo(C, 'hzl', fin, 'month', ev ? { tabla: x.tabla, negocio: x.negocio, evento: x.evento } : { tabla: x.tabla, negocio: x.negocio, categoria: x.categoria });
      const a = await pared(f.a), z = await pared(f.b);
      L.push(`${a} → ${z}`); await poner(a, z); fin = z.slice(0, 10);
    }
    return L;
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
}
module.exports = { cadena31, cadenaDia, cadenaCorrida, calcular };
