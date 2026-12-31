// 24 dic (dinero) · El depósito de una cita, por el servidor de verdad y hasta la base (payments, sim_intents, refund_dues, notifications). Belleza y Auto.
//   A · «Depósito cobrado» solo si se cobró. La pasarela contesta, no contesta o dice que no; al confirmar a mano y al confirmar sola. El reintento que cobra lo dice una vez; el que
//       ya no puede le dice a cada quien qué hacer, una vez. La cita sigue confirmada en los tres casos.
//   B · Enviar otra vez. La foto se mira antes de retener; una retención soltada no se usa otra vez; dos envíos a la vez son una cita y una retención; otra tarjeta, otra retención.
//   C · Lo que dicen la cita del cliente y el panel del negocio.
//   D · Aceptar la otra hora también confirma: lo mismo que A.   E · Con la cita ya cerrada (terminada o «No llegó»), y el aviso al negocio que falla una vez.
//   F · La base falla después de retener: la retención no queda sin dueño, y el doble toque no toma la que se está soltando.
// Precondiciones: la base sembrada y DATABASE_URL; no necesita la app servida. Uso: node pruebas/e2e/deposito-y-llave.cjs   (CITA_REF=<commit> la corre con apps/web de ese commit.)
const citas = require('../lib/citas-de-verdad.cjs'), { baseDelCodigo } = require('../lib/ts-servidor.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 420)}`); } };
const parte = (t) => console.log(`\n${t}`);
(async () => {
  const T = await citas({ prefijo: 'dyl', ref: process.env.CITA_REF || null });
  try {
    const CI = T.L('citas'), VI = T.L('visitas'), FL = T.L('citas-flujo'), CO = T.L('cobros');
    const CD = (() => { try { return T.L('cita-deposito'); } catch { return null; } })();
    const salon = await T.negocio('NEG-BELL', { auto: false, dep: 2000 }, 2), taller = await T.negocio('NEG-AUTO', { auto: false, dep: 2500 }, 2);
    // Una persona por tramo: los topes por persona (0720) cuentan las citas de cada una.
    const gente = []; let yo = null; const otra = async () => { yo = await T.persona('Ana'); gente.push(yo); await T.vehiculo(yo); };
    await otra();
    const corte = await T.servicio(salon, 'Corte', 6000), frenos = await T.servicio(taller, 'Frenos', 12000);
    let dia = 1, hora = 480;
    const turno = () => { const t = { i: dia, m: hora }; hora += 120; if (hora > 1200) { hora = 480; dia++; } return t; };
    const enviar = async (rub, pm, x = {}) => { const t = x.t ?? turno(), base = { i: t.i, m: t.m, pm, clave: x.clave ?? T.uuid(), fotos: x.fotos ?? [], sms: false };
      const r = rub === 'salon' ? await CI.enviarCita(yo, salon, { ...base, svc: corte, opts: {}, adds: [], con: 'any', para: 'me', visto: { total: 6000, dep: 2000, cxh: 2 } }, 'pruebas')
        : await VI.enviarVisita(yo, taller, { ...base, svc: frenos, opts: {}, adds: [], z: null, w: 'espera', visto: { total: 12000, dep: 2500 } }, 'pruebas');
      return r; };
    const suyos = async (num) => (await T.avisos(yo, num)).filter((a) => /^cita_(ok|dep)/.test(a.tpl)), delNegocio = async (num) => (await T.avisos(T.duena, num)).filter((a) => /dep/.test(a.tpl));
    const dice = (L, re) => L.some((a) => re.test(`${a.title} ${a.body}`)), COB = /cobrado|se cobraron|charged/i;
    // El barrido de los que se quedaron por decir: como si hubieran pasado los minutos de espera.
    const barrer = async (b) => { await CO.repararPagos(b); await T.q(`update operations set confirmed_at = confirmed_at - interval '10 minutes' where business_id = $1 and status = 'confirmed' and details ? 'depPorDecir'`, [b]); if (CD) await CD.barrerDepositos(); };
    const libro = async (num) => (await T.v1(`select (select count(*) from payments where operation_id = o.id)::int as pagos, (select count(*) from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id)::int as devs, (select count(*) from refund_dues where operation_id = o.id)::int as debe from operations o where o.number = $1`, [num]));

    parte('A · «Cobrado» solo si se cobró');
    for (const rub of ['salon', 'taller']) for (const como of ['a mano', 'sola']) {
      const b = rub === 'salon' ? salon : taller, dep = rub === 'salon' ? 2000 : 2500, quien = `${rub}, ${como}`;
      await T.auto(b, como === 'sola'); await otra();
      // `antes`: lo que le pasa a la retención entre enviar y confirmar (solo a mano se puede cancelar antes; sola, la tarjeta que se cancela en la pasarela).
      const pide = async (l4, antes) => { const pm = await T.tarjeta(yo, l4), r = await enviar(rub, pm); if (!r.ok) { ok(false, `${quien}: la cita se envió`, r); return null; }
        if (como === 'a mano') { if (antes) await antes((await T.pago(r.numero)).pi); const c = await FL.citaPaso(b, r.numero, 'confirmar', T.duena); if (!c.ok) ok(false, `${quien}: el negocio confirma`, c); }
        else await CI.avisarCitaNueva(r.numero, 'Ana'); return r.numero; };
      const si = await pide('4242');
      if (si) { const p = await T.pago(si), a = await suyos(si); ok(p.st === 'captured' && p.cap === dep && a.length === 1 && dice(a, COB), `${quien} · contesta que sí: cobrado y un solo aviso, con el depósito cobrado`, { p, a }); }
      const calla = await pide('0404');
      if (calla) {
        const p = await T.pago(calla), a = await suyos(calla), c = await T.cita(calla);
        ok(c.status === 'confirmed' && p.st === 'held' && p.sim === 'requires_capture', `${quien} · no contesta: sigue confirmada y retenido`, { c: c.status, p });
        ok(a.length === 1 && a[0].tpl === 'cita_ok' && !dice(a, COB), `${quien} · no contesta: «confirmada», sin decir cobrado`, a);
        await barrer(b); const a1 = await suyos(calla); ok(a1.length === 1, `${quien} · sigue sin contestar: no se le repite nada`, a1);
        if (como === 'a mano') { // el reintento cobra
          await T.q(`update sim_intents set card = replace(card, '_0404_', '_4242_') where id = $1`, [p.pi]); await barrer(b); await barrer(b);
          const p2 = await T.pago(calla), a2 = await suyos(calla); ok(p2.st === 'captured' && p2.cap === dep && a2.length === 2 && dice(a2.slice(1), COB) && (await delNegocio(calla)).length === 0, `${quien} · el reintento cobra: se dice una sola vez`, { p2, a2 });
        } else { // el reintento ya no puede
          await T.q(`update sim_intents set status = 'canceled' where id = $1`, [p.pi]); await barrer(b); await barrer(b);
          const p2 = await T.pago(calla), a2 = await suyos(calla), n2 = await delNegocio(calla), c2 = await T.cita(calla);
          ok(c2.status === 'confirmed' && p2.st !== 'captured' && a2.length === 2 && /no se te cobró/.test(a2[1].body) && !dice(a2, /cobrado\b/), `${quien} · el reintento ya no puede: al cliente, una vez, qué pasó y qué hacer`, { p2, a2 });
          ok(n2.length === 1 && /sin depósito/.test(`${n2[0].title} ${n2[0].body}`), `${quien} · y al negocio, una vez, que quedó sin depósito`, n2);
        }
      }
      if (como === 'a mano') {
        const no = await pide('4242', (pi) => T.q(`update sim_intents set status = 'canceled' where id = $1`, [pi]));
        if (no) { const p = await T.pago(no), a = await suyos(no), n = await delNegocio(no), c = await T.cita(no);
          ok(c.status === 'confirmed' && p.st !== 'captured' && p.cap === 0, `${quien} · dice que no: sigue confirmada y nada cobrado`, { c: c.status, p });
          ok(a.length === 1 && !dice(a, /cobrado\b/) && /no se te cobró/.test(a[0].body) && n.length === 1, `${quien} · dice que no: un aviso al cliente y uno al negocio, sin «cobrado»`, { a, n });
          await barrer(b); await barrer(b); ok((await suyos(no)).length === 1 && (await delNegocio(no)).length === 1, `${quien} · dice que no: el barrido no lo repite`);
          const l = await libro(no); ok(l.pagos === 1 && l.devs === 0 && l.debe === 0, `${quien} · dice que no: nada que devolver ni que deber`, l);
          if (rub === 'taller') {
            const v = await CI.citaVista(yo, no), pn = await T.L('citas-panel').citaPanel?.(b, no).catch(() => null);
            ok(v?.pago === 'failed', 'C · la cita del cliente dice que el depósito no se cobró', v?.pago); if (pn) ok(pn.pago === 'failed', 'C · y el panel también', pn.pago);
          } }
        // La pasarela cobra y la respuesta se pierde: el barrido lo encuentra cobrado y lo dice una vez.
        const pierde = await pide('0408');
        if (pierde) { const a = await suyos(pierde); await barrer(b); await barrer(b); const p = await T.pago(pierde), a2 = await suyos(pierde); ok(!dice(a, COB) && p.st === 'captured' && a2.length === 2 && dice(a2.slice(1), COB), `${quien} · cobró y no contestó: primero «confirmada» y después, una vez, lo cobrado`, { a, a2, p }); }
      }
    }

    parte('B · Enviar otra vez');
    for (const rub of ['salon', 'taller']) {
      const b = rub === 'salon' ? salon : taller, dep = rub === 'salon' ? 2000 : 2500; await T.auto(b, false); await otra();
      const viva = async (num) => { const p = await T.pago(num); return p?.st === 'held' && p.sim === 'requires_capture' && p.monto === dep; };
      const n0 = async () => (await T.vivas(yo)).length, sims = async (pm) => (await T.q(`select status from sim_intents where card = $1`, [pm])).rows.map((x) => x.status);
      // La foto se quitó antes de enviar.
      const pm = await T.tarjeta(yo), clave = T.uuid(), t = turno(), quitada = await T.foto(yo, 'removed'), antes = await n0();
      const r1 = await enviar(rub, pm, { clave, t, fotos: [quitada] });
      ok(!r1.ok && /foto/.test(r1.msg.es) && (await sims(pm)).length === 0, `${rub} · la foto que ya no está: no se envía y a la tarjeta no le llega nada`, { r1, s: await sims(pm) });
      const r2 = await enviar(rub, pm, { clave, t });
      ok(r2.ok && (await viva(r2.numero)) && (await n0()) === antes + 1, `${rub} · otra vez con la misma clave: una cita con su retención viva`, { r2, p: r2.ok ? await T.pago(r2.numero) : null });
      const r3 = await enviar(rub, pm, { clave, t });
      ok(r3.ok && r3.numero === r2.numero && (await n0()) === antes + 1, `${rub} · y otra vez más: la misma cita, sin otra retención`, r3);
      // Se guardó a medias: se retuvo, la base falló al guardar y se soltó. La misma clave no usa la retención soltada.
      const pmF = await T.tarjeta(yo), claveF = T.uuid(), tF = turno(), clF = T.uuid();
      await T.q(`create or replace function prueba_dyl_falla() returns trigger language plpgsql as $$ begin if new.client_key = '${claveF}' then raise exception 'prueba: se cortó al guardar'; end if; return new; end $$`);
      await T.q(`create or replace trigger zz_prueba_dyl before insert on operations for each row execute function prueba_dyl_falla()`);
      const f1 = await enviar(rub, pmF, { clave: claveF, t: tF }).catch((e) => ({ ok: false, tiro: e.message }));
      await T.q(`drop trigger if exists zz_prueba_dyl on operations`); await T.q(`drop function if exists prueba_dyl_falla()`);
      const s1 = await sims(pmF); ok(!f1.ok && s1.length === 1 && s1[0] === 'canceled', `${rub} · se cortó al guardar: la retención se soltó`, { f1, s1 });
      const f2 = await enviar(rub, pmF, { clave: claveF, t: tF });
      ok(f2.ok && (await viva(f2.numero)) && (await sims(pmF)).filter((x) => x === 'requires_capture').length === 1, `${rub} · con la misma clave: retención nueva y viva, una sola`, { f2, p: f2.ok ? await T.pago(f2.numero) : null, s: await sims(pmF) });
      const f3 = await enviar(rub, pmF, { clave: clF, t: turno() });
      ok(f3.ok && f3.numero !== f2.numero && (await viva(f3.numero)), `${rub} · con otra clave: otra cita, con la suya`, f3);
      await otra();
      // Caducó o la soltó otro en la pasarela (nadie aquí lo sabe): tampoco se usa.
      const pmC = await T.tarjeta(yo), claveC = T.uuid(), tC = turno();
      await T.q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, card) values ($1, $2, 0, $3, 'canceled', $4)`, [`pi_sim_${rub === 'salon' ? 'cita' : 'visita'}-${claveC}-${pmC.slice(-24)}`, dep, `acct_sim_${b}`, pmC]);
      const c1 = await enviar(rub, pmC, { clave: claveC, t: tC });
      ok(c1.ok && (await viva(c1.numero)), `${rub} · una retención que ya caducó no se usa: nueva`, { c1, p: c1.ok ? await T.pago(c1.numero) : null });
      // Doble toque: dos envíos a la vez, con dos personas libres a esa hora.
      const pmD = await T.tarjeta(yo), claveD = T.uuid(), tD = turno();
      const D = await Promise.all([1, 2].map(() => enviar(rub, pmD, { clave: claveD, t: tD }).catch((e) => ({ ok: false, tiro: e.message }))));
      const nD = (await T.v1(`select count(*)::int as n from operations where client_key = $1`, [claveD])).n, sD = await sims(pmD);
      ok(D.every((x) => x.ok) && D[0].numero === D[1].numero && nD === 1 && sD.length === 1 && (await viva(D[0].numero)), `${rub} · doble toque: una cita, una retención y sigue viva`, { D, nD, sD });
      // Otra tarjeta entre los dos envíos.
      const pmA = await T.tarjeta(yo, '0002'), pmB = await T.tarjeta(yo), claveT = T.uuid(), tT = turno();
      const x1 = await enviar(rub, pmA, { clave: claveT, t: tT }), x2 = await enviar(rub, pmB, { clave: claveT, t: tT });
      ok(!x1.ok && x1.tarjeta === true && x2.ok && (await viva(x2.numero)) && (await sims(pmA)).every((s) => s !== 'requires_capture'), `${rub} · rechazada y luego otra tarjeta: solo la segunda queda retenida`, { x1, x2 });
    }
    parte('D · Aceptar la otra hora también confirma');
    for (const rub of ['salon', 'taller']) {
      const b = rub === 'salon' ? salon : taller, dep = rub === 'salon' ? 2000 : 2500; await T.auto(b, false); await otra();
      const acepta = async (l4, antes) => { const r = await enviar(rub, await T.tarjeta(yo, l4)); if (!r.ok) { ok(false, `${rub}: la cita se envió`, r); return null; }
        const p = await FL.citaPaso(b, r.numero, 'otra', T.duena); if (!p.ok) { ok(false, `${rub}: el negocio propone otra hora`, p); return null; }
        if (antes) await antes((await T.pago(r.numero)).pi); const a = await FL.citaCliente(yo, r.numero, 'aceptar'); if (!a.ok) ok(false, `${rub}: acepta la otra hora`, a); return r.numero; };
      const si = await acepta('4242'); if (si) { const ya = await suyos(si); ok(ya.length === 1 && dice(ya, COB), `${rub} · se cobró: se dice al aceptar, sin esperar al barrido`, ya); await barrer(b); await barrer(b); const p = await T.pago(si), a = await suyos(si); ok(p.st === 'captured' && a.length === 1 && dice(a, COB) && !dice(a, /confirmada/) && !(await delNegocio(si)).length, `${rub} · se cobró: se dice una vez, sin repetir que está confirmada`, { p, a }); }
      const no = await acepta('4242', (pi) => T.q(`update sim_intents set status = 'canceled' where id = $1`, [pi]));
      if (no) { const ya = [(await suyos(no)).length, (await delNegocio(no)).length]; ok(ya[0] === 1 && ya[1] === 1, `${rub} · no se pudo: se dice al aceptar, sin esperar al barrido`, ya); await barrer(b); await barrer(b); const c = await T.cita(no), p = await T.pago(no), a = await suyos(no), n = await delNegocio(no);
        ok(c.status === 'confirmed' && p.st !== 'captured' && a.length === 1 && /no se te cobró/.test(a[0].body) && n.length === 1 && /cobra el total/.test(n[0].body), `${rub} · ya no se puede cobrar: una vez a cada uno, y la cita sigue confirmada`, { c: c.status, p, a, n }); }
      const calla = await acepta('0404');
      if (calla) { const pi = (await T.pago(calla)).pi; await barrer(b); const a0 = await suyos(calla); await T.q(`update sim_intents set card = replace(card, '_0404_', '_4242_') where id = $1`, [pi]); await barrer(b); await barrer(b); const a = await suyos(calla);
        ok(a0.length === 0 && a.length === 1 && dice(a, COB) && (await T.pago(calla)).st === 'captured' && dep > 0, `${rub} · no contestó y el reintento cobró: se dice una vez, cuando se cobró`, { a0, a }); }
    }

    parte('E · Con la cita ya cerrada');
    await otra();
    const cerrar = async (l4, detalle) => { const r = await enviar('taller', await T.tarjeta(yo, l4)); if (!r.ok) { ok(false, 'la cita se envió', r); return null; } await FL.citaPaso(taller, r.numero, 'confirmar', T.duena); const pi = (await T.pago(r.numero)).pi;
      await T.q(`update operations set status = 'done', status_detail = $2, done_at = now() where number = $1`, [r.numero, detalle]); await T.q(`update sim_intents set status = 'canceled' where id = $1`, [pi]); return r.numero; };
    const barrerCerradas = async () => { await CO.repararPagos(taller); await T.q(`update operations set confirmed_at = confirmed_at - interval '10 minutes' where business_id = $1 and details ? 'depPorDecir'`, [taller]); if (CD) await CD.barrerDepositos(); };
    for (const [detalle, que] of [['done', 'terminada'], ['noshow', '«No llegó»']]) {
      const x = await cerrar('0404', detalle); if (!x) continue;
      // El barrido de cobros sigue con las cerradas: la captura contesta que ya no se puede.
      await barrerCerradas(); await barrerCerradas(); const p = await T.pago(x), a = (await suyos(x)).slice(1), n = await delNegocio(x), m = (await T.v1(`select details ? 'depPorDecir' as m from operations where number = $1`, [x])).m;
      ok(a.length === 0, `${que}: a la persona no se le dice que sigue confirmada ni que pague`, { p, a });
      ok(n.length === 1 && /no te va a llegar/.test(n[0].body) && !/sigue confirmada|cobra el total/.test(n[0].body) && !m, `${que}: al negocio, una vez, que ese dinero no le llega`, { p, n, m });
      const pn = await T.L('citas-panel').citaPanel(taller, x).catch((e) => ({ pago: e.message })); ok(pn?.pago === 'failed', `${que}: el panel dice que no se cobró`, pn?.pago);
    }
    // El aviso al negocio falla una vez: no se pierde, y a la persona no se le repite.
    const pf = await enviar('taller', await T.tarjeta(yo, '4242')); if (pf.ok) {
      await T.q(`update sim_intents set status = 'canceled' where id = $1`, [(await T.pago(pf.numero)).pi]);
      await T.q(`create or replace function prueba_dyl_aviso() returns trigger language plpgsql as $$ begin if new.ref_id = '${pf.numero}' and new.tpl like 'biz_%dep_no' then raise exception 'prueba: el aviso no quedó'; end if; return new; end $$`);
      await T.q(`create or replace trigger zz_prueba_dyl_aviso before insert on notifications for each row execute function prueba_dyl_aviso()`);
      await FL.citaPaso(taller, pf.numero, 'confirmar', T.duena); await T.q(`drop trigger if exists zz_prueba_dyl_aviso on notifications`); await T.q(`drop function if exists prueba_dyl_aviso()`);
      const n0 = (await delNegocio(pf.numero)).length; await barrer(taller); await barrer(taller); const n = await delNegocio(pf.numero), a = await suyos(pf.numero);
      ok(n0 === 0 && n.length === 1 && a.length === 1, 'el aviso al negocio que falló sale en el siguiente barrido, una vez; a la persona no se le repite', { n0, n, a });
    }

    parte('F · La base falla después de retener');
    for (const rub of ['salon', 'taller']) {
      const b = rub === 'salon' ? salon : taller; await T.auto(b, false); await otra();
      const sims = async (pm) => (await T.q(`select status from sim_intents where card = $1`, [pm])).rows.map((x) => x.status), viva = async (num) => { const p = await T.pago(num); return p?.st === 'held' && p.sim === 'requires_capture'; };
      const quita = async () => { await T.q(`drop trigger if exists zz_prueba_dyl on operations`); await T.q(`drop trigger if exists zz_prueba_dyl_llave on payment_actions`); await T.q(`drop function if exists prueba_dyl_falla()`); await T.q(`drop function if exists prueba_dyl_llave()`); };
      // El insert de la cita falla la primera vez (con la secuencia, que no se deshace) y anotar la llave también falla.
      const falla = async (clave, llave) => { await T.q(`drop sequence if exists prueba_dyl_veces`); await T.q(`create sequence prueba_dyl_veces`);
        await T.q(`create or replace function prueba_dyl_falla() returns trigger language plpgsql as $$ begin if new.client_key = '${clave}' and nextval('prueba_dyl_veces') = 1 then raise exception 'prueba: se cortó al guardar'; end if; return new; end $$`);
        await T.q(`create or replace trigger zz_prueba_dyl before insert on operations for each row execute function prueba_dyl_falla()`);
        await T.q(`create or replace function prueba_dyl_llave() returns trigger language plpgsql as $$ begin if new.base_idem like '%${clave}%' then ${llave} end if; return new; end $$`);
        await T.q(`create or replace trigger zz_prueba_dyl_llave before insert on payment_actions for each row execute function prueba_dyl_llave()`); };
      const pm = await T.tarjeta(yo), clave = T.uuid(), t = turno(); await falla(clave, `raise exception 'prueba: la base no contesta';`);
      const r1 = await enviar(rub, pm, { clave, t }).catch((e) => ({ ok: false, tiro: e.message })), s1 = await sims(pm); await quita();
      ok(!r1.ok && s1.length === 1 && s1[0] === 'canceled', `${rub} · no se guardó y la base no deja anotar la llave: la retención se suelta igual`, { r1, s1 });
      const r2 = await enviar(rub, pm, { clave, t }); ok(r2.ok && (await viva(r2.numero)), `${rub} · y otra vez con la misma clave: retención nueva y viva`, { r2, p: r2.ok ? await T.pago(r2.numero) : null });
      // Doble toque: el primero falla después de retener y tarda en soltar; el segundo no puede quedarse con esa retención.
      const pmD = await T.tarjeta(yo), claveD = T.uuid(), tD = turno(); await falla(claveD, 'perform pg_sleep(1.5);');
      const D = await Promise.all([1, 2].map(() => enviar(rub, pmD, { clave: claveD, t: tD }).catch((e) => ({ ok: false, tiro: e.message })))); await quita();
      const buena = D.find((x) => x.ok), pD = buena ? await T.pago(buena.numero) : null;
      ok(D.filter((x) => x.ok).length === 1 && (await viva(buena.numero)) && (await sims(pmD)).filter((x) => x === 'requires_capture').length === 1, `${rub} · doble toque y el primero falla: la cita del segundo queda con su retención viva`, { D, pD, s: await sims(pmD) });
      // Se pidió guardar y la respuesta se perdió. Si la cita quedó, su retención no se suelta; si la base sigue sin contestar, no se suelta y queda la alerta.
      const pool = baseDelCodigo(T.DB).db() /* la del servidor, no la de la prueba */, conecta = pool.connect.bind(pool);
      const pierde = async (guarda, clave2, pm2, t2) => { pool.connect = async (...a) => { const c = await conecta(...a); if (!c || a.length) return c; const q0 = c.query.bind(c); let mio = false;
          c.query = (s, ...r) => { if (typeof s === 'string' && s === 'savepoint retenida') mio = true; if (mio && s === 'commit') { mio = false; return q0(guarda ? 'commit' : 'rollback').then(() => { throw new Error('prueba: se perdió la respuesta'); }); } return q0(s, ...r); };
          const suelta = c.release.bind(c); c.release = (...z) => { c.query = q0; c.release = suelta; return suelta(...z); }; return c; };
        try { return await enviar(rub, pm2, { clave: clave2, t: t2 }).catch((e) => ({ ok: false, tiro: e.message })); } finally { pool.connect = conecta; } };
      const pmG = await T.tarjeta(yo), claveG = T.uuid(), tG = turno(); await pierde(true, claveG, pmG, tG); const g2 = await enviar(rub, pmG, { clave: claveG, t: tG });
      ok(g2.ok && (await viva(g2.numero)) && (await sims(pmG)).length === 1, `${rub} · la cita quedó aunque se perdió la respuesta: conserva su retención`, { g2, s: await sims(pmG) });
      const pmN = await T.tarjeta(yo), claveN = T.uuid(); await falla(claveN, `raise exception 'prueba: la base no contesta';`); await T.q(`drop trigger if exists zz_prueba_dyl on operations`); await pierde(false, claveN, pmN, turno()); await quita();
      const sN = await sims(pmN), al = (await T.v1(`select count(*)::int as n from money_alerts where kind = 'hold_stuck' and subject_id in (select 'suelta:' || id from sim_intents where card = $1)`, [pmN])).n;
      ok(sN[0] === 'requires_capture' && al === 1, `${rub} · no se sabe si quedó y la base no contesta: no se suelta a ciegas y queda la alerta`, { sN, al });
    }
    ok((await T.v1(`select count(*)::int as n from payments p join sim_intents s on s.id = p.stripe_payment_intent where p.user_id = any($1::uuid[]) and p.status = 'held' and s.status = 'canceled' and p.failure_code is null`, [gente])).n === 0, 'ninguna cita quedó con un depósito que no existe');
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack || e.message}`); }
  finally { for (const x of ['trigger if exists zz_prueba_dyl on operations', 'trigger if exists zz_prueba_dyl_aviso on notifications', 'trigger if exists zz_prueba_dyl_llave on payment_actions', 'sequence if exists prueba_dyl_veces']) await T.q(`drop ${x}`).catch(() => {}); await T.cerrar(); }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
