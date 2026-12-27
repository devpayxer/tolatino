// 25 dic (Equipo E-4) · La marca de quien ya salió del equipo no cuenta. El fallo real: en un taller, la única persona marcada en un servicio salió con el trabajo aprobado y el dinero retenido; la cita quedó
// «por asignar», nadie la podía tomar y el panel solo dejaba «Escribirle». Aquí, por la PANTALLA del teléfono y con el dinero del simulador (depósito de $20 cobrado y $69 retenidos por lo aprobado):
//   1. El dueño, que no recibe citas ni está marcado, sale en la lista, la toma, la termina, la entrega y se cobra lo aprobado.
//   2. El dueño la cancela: vuelve el depósito y se suelta lo retenido, una sola vez. Quien no es dueño no puede, tampoco con el permiso de Cobros.
//   3. Otra persona que recibe citas y no está marcada la puede tomar; con alguien marcado que sigue en el equipo, solo la gente marcada (y el dueño).
//   4. Sin empezar: también la toma quien recibe citas; y el dueño que no recibe citas no sale. En Salud, sin licencia, nadie; lo cobrado por una silla solo se cancela.
//   5. Una terminada no se cancela.
// Datos propios, vale dos veces seguidas. Uso: node pruebas/e2e/equipo-marca-ida.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, est, pago, deOp, B } = X;
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), Leo = await X.persona(br, 'Leo'), Paz = await X.persona(br, 'Paz');
    for (const u of [Dora, Leo, Paz]) u.p.on('pageerror', (e) => errores.push(e.message));
    const N = X.negocio('NEG-AUTO', 'marca', Dora), panel = (num) => `${B}/panel/${N.id}/hoy?det=cita:${num}`;
    sql(`update business_members set takes_bookings = false where id = '${N.dueno}'`);
    const svc = X.servicio(N.id, 'diag', 8900), leo = X.miembro(N.id, 'Leo Cruz', { uid: Leo.id, acc: 'ord' }); X.hace(svc, leo);
    const paz = X.miembro(N.id, 'Paz Ruiz', { uid: Paz.id, acc: 'ord' }); sql(`update business_members set takes_bookings = false, panel_access = '{ord,pay}' where id = '${paz}'`);
    // Un trabajo aprobado: $89 (se descuenta la revisión), $20 de depósito cobrados y $69 retenidos.
    const trabajo = (con = leo, o = {}) => {
      const num = X.cita(N.id, Ana, 'auto', -90, { con, svc, paso: 'work', dep: 2000, ...o }), id = sql(`select ${deOp(num)}`).trim(), pi = `pi_sim_est_${id}`;
      sql(`with e as (insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) values (${id}, 'hzl', 1, 'answered', 0, 0, 0, 8900, 8900, now()) returning id, operation_id)
        insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts_cents, labor_hours, decision, decided_at) select id, operation_id, 1, 'now', '{"es":"Cambiar la manguera","en":"Replace the hose"}', '{"es":"Está rota","en":"It is broken"}', 8900, 0, 'ok', now() from e`);
      sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('${pi}', 6900, 'acct_sim_${N.id}', 'requires_capture', 0, 'pm_sim_visa_4242')`);
      sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, payment_method, simulated) select id, user_id, business_id, city_id, 'estimate', 'card', '${pi}', 6900, 6900, 0, 'held', 'visa', '4242', now(), 'pm_sim_visa_4242', true from operations where id = ${id}`);
      return num;
    };
    const estimado = (num) => sql(`select status || '|' || amount_cents from payments where kind = 'estimate' and operation_id = ${deOp(num)}`).trim();
    const intento = (num) => sql(`select status || '|' || captured_cents from sim_intents where id = 'pi_sim_est_' || ${deOp(num)}`).trim();
    const quien = (num) => sql(`select coalesce(member_id::text, '') from operations where number = '${num}'`).trim();
    const ir = async (u, num) => { await u.p.goto(panel(num)); await u.p.waitForLoadState('networkidle').catch(() => undefined); };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const foto = async (p, k) => { if (FOTOS) { await p.waitForTimeout(400); await p.screenshot({ path: `${FOTOS}/${k}.png`, fullPage: true }); } };
    const boton = (p, re) => p.getByRole('button', { name: re }).last();
    const toca = async (p, re) => { await boton(p, re).waitFor({ timeout: 20000 }); await boton(p, re).click(); };
    const hasta = async (f, seg = 20) => { for (let i = 0; i < seg * 2; i++) { if (f()) return true; await new Promise((r) => setTimeout(r, 500)); } return false; };
    const act = (k) => X.idDe(k, 'acciones-citas'), A = { dar: act('citaAsignar'), lista: act('citaParaAsignar'), cx: act('citaCancelar'), paso: act('citaResponder') };
    const van = async (num) => { await ir(Dora, num); const r = await X.accion(Dora.p, A.lista, [N.id, num]); return { no: r?.no?.es ?? null, L: (r?.L ?? []).map((p) => p.nombre).sort().join(',') }; };

    console.log('1 · Leo, la única persona marcada, sale; la dueña la termina y se cobra');
    const t1 = trabajo(), t2 = trabajo(), t3 = trabajo(), t5 = trabajo(), s1 = X.cita(N.id, Ana, 'auto', { d: 3, h: 11 }, { con: leo, svc });
    await Leo.p.goto(`${B}/panel/${N.id}/hoy`); let r = await X.accion(Leo.p, X.idDe('equipoSalir', 'acciones-equipo'), [N.id]);
    ok(r?.ok === true && sql(`select status from business_members where id = '${leo}'`).trim() === 'removed' && quien(t1) === '' && est(t1) === 'confirmed|work|', 'Leo salió de verdad y el trabajo quedó por asignar', [r, est(t1)]);
    ok(sql(`select count(*) from staff_services where item_id = ${svc}`).trim() === '1', 'su marca sigue escrita (es lo que trababa la cita)');
    await ir(Dora, t1); let t = await texto(Dora.p);
    ok(/el trabajo ya empezó/.test(t) && await boton(Dora.p, /Cancelar cita/).isVisible(), 'la pantalla dice qué pasa y ofrece asignarla o cancelarla', t.slice(0, 500)); await foto(Dora.p, 'por-asignar');
    await toca(Dora.p, /Asignar a alguien/); await Dora.p.getByText('¿QUIÉN LA ATIENDE?').waitFor({ timeout: 20000 }); await foto(Dora.p, 'quien-la-atiende');
    await toca(Dora.p, /^\W*D?\s*Dora Peña/);
    ok(await hasta(() => quien(t1) === N.dueno), 'la dueña la toma, aunque no recibe citas ni está marcada');
    await ir(Dora, t1); await toca(Dora.p, /Listo para recoger/); ok(await hasta(() => est(t1).startsWith('confirmed|ready')), 'la termina', est(t1));
    await ir(Dora, t1); r = await X.accion(Dora.p, A.paso, [N.id, t1, 'entregado']);
    ok(r?.ok === true && await hasta(() => estimado(t1).startsWith('captured')), 'la entrega y se cobra', [r, estimado(t1)]);
    ok(intento(t1) === 'succeeded|6900' && pago(t1).trim() === 'captured|0', 'de la tarjeta salen los $69 aprobados y el depósito se queda: nada más', [intento(t1), pago(t1)]);
    r = await X.accion(Dora.p, A.cx, [N.id, t1, 'Ya no podemos']); ok(r?.ok === false && X.salio(t1).trim() === '0|0', 'una terminada no se cancela', r);

    console.log('2 · O la cancela, y vuelve todo');
    await ir(Paz, t2); r = await X.accion(Paz.p, A.cx, [N.id, t2, 'Ya no podemos']); ok(r?.ok === false && est(t2) === 'confirmed|work|', 'quien no es dueño no la cancela, tampoco con el permiso de Cobros', r);
    await ir(Dora, t2); await toca(Dora.p, /Cancelar cita/); t = await texto(Dora.p);
    ok(/devolución de \$20/.test(t) && /retención de \$69/.test(t), 'antes de cancelar dice cuánto vuelve y cuánto se suelta', t.slice(0, 900)); await foto(Dora.p, 'cancelar');
    await Dora.p.locator('textarea').last().fill('El mecánico ya no trabaja aquí'); await toca(Dora.p, /Sí, cancelar la cita/);
    ok(await hasta(() => est(t2).startsWith('cancelled')), 'cancelada', est(t2));
    ok(await hasta(() => pago(t2).trim() === 'refunded|2000' && X.salio(t2).trim() === '1|2000'), 'el depósito vuelve entero, una sola vez', [pago(t2), X.salio(t2)]);
    ok(await hasta(() => estimado(t2).startsWith('released') && intento(t2).startsWith('canceled|0')), 'lo retenido por el trabajo se suelta sin cobrar nada', [estimado(t2), intento(t2)]);
    ok(/\$69/.test(X.aviso(t2, 'cita_biz_cx')), 'el aviso al cliente dice también lo que se suelta', X.aviso(t2, 'cita_biz_cx'));
    await ir(Dora, t2); r = await X.accion(Dora.p, A.cx, [N.id, t2, 'Otra vez']); ok(r?.ok === false && X.salio(t2).trim() === '1|2000', 'otra vez no devuelve dos veces', r);

    console.log('3 · Quién la puede tomar');
    let v = await van(t3); ok(v.L === 'Dora Peña', 'nadie recibe citas: solo la dueña', v);
    v = await van(s1); ok(v.L === '' && !!v.no, 'sin empezar, la dueña que no recibe citas no sale en la lista', v);
    const mia = X.miembro(N.id, 'Mía Soto', { acc: 'svc' }); v = await van(t3); ok(v.L === 'Dora Peña,Mía Soto', 'Mía recibe citas y no está marcada: la puede tomar', v);
    v = await van(s1); ok(v.L === 'Mía Soto', 'sin empezar, también', v);
    const raul = X.miembro(N.id, 'Raúl Paz', { acc: 'svc' }); X.hace(svc, raul); v = await van(t3); ok(v.L === 'Dora Peña,Raúl Paz', 'con Raúl marcado y en el equipo, Mía ya no; la dueña, siempre', v);
    v = await van(s1); ok(v.L === 'Raúl Paz', 'sin empezar, solo Raúl', v);
    r = await X.accion(Dora.p, A.dar, [N.id, t3, leo]); ok(r?.ok === false && quien(t3) === '', 'a quien ya salió no se le da', r);
    r = await X.accion(Dora.p, A.dar, [N.id, t3, raul]); ok(r?.ok === true && quien(t3) === raul, 'Raúl la toma', r);

    console.log('4 · Lo que no cambia: la silla y la licencia');
    sql(`update operations set details = details || '{"cuenta":"silla"}' where number = '${t5}'`); v = await van(t5); ok(v.L === '' && /silla/.test(v.no ?? ''), 'lo cobrado en la cuenta de una silla no lo toma nadie, tampoco la dueña', v);
    const S = X.negocio('NEG-SALUD', 'marcas', Dora), ds = X.miembro(S.id, 'Doctora Vega'), ss = X.servicio(S.id, null, 5000); X.hace(ss, ds);
    const h1 = X.cita(S.id, Ana, 'salud', -120, { con: ds, svc: ss }); sql(`update business_members set status = 'removed', removed_reason = 'owner', removed_at = now() where id = '${ds}'`);
    await Dora.p.goto(`${B}/panel/${S.id}/hoy?det=cita:${h1}`); r = await X.accion(Dora.p, A.lista, [S.id, h1]); ok(r?.ok === true && r.L.length === 0 && /licencia/i.test(r.no?.es ?? ''), 'en Salud, sin licencia no sale nadie', r);
    ok(!errores.length, 'sin errores en la pantalla', errores.slice(0, 3));
  } catch (e) { malas++; console.log('  ✗', String(e?.stack ?? e).slice(0, 900)); }
  finally { X.limpiar(); await br.close(); }
  console.log(malas ? `${malas} en rojo` : 'equipo-marca-ida: todo en verde'); process.exit(malas ? 1 : 0);
})();
