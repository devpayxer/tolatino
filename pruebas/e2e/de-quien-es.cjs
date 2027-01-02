// S-157 (1475) · De quién es: las cuentas juntadas son la misma persona también en lo cobrado con tarjeta; «Vendido hoy» es del dueño de hoy; y a una cuenta borrada no se le deja un aviso.
// Archivos REALES contra la base y el simulador de pagos, sin servidor. Uso: node pruebas/e2e/de-quien-es.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 900)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('dequien', 'Cocina de quién', ['comida.cierre', 'comida.clientes']), { B, DU, q, q1, persona, flag, pide } = K;
  const C = K.L('cierre-dia'), CL = K.L('clientes-comida'), PED = K.L('pedidos'), COB = K.L('cobros'), VH = K.L('vendido-hoy'), AV = K.L('avisos'), PUR = K.L('datos/purgar'), FUS = K.L('datos/fusionar'), NC = K.L('negocio-cambios'), DBL = K.L('db');
  try {
    await flag('comida.cierre', ['hzl']); await flag('comida.clientes', ['hzl']); const plato = await K.plato('Arroz', 'Rice', 1200), ana = await persona('Ana');
    await q(`delete from stripe_accounts where business_id = $1`, [B]); await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const vende = async (o = {}) => { const r = await pide(ana, [{ item: plato, ch: {}, q: 1 }], o); if (!r.ok) throw new Error(JSON.stringify(r)); const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(JSON.stringify(a.msg));
      const x = await q1(`select o.id::text, o.total_cents as t, (select p.id from payments p where p.operation_id = o.id and p.kind = 'full') as pago from operations o where number = $1`, [r.numero]); if (x.pago) await COB.cobrarOperacion(x.id); await K.mueve(x.id, `update operations set status = 'done', done_at = now() where id = $1::bigint`); return x; };
    const tj = await vende(), ef = await vende({ pago: { tipo: 'efectivo' } }), pasa = (u) => u ? DBL.tx((c) => NC.ponerDueno(c, B, u, 'transfer', null)) : q(`update businesses set owner_user_id = null where id = $1`, [B]);
    const ve = async (yo = DU) => ({ hoy: await VH.vendidoHoy(B), cierre: (({ pedidos, tarjeta, efectivo }) => ({ pedidos, tj: tarjeta.cobrado, ef: efectivo.local }))((await C.cierreDe(B, yo, null)).cierre), clientes: (await CL.clientesDe(B, yo, {}))?.filas.map((x) => x.pedidos).join() ?? null });
    const antes = await ve(); ok(antes.hoy.n === 2 && antes.cierre.pedidos === 2 && antes.cierre.tj > 0 && antes.cierre.ef === ef.t && antes.clientes === '2', 'con su dueño, todo lo suyo', antes);

    console.log('Vendido hoy');
    const NU = await persona('Nueva'); await pasa(NU); { const x = await ve(NU); ok(x.hoy.n === 0 && x.hoy.cents === 0 && x.cierre.pedidos === 0, 'lo que vendió hoy el dueño de antes no es del nuevo', x); }

    console.log('La misma persona con dos cuentas');
    await pasa(DU); const DOS = await persona('Duena'); await pasa(DOS); { const x = await ve(DOS); ok(x.cierre.pedidos === 0 && x.hoy.n === 0, 'con sus cuentas sin juntar son dos dueños', x); }
    { const c = await K.db.connect(); try { await c.query('begin'); const rf = await FUS.fusionar(c, { desde: DU, hacia: DOS, pidio: ana, aprobo: NU, motivo: 'Prueba de quién es', cambio: null }); await c.query('commit'); ok(rf.ok, 'se juntan', rf); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } }
    { const x = await ve(DOS); ok(JSON.stringify(x) === JSON.stringify(antes), 'al juntarlas, lo de tarjeta y lo de efectivo vuelven a ser suyos', { x, antes }); }
    const cta = (await q1(`select cuenta_cobro as c from payments where id = $1::bigint`, [tj.pago])).c, dice = async () => q1(`select cuenta_de_otra_persona($1, $2) as persona, cuenta_de_dueno_anterior($1, $2) as banco, operacion_de_dueno_anterior($1, $3::bigint) as op, operacion_de_banco_anterior($1, $3::bigint) as opb`, [B, cta, tj.id]);
    { const x = await dice(); ok(x.persona === false && x.op === false && x.banco === true && x.opb === true, 'su cuenta de cobro de antes: la persona es la misma, el banco no', x); }

    console.log('La semana de Cobros es la de su banco de hoy');
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}dos`]); const nu = await vende(), PAN = K.L('reparto-paga');
    for (const [o, c] of [[tj, 300], [nu, 200]]) await K.mueve(o.id, `insert into business_trip_ledger (operation_id, business_id, city_id, kind, amount_cents, idem_key) values ($1::bigint, $2, 'hzl', 'cover', $3, $4)`, [B, c, `dqe-${o.id}`]);
    { const p = await COB.cobrosPanel(B, DOS), v = await PAN.viajesDeLaSemana(B), pg = await q1(`select amount_cents as a, fee_cents as f, cuenta_cobro as c from payments where id = $1::bigint`, [nu.pago]);
      ok(pg.c !== cta && p.semana.n === 1 && p.semana.cobrado === pg.a, 'solo lo cobrado con la cuenta de hoy', { s: p.semana, pg }); ok(v.n === 1 && v.cubierto === 200 && p.semana.neto === pg.a - pg.f - 200, 'y se le restan solo los viajes de esos pedidos', { v, neto: p.semana.neto, pg }); ok(p.cobros.length === 2, 'en la lista de cobros están los dos: son suyos', p.cobros.length); ok((await VH.vendidoHoy(B)).n === 3, 'y en «Vendido hoy», todo');
      await K.mueve(tj.pago, `update payments set captured_at = captured_at - interval '7 days' where id = $1::bigint`); await K.mueve(tj.id, `update business_trip_ledger set created_at = created_at - interval '7 days', amount_cents = 9000 where operation_id = $1::bigint`); ok((await COB.arrastreDeViajes(B)) === 0, 'lo que quedó a deber la cuenta de antes no se arrastra a la de hoy'); }
    await pasa(NU); { const x = await dice(); ok(x.persona && x.banco && x.op && x.opb, 'para otra persona, las dos cosas son de antes', x); } await pasa(null); { const x = await dice(); ok(x.persona && x.banco, 'sin dueño, tampoco es de nadie más', x); } await pasa(DOS);

    console.log('Avisos');
    const n = async (u) => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid`, [u])).n, viva = await persona('Viva'), ida = await persona('Ida'), tpl = (await q1(`select key as k from notif_templates where key = 'biz_banco_abierto'`)).k;
    await q(`update users set delete_at = now() - interval '1 minute' where id = $1::uuid`, [ida]); await PUR.purgarCuenta(ida); const i0 = await n(ida);
    ok((await AV.avisar(viva, tpl, { negocio: 'Prueba' })) === true && (await n(viva)) === 1, 'a quien está le llega'); const r = await AV.avisar(ida, tpl, { negocio: 'Prueba' }); ok((await n(ida)) === i0, 'a una cuenta borrada no se le deja', await n(ida)); ok(r === true, 'y no queda pendiente de repetir', r);
    await AV.avisarMuchos([ida, viva], 'evp_cancelado', { es: { evento: 'Prueba' }, en: { evento: 'Prueba' } }); ok((await n(ida)) === i0 && (await n(viva)) === 2, 'tampoco cuando va para varias personas', { ida: await n(ida), viva: await n(viva) });
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  await K.fin(fallas); console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
