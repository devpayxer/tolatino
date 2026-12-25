const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const crypto = require('crypto'); const { execSync } = require('child_process');
const B = ENT.B.replace('localhost', '127.0.0.1'), SEC = ENT.sec('STRIPE_WEBHOOK_SECRET');
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const enviar = async (ev, firma) => {
  const cuerpo = JSON.stringify(ev), t = Math.floor(Date.now() / 1000);
  const sig = firma ?? `t=${t},v1=${crypto.createHmac('sha256', SEC).update(`${t}.${cuerpo}`).digest('hex')}`;
  const r = await fetch(B + '/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': sig }, body: cuerpo });
  return { st: r.status, j: await r.json().catch(() => null) };
};
(async () => {
  const pid = sql(`select p.id from payments p join operations o on o.id = p.operation_id where p.kind in ('full', 'deposit') and o.kind <> 'rental' and p.stripe_payment_intent is not null order by p.id desc limit 1`) /* el de un plan mensual va por otra regla */, pi = sql(`select stripe_payment_intent from payments where id = ${pid}`);
  const antes = sql(`select status from payments where id = ${pid}`);
  // 25 dic (dinero) · La retención cancelada se da por soltada solo si lo que se pidió ya no sigue en pie; si sigue, el cobro queda y el vigilante lo mira ya.
  const op = sql(`select operation_id from payments where id = ${pid}`), opAntes = sql(`select status from operations where id = ${op}`), mirado = sql(`select coalesce(hold_checked_at::text, '') from payments where id = ${pid}`), pone = (st) => sql(`update operations set status = '${st}' where id = ${op}`);
  try {
  pone('cancelled');
  sql(`update payments set status = 'held' where id = ${pid}`);
  const ev = { id: 'evt_prueba_' + Date.now(), type: 'payment_intent.canceled', data: { object: { id: pi } } };
  ok((await enviar(ev, 't=1,v1=deadbeef')).st === 400, 'firma falsa → 400');
  const viejo = Math.floor(Date.now() / 1000) - 600, cuerpo = JSON.stringify(ev);
  ok((await enviar(ev, `t=${viejo},v1=${crypto.createHmac('sha256', SEC).update(`${viejo}.${cuerpo}`).digest('hex')}`)).st === 400, 'firma vieja (10 min) → 400');
  const r1 = await enviar(ev); ok(r1.st === 200 && r1.j?.ok, 'firma buena → 200');
  ok(sql(`select status from payments where id = ${pid}`) === 'released', 'payment_intent.canceled → liberado en el libro');
  const r2 = await enviar(ev); ok(r2.st === 200 && r2.j?.repetido === true, 'el mismo evento otra vez → no se aplica dos veces');
  pone('confirmed'); sql(`update payments set status = 'held', hold_checked_at = now() where id = ${pid}`);
  const r3 = await enviar({ ...ev, id: ev.id + '_b' });
  ok(r3.st === 200 && sql(`select status || '|' || (hold_checked_at is null) from payments where id = ${pid}`) === 'held|true', 'con lo pedido en pie → el cobro sigue y el vigilante lo mira ya');
  } finally { pone(opAntes); sql(`update payments set status = '${antes}', hold_checked_at = ${mirado ? `'${mirado}'` : 'null'} where id = ${pid}`); }
  // whconn (revisión) · account.updated es del endpoint «Connected accounts»: firmado con el secreto de la PLATAFORMA no se aplica (400). Que se aplica
  // con el de Connect lo prueban webhook9t (la ruta real, en proceso) y stripe9conn (el servidor, con la firma que guarda «Conectar»).
  const acct = sql(`select stripe_account_id from stripe_accounts limit 1`), antesAcct = sql(`select status from stripe_accounts where stripe_account_id = '${acct}'`);
  const r3 = await enviar({ id: 'evt_acct_' + Date.now(), type: 'account.updated', data: { object: { id: acct, charges_enabled: true, payouts_enabled: false, requirements: { currently_due: ['external_account'] } } } });
  ok(r3.st === 400 && sql(`select status from stripe_accounts where stripe_account_id = '${acct}'`) === antesAcct, 'account.updated firmado con el secreto de la plataforma → 400 y la cuenta no cambia');
  ok(sql(`select count(*) from stripe_events where processed_at is not null`) !== '0', 'eventos guardados y procesados');
  console.log('OK');
})().catch((e) => { console.error(e); process.exit(1); });
