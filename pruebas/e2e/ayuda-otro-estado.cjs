// Comida · La ayuda fuera de Pensilvania (DG): un local en Honolulu, con otra hora y otro impuesto. El monto de cada plato, el plazo para reclamar, el cierre del día y pasar a recoger salen de su ciudad.
// Archivos REALES contra la base, con el rol de la app y la pasarela simulada. Uso: node pruebas/e2e/ayuda-otro-estado.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const FL = ['comida.ayuda_por_plato', 'comida.devolver_al_momento', 'comida.pasar_a_recoger', 'comida.cierre'], K = await require('../lib/comida-local.cjs')('ayhnl', 'Cocina en Honolulu', FL), { B, DU, q, q1, persona, crypto } = K;
  K.S['apps/web/lib/pagos/pasarela.ts'] = K.L('pagos/pasarela');
  const AY = K.L('ayuda'), AP = K.L('ayuda-platos'), AM = K.L('ayuda-momento'), PR = K.L('pasar-a-recoger'), PED = K.L('pedidos'), COB = K.L('cobros'), CI = K.L('cierre-dia');
  const Z = `zhi-${crypto.randomBytes(3).toString('hex')}`, TZ = 'Pacific/Honolulu', NY = 'America/New_York', TASA = 0.0471;
  try {
    await q(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(c) || jsonb_build_object('id', $1::text, 'name', 'Honolulu', 'state', 'HI', 'timezone', $2::text, 'tax_rate', $3::numeric, 'status', 'on'))).* from cities c where c.id = 'hzl'`, [Z, TZ, TASA]);
    await q(`insert into tax_class_rules (city_id, tax_class, rate_pct, effective_from, reason, source) values ($1, 'comida_preparada', $2, now() - interval '1 day', 'Prueba: otra ciudad', 'https://tax.hawaii.gov')`, [Z, TASA * 100]);
    await K.mueve(B, `update businesses set city_id = '${Z}', owner_user_id = '${DU}' where id = $1`);
    await q(`delete from stripe_accounts where business_id = $1`, [B]); await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true) on conflict do nothing`, [B, `acct_sim_${B}`]);
    for (const f of FL) await K.flag(f, [Z]);
    const regla = (await K.L('margenes').reglaCargos(K.L('db').db(), Z)).regla, ana = await persona('Ana'), taco = await K.plato('Taco', 'Taco', 500), P = await K.plato('Pollo', 'Chicken', 1999);
    const pide = async (L, o = {}) => { const r = await K.pide(ana, L, { regla, ...o }); if (!r.ok) throw new Error(JSON.stringify(r)); return { num: r.numero, ...(await q(`update payments set card_fingerprint = $2 where operation_id = (select id from operations where number = $1)`, [r.numero, `fp${ana.replace(/-/g, '')}`]) && await q1(`select id::text, city_id as city, subtotal_cents as sub, tax_cents as tax, total_cents as total, service_fee_cents + small_order_fee_cents as car from operations where number = $1`, [r.numero])) }; };
    const entrega = async (o) => { const a = await PED.cambiarPaso(B, o.num, 'aceptar', DU); if (!a.ok) throw new Error(JSON.stringify(a.msg)); await COB.cobrarOperacion(o.id); await K.mueve(o.id, `update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`); };

    console.log('El impuesto de allá');
    const o = await pide([{ item: taco, ch: {}, q: 2 }, { item: P, ch: {}, q: 1 }]); await entrega(o);
    ok(o.city === Z && o.tax === Math.round(o.sub * TASA), 'el pedido cobra la tasa de su ciudad', o);
    const V = await AP.platosParaAyuda(ana, o.num), suma = V.platos.reduce((a, x) => a + x.montos.at(-1), 0), uno = V.platos.find((x) => x.montos.length === 2).montos[0];
    ok(suma === o.sub + o.tax && uno > 500 && uno <= Math.ceil(500 * (1 + TASA)), 'cada plato vale lo que se pagó por él, con ese impuesto, y suman lo cobrado', { V, suma, o });
    const l = (await q1(`select id::text from operation_lines where operation_id = $1::bigint and qty = 2`, [o.id])).id, foto = crypto.randomUUID();
    await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256) values ($1::uuid, 'user', $2::text, '/api/medios/privada/' || $1::text, $2::uuid, 'visible', true, $3)`, [foto, ana, crypto.randomBytes(32).toString('hex')]);
    const r = await AY.pedirAyuda(ana, o.num, { reason: '', platos: [{ linea: l, q: 1, que: 'no_llego', foto }] }), pg = await q1(`select refunded_cents as n from payments where operation_id = $1::bigint and kind = 'full'`, [o.id]);
    ok(r.ok && r.alMomento === true && pg.n === uno, 'al momento vuelve eso mismo, al centavo', { r, pg, uno });

    console.log('La hora de allá');
    // Un plazo que vence a las 2 AM de Nueva York es todavía el día anterior en Honolulu.
    await K.mueve(o.id, `update instant_refunds i set claim_until = ('2027-03-12 02:00'::timestamp at time zone '${NY}') from help_requests h where h.id = i.help_id and h.operation_id = $1::bigint`);
    { const d = (await q1(`select i.refund_id::text as id from instant_refunds i join help_requests h on h.id = i.help_id where h.operation_id = $1::bigint`, [o.id])).id; await new Promise((z) => setTimeout(z, 600));
      await K.mueve(d, `delete from notif_once where key like 'aym:' || $1::text || ':%'`); await q(`delete from notifications where user_id = $1::uuid and tpl = 'biz_ayuda_momento'`, [DU]); await AM.avisarAlMomento(d);
      const a = await q1(`select body from notifications where user_id = $1::uuid and tpl = 'biz_ayuda_momento'`, [DU]); ok(/11\/03\/2027/.test(a?.body ?? ''), 'el plazo para reclamar se dice con la fecha del local', a); }
    const dias = await q1(`select to_char((now() at time zone $1) - interval '4 hours', 'YYYY-MM-DD') as hoy, to_char((now() at time zone $1)::date - 2, 'YYYY-MM-DD') as d2, to_char((now() at time zone $1)::date - 3, 'YYYY-MM-DD') as d3`, [TZ]);
    ok((await CI.cierreDe(B, null)).dia === dias.hoy, 'el cierre abre en el día del local', dias);
    await K.mueve(o.id, `update operations set done_at = ($2::date + time '03:00') at time zone '${TZ}' where id = $1::bigint`, [dias.d2]);
    { const a = (await CI.cierreDe(B, dias.d3)).cierre, b = (await CI.cierreDe(B, dias.d2)).cierre; ok(a.pedidos === 1 && b.pedidos === 0 && a.impuesto === o.tax, 'lo de las 3 AM de allá (las 8 o 9 de Nueva York) es de la noche anterior', { a: a.pedidos, b: b.pedidos }); }

    console.log('Pasar a recoger');
    { const dir = (await q1(`insert into user_addresses (user_id, street, zip, city_id, geo) values ($1::uuid, '450 Alter St', '96813', $2, st_setsrid(st_makepoint(-75.9746, 40.9584), 4326)::geography) returning id::text`, [ana, Z])).id;
      const x = await pide([{ item: P, ch: {}, q: 1 }], { modo: 'delivery', direccion: dir }), v = await PR.recogerDelCliente(ana, x.num), cerca = async (h, tz) => (await q1(`select abs(extract(epoch from ((now() at time zone $2)::time - $1::time))) as s`, [h, tz])).s, dif = Number(await cerca(v.listo, TZ)), ny = Number(await cerca(v.listo, NY));
      ok(v.puede && /^\d\d:\d\d$/.test(v.listo) && Math.min(dif, 86400 - dif) < 7200 && Math.min(ny, 86400 - ny) > 10800, 'la hora en que estará listo es la del local', { v, dif, ny });
      const p = await PR.pasarARecoger(ana, x.num, { paga: v.paga }); ok(p.ok && v.paga === x.total - v.vuelve, 'y pasa, con su cuenta', { p, v }); }
    await new Promise((z) => setTimeout(z, 600));
    { const A = await q(`select tpl, title, body from notifications where user_id in ($1::uuid, $2::uuid)`, [ana, DU]); ok(A.length > 0 && !/Pensil|Pennsyl|Hazleton|\bPA\b/.test(JSON.stringify(A)), 'ningún aviso nombra otro estado', A); }
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  finally { await K.q(`update cities set status = 'off' where id = $1`, [Z]).catch(() => undefined); await K.fin(fallas); }
  console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
