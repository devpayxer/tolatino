// 23 dic · Seguridad · S-50. Quien cancela desde el panel algo con dinero que devolver necesita además «Cobros», en los cinco motores que cancelan una reserva
// o un grupo: inscripciones (una y el grupo), viajes, fiestas, noche y evento privado. Sin dinero de por medio basta «Hoy y pedidos».
// Las ACCIONES reales del panel, con la sesión de verdad de cada persona (pruebas/lib/sq2-comun.cjs). Precondiciones propias: corre dos veces seguidas.
// Uso: node pruebas/e2e/cancelar-pide-cobros.cjs   (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …».
const { arnes } = require('../lib/sq2-comun.cjs');
const cobrosComun = require('../lib/cobros-comun.cjs');

(async () => {
  const H = arnes(), { P, q1, db, ok } = H;
  try {
    const { motores, empleado, cobra } = await cobrosComun(H);
    const como = async (u, f) => { await P.sinSesion(); await P.sesion(u); return f(); };
    const est = (o) => q1(`select status as s, (select count(*)::int from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.status in ('done', 'pending')) as dev from operations o where id = $1::bigint`, [o.id]);
    for (const [que, armar] of Object.entries(motores)) {
      console.log(que);
      const a = await armar('captured'), r = await como(empleado, a.f), e = await est(a.o);
      ok(r.ok === false && /Cobros/.test(r.mensaje?.es ?? '') && /Payouts/.test(r.mensaje?.en ?? ''), `${que}, con dinero cobrado: el empleado sin «Cobros» no cancela, y lee a quién pedírselo (${r.ok ? 'canceló' : r.mensaje?.es})`);
      ok(e.s === 'confirmed' && e.dev === 0 && (a.intacto ? await a.intacto() : true), `${que}: nada cambió y no se devolvió nada (${e.s}, ${e.dev} devoluciones)`);
      const b = await armar('held'), rb = await como(empleado, b.f), eb = await est(b.o);
      ok(rb.ok === false && eb.s === 'confirmed', `${que}, confirmada con el cobro en camino: tampoco`);
      const r2 = await como(cobra, a.f), e2 = await est(a.o);
      ok(r2.ok === true && e2.s === 'cancelled' && e2.dev === 1, `${que}: con «Cobros» sí se cancela y sale una devolución (${r2.ok ? 'ok' : r2.mensaje?.es}, ${e2.s}, ${e2.dev})`);
      const c = await armar(null), rc = await como(empleado, c.f);
      ok(rc.ok === true && (await est(c.o)).s === 'cancelled', `${que}, sin dinero en la app: basta «Hoy y pedidos» (${rc.ok ? 'ok' : rc.mensaje?.es})`);
      // La tarjeta termina de cobrarse justo mientras el negocio cancela (otra transacción tiene la fila): espera, ve lo cobrado y lo devuelve entero.
      const k = await armar('held'), cx = await db.connect();
      try {
        await cx.query('begin');
        await cx.query(`update operations set pay_status = 'captured' where id = $1::bigint`, [k.o.id]);
        await cx.query(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = $1`, [`pi_sim_s50_${k.o.id}`]);
        await cx.query(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [k.o.id]);
        const va = como(cobra, k.f);
        let espera = false; for (let i = 0; i < 40 && !espera; i++) { await new Promise((z) => setTimeout(z, 50)); espera = (await q1(`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`)).n > 0; }
        await cx.query('commit');
        const rk = await va, ek = await est(k.o), dv = (await q1(`select coalesce(sum(r.amount_cents), 0)::int as c from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.status in ('done', 'pending')`, [k.o.id])).c;
        ok(espera && rk.ok === true && ek.s === 'cancelled' && dv === 5000, `${que}, cobrada mientras se cancela: se devuelve entera (esperó: ${espera}, ${rk.ok ? 'ok' : rk.mensaje?.es}, ${ek.s}, ${dv})`);
      } finally { await cx.query('rollback').catch(() => undefined); cx.release(); }
    }
  } catch (x) { H.cae(x); }
  await H.fin();
})();
