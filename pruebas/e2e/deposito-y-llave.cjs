// 24 dic (dinero) · El depósito de una cita, por el servidor de verdad y hasta la base (payments, sim_intents, refund_dues, notifications). Belleza y Auto.
//   A · «Depósito cobrado» solo si se cobró. La pasarela contesta, no contesta o dice que no; al confirmar a mano y al confirmar sola. El reintento que cobra lo dice una vez; el que
//       ya no puede le dice a cada quien qué hacer, una vez. La cita sigue confirmada en los tres casos.
//   B · Enviar otra vez. La foto se mira antes de retener; una retención soltada no se usa otra vez; dos envíos a la vez son una cita y una retención; otra tarjeta, otra retención.
//   C · Lo que dicen la cita del cliente y el panel del negocio.
// Precondiciones: la base sembrada y DATABASE_URL; no necesita la app servida. Uso: node pruebas/e2e/deposito-y-llave.cjs   (CITA_REF=<commit> la corre con apps/web de ese commit.)
const citas = require('../lib/citas-de-verdad.cjs');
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
      await T.q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, card) values ($1, $2, 0, $3, 'canceled', $4)`, [`pi_sim_${rub === 'salon' ? 'cita' : 'visita'}-${claveC}-${dep}-${pmC.slice(-24)}`, dep, `acct_sim_${b}`, pmC]);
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
    ok((await T.v1(`select count(*)::int as n from payments p join sim_intents s on s.id = p.stripe_payment_intent where p.user_id = any($1::uuid[]) and p.status = 'held' and s.status = 'canceled' and p.failure_code is null`, [gente])).n === 0, 'ninguna cita quedó con un depósito que no existe');
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack || e.message}`); }
  finally { await T.q(`drop trigger if exists zz_prueba_dyl on operations`).catch(() => {}); await T.cerrar(); }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
