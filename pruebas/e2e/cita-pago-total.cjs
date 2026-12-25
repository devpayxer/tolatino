// 23 dic (Hogar H-1b; «Tu dinero» de docs/diseno/plan/plazo-del-negocio.md) · «Pagaste en total» en una cita cerrada de Auto o de Hogar, caso por caso, con las acciones reales y contra la base:
//   lo pagado + lo que se está cobrando + lo que falta = el total final; cada cifra sale del libro (depósito, cobros, devoluciones y lo que el negocio anotó). La pantalla, el panel, el aviso de
//   entrega y Transacciones dicen lo mismo. Y decirlo no mueve dinero: el libro queda igual antes y después de mirar.
// Uso: node pruebas/e2e/cita-pago-total.cjs (base y app arriba). Escribe un ✓ por comprobación. Los negocios y las personas son de esta prueba.
const { chromium } = require('playwright'); const { randomUUID } = require('crypto'); const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs'); const { tarjeta } = require('../lib/negocio-nuevo.cjs'); const { cargar } = require('../lib/ts-servidor.cjs');
const { sql, ok, bien, accion, idDe, op, deOp, salio, aviso, B, ENT } = X;
const OUT = ENT.rec('capturas') + '/'; fs.mkdirSync(OUT, { recursive: true });
const { RECIBOS_SQL } = cargar('apps/web/lib/cita-recibo.ts'), { PERDIDO } = cargar('apps/web/lib/deposito-sobra.ts', { './db': {}, './cobros': {} }), PL = cargar('apps/web/lib/pago-local.ts');
const recibo = (num) => JSON.parse(sql(RECIBOS_SQL.replace('$1::text[]', `array['${num}']`).replace('select o.number as num, (', 'select (')) || 'null');
const L = (cents, horas = 0) => ({ urg: 'soon', t: 'Trabajo PT', why: 'Lo pide la revisión.', piezas: [{ n: 'Pieza', cents }], horas, foto: null }); // más 6 % de la pieza
const linea = (num) => sql(`select l.id from estimate_lines l join estimates e on e.id = l.estimate_id where l.operation_id = ${deOp(num)} and not l.is_extra and e.status <> 'superseded' order by l.id desc limit 1`);
const libro = (num) => sql(`select coalesce(string_agg(kind || ':' || status || ':' || amount_cents || ':' || coalesce(refunded_cents, 0), ',' order by id), '-') from payments where operation_id = ${deOp(num)}`);
const limpio = (t) => t.replace(/\s+/g, ' ').trim();

(async () => {
  const br = await chromium.launch(), errores = []; let tope = null;
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), pm = tarjeta(Ana.tel); tope = X.configurar('ayuda_tope_dia', 50); Ana.p.on('pageerror', (e) => errores.push(e.message));
    const N = { auto: X.negocio('NEG-AUTO', 'ptauto', Dora), hogar: X.negocio('NEG-HOGAR', 'pthogar', Dora) }, NOM = { auto: 'Negocio ptauto CN', hogar: 'Negocio pthogar CN' };
    for (const n of Object.values(N)) sql(`insert into delivery_settings (business_id, pay_card) values ('${n.id}', true) on conflict (business_id) do update set pay_card = true`);
    const S = { auto: { fijo: X.servicio(N.auto.id, 'fijo', 12000), gratis: X.servicio(N.auto.id, 'cotiza', 0) }, hogar: { fijo: X.servicio(N.hogar.id, 'fijo', 12000), gratis: X.servicio(N.hogar.id, 'pres', 0) } };
    const PASO = idDe('citaResponder', 'acciones-citas'), PAGO = idDe('citaPagoMarcar', 'acciones-citas'), MANDAR = idDe('estimadoMandar', 'acciones-estimado'), FINAL = idDe('finalAjustar', 'acciones-estimado'), DECIDIR = idDe('estimadoDecidir', 'cita/[num]/acciones');
    const PEDIR = idDe('ayudaCitaPedir', 'ayuda/acciones'), NEG = idDe('citaAyudaResponder', 'acciones-citas');
    await Ana.p.goto(B + '/'); await Dora.p.goto(B + `/panel/${N.auto.id}/hoy`);
    const nueva = (k, total, o = {}) => X.cita(N[k].id, Ana, k, -60, { total, paso: 'work', svc: total ? S[k].fijo : S[k].gratis, ...o, det: { k: total ? 'fijo' : k === 'auto' ? 'cotiza' : 'pres', ...(o.det ?? {}) } });
    const paso = async (k, num, p, cierre) => bien(await accion(Dora.p, PASO, [N[k].id, num, p, null, cierre ?? null]), p);
    const cerrar = async (k, num, pago) => { if (op(num, 'status_detail') !== 'ready') await paso(k, num, 'listo'); await paso(k, num, 'entregado', pago ? { pago } : null); };
    const aprobar = async (k, num, l, tarj = null) => { bien(await accion(Dora.p, MANDAR, [N[k].id, num, [l]]), 'mandar'); bien(await accion(Ana.p, DECIDIR, [num, [linea(num)], tarj]), 'aprobar'); };
    const rebaja = async (k, num, m) => { bien(await accion(Ana.p, PEDIR, [num, { reason: 'medias', wants: 'rev', body: 'Dejaron el trabajo a la mitad y se fueron.', amount: String(m), fotos: [] }]), 'pedir'); bien(await accion(Dora.p, NEG, [N[k].id, num, 'ok', 'Tienes razón, disculpa.', String(m), randomUUID()]), 'aceptar'); };
    /* Lo que dice cada sitio de una cita cerrada. */
    const dice = async (nom, k, num, [pagado, falta, camino], es, en, { suma = true, mas = '' } = {}) => {
      const antes = libro(num), r = recibo(num), total = Number(op(num, 'total_cents'));
      ok(r.pagado === pagado && r.porPagar === falta && r.enCamino === camino, `${nom}: pagó ${pagado / 100}, falta ${falta / 100}, se cobra ${camino / 100} (${JSON.stringify(r)})`);
      if (suma) ok(r.pagado + r.porPagar + r.enCamino === total, `${nom}: la suma da el total final, $${total / 100}`);
      const [dep, tar, dev] = sql(`select coalesce(sum(amount_cents) filter (where kind = 'deposit' and status in ('captured', 'partially_refunded', 'refunded')), 0) || '|' || coalesce(sum(amount_cents) filter (where kind <> 'deposit' and status in ('captured', 'partially_refunded', 'refunded')), 0) || '|' || coalesce(sum(refunded_cents), 0) from payments where operation_id = ${deOp(num)}`).split('|').map(Number);
      ok(r.deposito === dep && r.tarjeta === tar && r.volvio === dev && salio(num).endsWith(`|${dev}`), `${nom}: sale del libro y de la pasarela (depósito ${dep}, tarjeta ${tar}, devuelto ${dev})`);
      const como = op(num, `coalesce(local_paid, '')`) || null, tx = (e) => PL.reciboCitaTxt(e, r, como, NOM[k]);
      ok(tx(true) === es && tx(false) === en, `${nom}: «${tx(true)}» / «${tx(false)}»`);
      await Ana.p.goto(B + `/cita/${num}`); const b = Ana.p.locator('[data-screen-label="Cita · lo que pagaste"]').filter({ visible: true });
      if (pagado || falta || mas) { await b.first().waitFor({ timeout: 20000 }); const t = limpio(await b.first().innerText()), $ = (c) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 })}`;
        ok(t.includes(`PAGASTE EN TOTAL ${$(pagado)}`) && t.includes('POR PAGAR') === (falta > 0) && (!falta || t.includes(`POR PAGAR ${$(falta)}`)), `${nom}: la pantalla lo dice (${t})`); }
      ok(libro(num) === antes, `${nom}: mirarlo no mueve dinero`); return limpio(await Ana.p.locator('body').innerText());
    };

    ok(RECIBOS_SQL.split(PERDIDO).length === 3, 'lo perdido en una disputa se resta igual que al devolver lo que sobra');
    console.log('1 · Sin depósito');
    const a1 = nueva('auto', 12000); await cerrar('auto', a1, 'cash');
    await dice('en efectivo', 'auto', a1, [12000, 0, 0], `$120 en persona, en efectivo, según ${NOM.auto}. No queda nada por pagar.`, `$120 in person, cash, according to ${NOM.auto}. Nothing left to pay.`);
    ok(/pagaste \$120 en persona/.test(aviso(a1, 'cita_entregada')), `el aviso no pide pagar otra vez («${aviso(a1, 'cita_entregada')}»)`);
    const a2 = nueva('auto', 12000); await cerrar('auto', a2);
    await dice('sin anotar', 'auto', a2, [0, 12000, 0], `${NOM.auto} todavía no anotó cómo pagaste.`, `${NOM.auto} has not noted how you paid yet.`);
    ok(/le pagas al negocio en persona/.test(aviso(a2, 'cita_entregada')), 'y el aviso sí dice que se paga en el negocio');

    console.log('2 · Con depósito');
    const h1 = nueva('hogar', 12000, { dep: 5000 }); await cerrar('hogar', h1, 'card');
    await dice('depósito y lo demás en persona', 'hogar', h1, [12000, 0, 0], `$50 de depósito y $70 en persona, con tarjeta, según ${NOM.hogar}. No queda nada por pagar.`, `$50 deposit and $70 in person, by card, according to ${NOM.hogar}. Nothing left to pay.`);
    const h2 = nueva('hogar', 12000, { dep: 5000 }); await cerrar('hogar', h2, 'unpaid');
    await dice('todavía no le pagó', 'hogar', h2, [5000, 7000, 0], `$50 de depósito. Según ${NOM.hogar}, faltan $70.`, `$50 deposit. According to ${NOM.hogar}, $70 is still owed.`);
    bien(await accion(Dora.p, PAGO, [N.hogar.id, h2, 'cash']), 'marcar'); ok(recibo(h2).pagado === 12000 && recibo(h2).porPagar === 0, 'y cuando el negocio anota que le pagó, el total sube a $120');
    const a3 = nueva('auto', 5000, { dep: 5000 }); await cerrar('auto', a3);
    await dice('el depósito es el total', 'auto', a3, [5000, 0, 0], 'Tu depósito cubrió todo.', 'Your deposit covered everything.');
    ok(/tu depósito cubrió todo/.test(aviso(a3, 'cita_entregada')) && !/lo pagas/.test(aviso(a3, 'cita_entregada')), `el aviso no dice que se paga en el negocio («${aviso(a3, 'cita_entregada')}»)`);

    console.log('3 · Depósito de $50 y total de $31.80');
    let caso = null;
    for (const k of ['auto', 'hogar']) {
      const n = nueva(k, 0, { dep: 5000, paso: 'in' }); await aprobar(k, n, L(3000)); await cerrar(k, n); if (k === 'hogar') caso = n;
      const t = await dice(k, k, n, [3180, 0, 0], 'De tu depósito de $50, volvieron $18.20 a tu tarjeta. No queda nada por pagar.', 'Of your $50 deposit, $18.20 went back to your card. Nothing left to pay.');
      ok(salio(n) === '1|1820' && !/COBRADO/.test(t) && !/SE PAGA AL NEGOCIO/.test(t), `${k}: vuelven $18.20, una vez, y ya no se lee «Cobrado»`);
      if (k === 'auto') ok(/tu depósito cubrió todo y vuelven \$18\.20 a tu tarjeta/.test(aviso(n, 'cita_entregada')), `el aviso lo dice («${aviso(n, 'cita_entregada')}»)`);
    }
    const b = Ana.p.locator('[data-screen-label="Cita · lo que pagaste"]').filter({ visible: true }).first(); await b.evaluate((x) => x.scrollIntoView({ block: 'center' })); await Ana.p.waitForTimeout(400); await Ana.p.screenshot({ path: OUT + 'pago-total-telefono.png' });
    const pc = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await X.entrar(pc, Ana.tel); await pc.goto(B + `/cita/${caso}`); const b2 = pc.locator('[data-screen-label="Cita · lo que pagaste"]').filter({ visible: true }).first(); await b2.waitFor({ timeout: 20000 });
    ok(/PAGASTE EN TOTAL \$31\.80 De tu depósito de \$50, volvieron \$18\.20 a tu tarjeta\./.test(limpio(await b2.innerText())), 'en computadora, lo mismo'); await b2.evaluate((x) => x.scrollIntoView({ block: 'center' })); await pc.waitForTimeout(400); await pc.screenshot({ path: OUT + 'pago-total-computadora.png' });
    await Dora.p.goto(B + `/panel/${N.hogar.id}/hoy?det=cita:${caso}`); await Dora.p.getByText('PAGÓ EN TOTAL').filter({ visible: true }).first().waitFor({ timeout: 20000 }); ok(/PAGÓ EN TOTAL \$31\.80/.test(limpio(await Dora.p.locator('body').innerText())), 'el panel dice lo mismo');
    // AUT-83 · «Vendido hoy» también en un negocio de citas (las únicas de hoy son las de esta prueba: su negocio es propio).
    await Dora.p.goto(B + `/panel/${N.hogar.id}/hoy`); await Dora.p.getByText('VENDIDO HOY').filter({ visible: true }).first().waitFor({ timeout: 20000 }); ok(Number((limpio(await Dora.p.locator('body').innerText()).match(/VENDIDO HOY \$(\d+)/) ?? [])[1]) >= 31, 'y «Vendido hoy» ya cuenta lo cobrado en citas');
    const S1 = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await X.entrar(S1, '5705550199'); await S1.goto(B + `/admin/transacciones?q=${caso}`); await S1.getByText(/pagó en total \$31\.80/).first().waitFor({ timeout: 20000 }); ok(true, 'y Transacciones también');
    // Si la devolución todavía no salió, se dice que vuelve.
    const pf = nueva('hogar', 0, { dep: 5000, paso: 'in' }); await aprobar('hogar', pf, L(3000)); await paso('hogar', pf, 'listo'); sql(`insert into refunds (payment_id, amount_cents, status, idem_key, initiated_by, reason, sent_at, last_sent_at, created_at) select id, 500, 'pending', 'prueba-pt-' || id, 'admin', 'prueba', now() + interval '1 hour', now() + interval '1 hour', now() + interval '1 hour' from payments where operation_id = ${deOp(pf)}`); await paso('hogar', pf, 'entregado');
    ok(recibo(pf).pagado === 3180 && recibo(pf).volvio === 0 && recibo(pf).porVolver === 1820 && /vuelven \$18\.20 a tu tarjeta/.test(PL.reciboCitaTxt(true, recibo(pf), null, 'X')), `con una devolución en camino dice «vuelven», y el total ya es $31.80 (${JSON.stringify(recibo(pf))})`); sql(`delete from refunds where idem_key like 'prueba-pt-%' and payment_id in (select id from payments where operation_id = ${deOp(pf)})`);

    console.log('4 · Con una rebaja de la Ayuda');
    const r1 = nueva('hogar', 12000, { dep: 5000 }); await rebaja('hogar', r1, 20); await cerrar('hogar', r1, 'cash');
    const t1 = await dice('rebaja de $20 en $120', 'hogar', r1, [10000, 0, 0], `$50 de depósito y $50 en persona, en efectivo, según ${NOM.hogar}. No queda nada por pagar.`, `$50 deposit and $50 in person, cash, according to ${NOM.hogar}. Nothing left to pay.`); ok(/Rebaja acordada/i.test(t1), 'la rebaja tiene su línea');
    const r2 = nueva('hogar', 6000, { dep: 5000 }); await rebaja('hogar', r2, 20); await cerrar('hogar', r2);
    await dice('rebaja de $20 en $60', 'hogar', r2, [4000, 0, 0], 'De tu depósito de $50, volvieron $10 a tu tarjeta. No queda nada por pagar.', 'Of your $50 deposit, $10 went back to your card. Nothing left to pay.');

    console.log('5 · Con la tarjeta retenida');
    const conTarjeta = async (k) => { const n = nueva(k, 0, { dep: 5000, paso: 'in' }); await aprobar(k, n, L(23585), pm); bien(await accion(Dora.p, FINAL, [N[k].id, n, { [linea(n)]: 23000 }]), 'lo final'); await cerrar(k, n); return n; };
    const c1 = await conTarjeta('auto'); const t2 = await dice('$200 retenidos, final $180', 'auto', c1, [23000, 0, 0], '$50 de depósito y $180 a tu tarjeta. No queda nada por pagar.', '$50 deposit and $180 to your card. Nothing left to pay.'); ok(/Se liberaron \$20\./.test(t2), 'y dice que se liberaron $20');
    ok(/se cobró \$180 a tu tarjeta/.test(aviso(c1, 'cita_entregada')), 'el aviso dice lo que se cobró');
    const c2 = await conTarjeta('hogar'); // el cobro no entró todavía: la fila vuelve a como queda cuando la pasarela falla
    const pone = (q) => sql(`update payments set ${q} where kind = 'estimate' and operation_id = ${deOp(c2)}`); pone(`status = 'held', amount_cents = held_cents, captured_at = null, failure_code = 'processing_error'`);
    ok(recibo(c2).pagado === 5000 && recibo(c2).enCamino === 18000 && recibo(c2).porPagar === 0 && PL.reciboCitaTxt(true, recibo(c2), null, 'X') === '$50 de depósito. Se están cobrando $180 a tu tarjeta.' && PL.reciboCitaTxt(false, recibo(c2), null, 'X') === '$50 deposit. $180 is being charged to your card.', 'el cobro no entró todavía: se está cobrando, y no dice que no queda nada por pagar');
    pone(`status = 'released', released_at = now(), failure_code = 'canceled'`);
    ok(recibo(c2).pagado === 5000 && recibo(c2).enCamino === 0 && recibo(c2).porPagar === 18000 && recibo(c2).noCobrado === 18000, `la retención se perdió: no se está cobrando nada (${JSON.stringify(recibo(c2))})`);
    ok(PL.reciboCitaTxt(true, recibo(c2), null, 'X') === '$50 de depósito. No se pudo cobrar $180 a tu tarjeta.' && PL.reciboCitaTxt(false, recibo(c2), null, 'X') === '$50 deposit. $180 could not be charged to your card.', 'y así se dice');

    console.log('6 · Plan, y nadie en casa');
    const p1 = nueva('hogar', 0, { paso: 'work', det: { plan: { id: 1 } } }); await cerrar('hogar', p1);
    const t3 = await dice('visita de un plan', 'hogar', p1, [0, 0, 0], 'Esta visita va incluida en tu plan.', 'This visit is included in your plan.'); ok(/Esta visita va incluida en tu plan/.test(t3) && !/La visita es gratis/.test(t3), 'la pantalla no dice «La visita es gratis»');
    const n1 = nueva('hogar', 12000, { dep: 5000, paso: 'road' }); sql(`update operations set scheduled_at = now() - interval '40 minutes' where number = '${n1}'`); await paso('hogar', n1, 'llegue'); sql(`set session_replication_role = replica; update operation_events set at = at - interval '15 minutes' where kind = 'arrived' and operation_id = (select id from operations where number = '${n1}')`); await paso('hogar', n1, 'nadie'); ok(recibo(n1) === null && salio(n1) === '0|0', '«No había nadie»: sin esta cuenta; se queda como estaba');
    ok(!errores.length, 'sin errores en la pantalla ' + errores.join(' | ')); console.log('OK');
  } finally { tope?.(); X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e.message ?? e); process.exit(1); });
