// 23 dic (Fiestas · FI-1a; Seguridad · S-62) · Al cancelar, la persona pierde como mucho lo que la hoja le dijo, con la hoja abierta de verdad:
//   1. La hoja dice «es gratis» y el negocio confirma mientras: no se cancela, se ve lo que cuesta ahora, y solo entonces se decide.   2. Con el plazo pasado y el depósito solo retenido, que se cobra mientras.
//   3. Sin decir lo que vio, con menos o con otra cosa que un monto: no; con más: vale y se pierde lo menor.   4. A la vez.   5. Lo que se pierde es lo que queda, no el depósito entero.
const { chromium } = require('playwright');
const X = require('../lib/citas-negocio-base.cjs');
const { tarjeta } = require('../lib/negocio-nuevo.cjs');
const { sql, ok, bien, accion, idDe, op, pago, salio, B, ENT } = X, CAP = ENT.S + '/cap/';

(async () => {
  const br = await chromium.launch(), hechas = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), c = Ana.p, d = Dora.p, pm = tarjeta(Ana.tel); c.setDefaultTimeout(12000);
    const n = X.negocio('NEG-FIESTA', 'zfcancela', Dora).id, svc = X.servicio(n, 'fijo', 90000);
    sql(`insert into fiesta_settings (business_id, deposit_cents, events_per_day) values ('${n}', 20000, 9) on conflict (business_id) do update set deposit_cents = 20000, events_per_day = 9`);
    const PEDIR = idDe('pedirFechaAccion', 'fiesta/acciones'), CX = idDe('fiestaAccion', 'fiesta/[num]/acciones'), RESP = idDe('fiestaResponder', 'acciones-fiesta');
    await d.goto(B + `/panel/${n}/hoy`); await c.goto(B + '/');
    const dia = (k) => sql(`select ((now() at time zone '${X.TZ}')::date + ${k})::text`), est = (f) => op(f, "status || '|' || coalesce(details->>'perdio', '')"), confirma = async (f) => bien(await accion(d, RESP, [n, f, 'confirmar']), 'confirmar');
    const pide = async () => { const r = bien(await accion(c, PEDIR, [n, { svc, day: dia(5), m: 1080, e: 'quince', g: 40, visto: { total: 90000, deposito: 20000 }, vistoCancel: 30, pm, clave: require('crypto').randomUUID() }]), 'pedir'); hechas.push(r.numero); return r.numero; };
    const hasta = async (f, q) => { for (let i = 0; i < 60; i++) { if (pago(f) === q) return true; await new Promise((z) => setTimeout(z, 250)); } return false; };
    const abre = async (f, dice) => { await c.goto(B + `/fiesta/${f}`); await c.getByRole('button', { name: /Cancelar/ }).first().click(); await c.getByRole('dialog', { name: 'Cancelar' }).getByText(dice).waitFor(); }, si = () => c.getByRole('button', { name: 'Sí, cancelar' }).click();
    const cx = (f, v) => accion(c, CX, [f, 'cancelar', ...(v === undefined ? [] : [v])]);
    let f, r;

    console.log('1 · Confirman con la hoja abierta');
    for (const [nom, vp] of [['m', { width: 393, height: 852 }], ['d', { width: 1360, height: 900 }]]) {
      await c.setViewportSize(vp); f = await pide(); await abre(f, /Aún no confirman: es gratis/); await confirma(f); ok(await hasta(f, 'captured|0'), `${nom}: confirmada y cobrada con la hoja abierta`);
      await si(); await c.getByText(/Cancelar ahora cuesta \$200\.00\. Todavía no se canceló nada/).waitFor(); ok(est(f) === 'confirmed|' && salio(f) === '0|0', `${nom}: no se cancela y dice lo que cuesta`); await c.waitForTimeout(700); await c.screenshot({ path: CAP + `fi1a-cancelar-${nom}.png` });
      await c.getByRole('button', { name: /Cancelar/ }).first().click(); await c.getByRole('dialog', { name: 'Cancelar' }).getByText(/el depósito de \$200 se queda con/).waitFor(); await si(); await c.getByText('Cancelaste la fecha').first().waitFor(); ok(est(f) === 'cancelled|true' && pago(f) === 'captured|0', `${nom}: sabiéndolo, sí`);
    }

    console.log('2 · Pasado el plazo, retenido y cobrado mientras');
    f = await pide(); await confirma(f); await hasta(f, 'captured|0'); sql(`update operations set pay_status = 'held' where number = '${f}'; update payments set status = 'held' where operation_id = ${X.deOp(f)}`);
    await abre(f, /Pedimos que se suelte la retención/); sql(`update operations set pay_status = 'captured' where number = '${f}'; update payments set status = 'captured' where operation_id = ${X.deOp(f)}`);
    await si(); await c.getByText(/Cancelar ahora cuesta \$200\.00/).waitFor(); ok(est(f) === 'confirmed|' && pago(f) === 'captured|0', 'la hoja decía que se soltaba y ya se cobró: no se cancela');

    console.log('3 · Lo que manda la pantalla');
    for (const v of [undefined, 0, 19999, '20000', null, -1, 20000.5]) { r = await cx(f, v); if (r?.ok !== false || est(f) !== 'confirmed|') throw new Error(`ASSERT ${v}: ${JSON.stringify(r)}`); } ok(true, 'nada, menos, un texto o algo que no es un monto: no');
    bien(await cx(f, 20000), 'cancelar'); r = await cx(f, 0); ok(r?.ok === false && !/cuesta/.test(X.msg(r)), 'el segundo toque dice que ya cambió, no un costo');
    f = await pide(); bien(await cx(f, 20000), 'cancelar'); ok(est(f) === 'cancelled|false' && await hasta(f, 'released|0'), 'vio $200 y ahora es gratis: se suelta todo');

    console.log('4 · A la vez');
    for (let i = 0; i < 3; i++) { f = await pide(); const [a, b] = await Promise.all([cx(f, 0), accion(d, RESP, [n, f, 'confirmar'])]); const todo = a?.ok ? await hasta(f, b?.ok ? 'refunded|20000' : 'released|0') || pago(f) === 'released|0' : b?.ok && est(f) === 'confirmed|'; ok(todo, `cancela viendo «gratis» y confirman: ${a?.ok ? `canceló y no perdió nada${b?.ok ? ' (ya habían confirmado)' : ''}` : 'ganó confirmar, sigue en pie'}`); if (!a?.ok) { await hasta(f, 'captured|0'); bien(await cx(f, 20000), 'cancelar'); } }

    console.log('5 · Lo que queda');
    f = await pide(); await confirma(f); await hasta(f, 'captured|0'); sql(`update payments set refunded_cents = 5000, status = 'partially_refunded' where operation_id = ${X.deOp(f)}; update operations set pay_status = 'partially_refunded' where number = '${f}'`);
    r = await cx(f, 14999); ok(r?.ok === false && /\$150\.00/.test(X.msg(r)), 'ya le habían devuelto $50: cuesta $150, no $200'); await abre(f, /lo que queda del depósito \(\$150\)/); await si(); await c.getByText('Cancelaste la fecha').first().waitFor(); ok(est(f) === 'cancelled|true', 'y la hoja dice y manda lo mismo');
  } finally {
    if (hechas.length) { const L = hechas.map((x) => `'${x}'`).join(','); sql(`update party_days set removed_at = now() where removed_at is null and operation_id in (select id from operations where number in (${L})); update operations set status = 'cancelled' where number in (${L}) and status in ('pending', 'change_proposed', 'confirmed')`); }
    X.limpiar(); await br.close();
  }
  console.log('✓ fi1a-cancelar');
})().catch((e) => { console.error(e); process.exit(1); });
