// 6 dic (9w-12l1) · Cierre de la auditoría 9w (B-1, B-3, C-2, C-3/C-9, C-6, C-7 y la IP de aceptación), de punta a punta contra la base de pruebas, con los
// archivos REALES (apps/web/lib/mandao-cliente.ts, mandao-avisos.ts, reparto-envios.ts, repartidor-ofertas.ts, cuenta.ts y la ruta
// app/envio/[token]/foto/route.ts) en UNA transacción que se deshace al final (pruebas/lib/envios-prueba.cjs). Stripe, la ruta, el geocodificador y el
// proveedor de SMS son de mentira (mandao-prueba.cjs).
//   1. (B-1) «Mandar algo» con la dirección y la hora escritas por quien pide: a la otra persona le llega SU link igual (como DoorDash); el link no tiene
//      nada que confirmar, enseña su código y con ESE código (sin SQL) el repartidor entrega. (C-6) No enseña la calle de quien lo pidió.
//   2. (B-1) «De una persona a otra»: también a quien entrega le llega el suyo (papel 'origin', cuenta contra el tope de SMS), sin código ni la calle de
//      quien recibe.
//   3. (B-3) Nadie lo tomó: a la otra persona le llega un SMS (mandao_nadie, ES/EN), una vez por cada «nadie lo tomó».
//   4. (C-7) La foto de la recogida: en el link de la parte y en su teléfono (200); otro teléfono, «Compartir» o un tramo sin foto: el mismo 404.
//   5. (C-3/C-9) «Intentar de nuevo» y «Programarlo» con tope por Mandao y por persona al día (Configuración), en la app y en la base.
//   6. (C-2) Una dirección fuera de la ciudad no se pide (al pedir y por el link).
//   7. (LAUNCH) ipCliente: solo X-Real-IP; X-Forwarded-For nunca; en producción, sin ella, SIN_IP.
// Uso: DATABASE_URL=… node pruebas/e2e/mdo9w12l1.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar, cargarApp, RAIZ } = require('../lib/ts-servidor.cjs');
const path = require('path');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();
const msg = (r) => (r && !r.ok ? r.msg.es : 'ok');
const tokenDe = (s) => /\/envio\/([A-Za-z0-9_-]{22})/.exec(s?.texto ?? '')?.[1] ?? null;

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, suelta, falla, atrasar, pide, P, D, asignar, indep, uIndep, foto } = X;
    const K = await montarMandao(X);
    const { M, E, H, SMS, casa, contacto, base, pedir, legs, op, capturar } = K;
    const dir = await casa(pide);
    const cfg = (k, v) => suelta(`insert into platform_config (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value`, [k, JSON.stringify(v)]);
    const estadoDe = async (leg) => (await v1(`select status from delivery_legs where id = $1::bigint`, [leg])).status;
    const nadie = async (leg) => {
      await atrasar(`update delivery_searches set started_at = now() - interval '1 hour', deadline_at = now() - interval '1 second' where leg_id = $1::bigint and ended_at is null`, [leg]);
      await D.barrerDespacho();
      return estadoDe(leg);
    };
    let nDev = 0;
    const dev = () => `dispositivo-9w12l1-${String(++nDev).padStart(4, '0')}`;
    const rep = { userId: uIndep, papel: 'driver' };
    const pedido = async (nombre, o = {}, calle) => {
      const c = await contacto(pide, nombre, calle);
      const n0 = SMS.length;
      const { r } = await pedir(pide, base(pide, c, dir, o.tipo === 'send' ? { fotoId: await foto(pide), ...o } : o));
      if (!r.ok) throw new Error(`pedir (${nombre}): ${r.msg.es}`);
      const [l] = await legs(r.numero);
      return { numero: r.numero, leg: l.id, op: await op(r.numero), sms: SMS.slice(n0), r };
    };

    console.log('\n1. (B-1, C-6) «Mandar algo» con la dirección escrita por quien pide: el link sale igual');
    const a = await pedido('Ana Siempre', { tipo: 'send' });
    const sA = a.sms.filter((x) => x.tpl === 'mandao_link');
    ok(a.sms.length === 1 && sA.length === 1 && sA[0].origen?.id === `mandao:${a.op}` && /^Marta te manda un Mandao por To'Latino\./.test(sA[0].texto ?? ''),
      `a la otra persona le llega su link por SMS aunque no tenga nada que poner (${a.sms.length} SMS)`);
    const tA = tokenDe(sA[0]), dA = dev();
    const vA = await E.verLink(tA, dA);
    const trA = vA.ok ? vA.envio.tramos[0] : null;
    ok(vA.ok && vA.envio.papel === 'counterpart' && vA.envio.puedoActuar === false && /^\d{4,}$/.test(trA?.codigo ?? ''), `el link: sin «Confirmar» y con su código (${trA?.codigo ?? '—'})`);
    ok(trA?.recogida?.quien === 'tu' && trA.recogida.calle == null && trA.recogida.completa == null && trA.recogida.nombre && trA?.entrega?.calle && trA.entrega.completa?.calle === '120 N Wyoming St',
      `C-6: de quien lo pidió solo su nombre corto («${trA?.recogida?.nombre}», sin calle); la suya completa`);
    const actA = await E.actuarLink(tA, dA, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    ok(!actA.ok && /no hay nada que confirmar/.test(msg(actA)), `el link no confirma nada: «${msg(actA)}»`);
    const sg = await M.seguimientoMandao(pide, a.numero);
    ok(sg && sg.link && !sg.linkNo, `el seguimiento dice que el link salió (${sg?.link}) sin «no salió»`);
    // El repartidor llega y entrega con el código que la otra persona ve en SU link (no por SQL).
    const asg = await asignar(a.leg, indep);
    ok(asg.ok, `un repartidor lo toma (${asg.ok ? asg.estado : msg(asg)})`);
    await X.enElLugar(uIndep, a.leg, 'pickup');
    const p1 = await E.moverTramo(rep, a.leg, 'at_pickup');
    const fA = await E.pruebaTramo(uIndep, a.leg, 'recogida', await foto(uIndep, { leg: a.leg }));
    const p2 = await E.moverTramo(rep, a.leg, 'picked_up', { bolsa: { revisados: 1, total: 1 } });
    await capturar(a.leg);
    await X.enElLugar(uIndep, a.leg, 'dropoff');
    const p3 = await E.moverTramo(rep, a.leg, 'at_dropoff');
    ok(p1.ok && fA.ok && p2.ok && p3.ok, `llegué → foto → recogí → llegué (${[p1, fA, p2, p3].map(msg).join(' · ')})`);

    console.log('\n4. (C-7) La foto de la recogida, solo en el link de la parte');
    const vF = await E.verLink(tA, dA);
    ok(vF.ok && vF.envio.fotos.includes(1), `el link sabe que el tramo 1 tiene foto (${JSON.stringify(vF.ok ? vF.envio.fotos : null)})`);
    const IP = { disp: dA, fallos: 0, entregadas: [] };
    const RUTA = cargarApp('apps/web/app/envio/[token]/foto/route.ts', {
      'apps/web/lib/cuenta.ts': { dispositivo: async () => IP.disp },
      'apps/web/lib/link-ip.ts': { conexionLink: async () => '198.51.100.7', conexionPasa: async () => 'ok', conexionFallo: async () => { IP.fallos++; } },
      'apps/web/lib/entrega-privada.ts': { entregarPrivado: async (_req, llaves, cab) => { IP.entregadas.push(llaves[0].clave); return new Response('jpg', { status: 200, headers: cab }); } },
      'apps/web/lib/reparto-envios.ts': E });
    const { NextRequest } = require(require.resolve('next/server', { paths: [path.join(RAIZ, 'apps', 'web')] }));
    const pedirFoto = (tok, seq) => RUTA.GET(new NextRequest(`http://localhost/envio/${tok}/foto?tramo=${seq}`), { params: Promise.resolve({ token: tok }) });
    const r200 = await pedirFoto(tA, 1);
    const llaveA = (await v1(`select m.url from delivery_leg_proofs f join media m on m.id = f.media_id where f.leg_id = $1::bigint and f.kind = 'recogida' order by f.id desc limit 1`, [a.leg])).url;
    ok(r200.status === 200 && IP.entregadas.at(-1) === llaveA && /no-store/.test(r200.headers.get('cache-control') ?? '') && IP.fallos === 0, `su link en su teléfono: 200 con la foto privada (${llaveA})`);
    IP.disp = dev();
    const rOtro = await pedirFoto(tA, 1);
    ok(rOtro.status === 404 && IP.fallos === 1, 'el mismo link en otro teléfono: 404 (y suma un intento fallido a la conexión)');
    IP.disp = dA;
    const r2 = await pedirFoto(tA, 2);
    ok(r2.status === 404 && IP.fallos === 2, 'un tramo que no existe o sin foto: el mismo 404');
    const sh = await M.linkParaCompartir(pide, a.numero), tS = /\/envio\/([A-Za-z0-9_-]{22})/.exec(sh.ok ? sh.ruta : '')?.[1], dS = dev();
    const vS = tS ? await E.verLink(tS, dS) : null;
    IP.disp = dS;
    const rS = await pedirFoto(tS, 1);
    ok(vS?.ok && vS.envio.papel === 'follow' && vS.envio.fotos.length === 0 && rS.status === 404, 'el link de «Compartir»: no enseña la foto y la ruta le da 404');
    IP.disp = dA;
    const rMal = await pedirFoto('x'.repeat(22), 1);
    ok(rMal.status === 404 && IP.entregadas.length === 1, 'un token inventado: 404, nada entregado');

    console.log('\n1b. El código del link entrega');
    const cod = (await E.verLink(tA, dA)).envio.tramos[0].codigo;
    const ent = await E.codigoTramo(uIndep, a.leg, cod);
    const fin = ent.ok ? await E.moverTramo(rep, a.leg, 'delivered') : ent;
    ok(ent.ok && fin.ok && await estadoDe(a.leg) === 'delivered', `con el código del link, entregado (${msg(ent)} · ${msg(fin)})`);
    const vD = await E.verLink(tA, dA);
    ok(vD.ok && vD.envio.tramos[0].codigo == null && vD.envio.tramos[0].estado === 'delivered', 'entregado: el link ya no enseña el código');

    console.log('\n2. (B-1, C-6) «De una persona a otra»: también quien entrega recibe su link');
    const para = await contacto(pide, 'Beto Recibe'), de = await contacto(pide, 'Carmen Entrega', '300 S Church St');
    const n2 = SMS.length;
    const { r: b } = await pedir(pide, base(pide, para, null, { tipo: 'between', de }));
    const s2 = SMS.slice(n2), oB = b.ok ? await op(b.numero) : null;
    const sO = s2.find((x) => x.origen?.id === `mandao-origen:${oB}`), sC = s2.find((x) => x.origen?.id === `mandao:${oB}`);
    ok(b.ok && s2.length === 2 && sO && sC && sO.tel !== sC.tel, `salen dos SMS: a quien recibe y a quien entrega (${s2.length}; ${b.ok ? b.numero : msg(b)})`);
    const kB = await suelta(`select role, count(*)::int as n from shipment_links where operation_id = $1::bigint group by role order by role`, [oB]);
    ok(kB.rows.map((x) => `${x.role}:${x.n}`).join(',') === 'counterpart:1,origin:1', `un link por papel (${kB.rows.map((x) => `${x.role}:${x.n}`).join(',')})`);
    const dO = dev(), vO = await E.verLink(tokenDe(sO), dO);
    const tO = vO.ok ? vO.envio.tramos[0] : null;
    ok(vO.ok && vO.envio.papel === 'origin' && vO.envio.puedoActuar === false && tO?.codigo == null, 'el link de quien entrega: sin «Confirmar» y sin el código de quien recibe');
    ok(tO?.recogida?.quien === 'origen' && tO.recogida.calle && tO?.entrega?.quien === 'otra' && tO.entrega.calle == null && tO.entrega.completa == null,
      `C-6: quien entrega ve su calle, de quien recibe solo su nombre («${tO?.entrega?.nombre}»)`);
    const dC = dev(), vC = await E.verLink(tokenDe(sC), dC);
    const tC = vC.ok ? vC.envio.tramos[0] : null;
    ok(vC.ok && /^\d{4,}$/.test(tC?.codigo ?? '') && tC?.recogida?.calle == null && tC?.entrega?.calle, 'el de quien recibe: su código, sin la calle de quien entrega');
    const ya = await M.pedirMandao(pide, { ...base(pide, para, null, { tipo: 'between', de }), clave: (await v1(`select client_key::text as k from operations where id = $1::bigint`, [oB])).k, cotizaciones: [], totalVistoCents: 0 });
    ok(SMS.length === n2 + 2, `la misma clave otra vez (doble toque o vuelta del banco) no manda otro SMS (${ya.ok ? 'ok' : msg(ya)})`);
    // Cuenta contra el tope por persona: con el tope en lo que ya salió hoy, un «entre dos» nuevo no se pide.
    const hoy = (await v1(`select count(*)::int as n from shipment_links where created_by = $1::uuid and role in ('counterpart', 'origin') and created_at > now() - interval '24 hours'`, [pide])).n;
    await cfg('mandao_sms_persona_dia', hoy + 1);
    const para2 = await contacto(pide, 'Dora Tope'), de2 = await contacto(pide, 'Eli Tope', '300 S Church St');
    const bT = base(pide, para2, null, { tipo: 'between', de: de2 });
    const { r: rT } = await pedir(pide, bT);
    ok(!rT.ok && /Ya mandaste muchos links hoy/.test(msg(rT)) && (await v1(`select count(*)::int as n from operations where client_key = $1::uuid`, [bT.clave])).n === 0,
      `con lugar para un SMS y no para dos, «entre dos» no se pide (ni se cobra): «${msg(rT)}»`);
    await cfg('mandao_sms_persona_dia', 50);

    console.log('\n2b. (revisión) El link de quien entrega tiene camino de vuelta');
    const linksDe = async (o) => Object.fromEntries((await suelta(`select role, count(*)::int as n, count(*) filter (where revoked_at is null)::int as v from shipment_links where operation_id = $1::bigint group by role`, [o])).rows.map((x) => [x.role, x]));
    const entreDos = async (n1, n2) => { const pa = await contacto(pide, n1), de = await contacto(pide, n2, '300 S Church St'); const { r } = await pedir(pide, base(pide, pa, null, { tipo: 'between', de })); if (!r.ok) throw new Error(`entre dos: ${r.msg.es}`); return { r, op: await op(r.numero) }; };
    // (a) Falla el SMS de quien recibe: el de quien entrega se crea igual (antes el bucle se cortaba y quien entrega se quedaba sin link).
    H.smsEstado = (x) => (/^mandao:\d+$/.test(x.origen?.id ?? '') ? 'fallo' : null);
    const fa = await entreDos('Hilda Falla', 'Ivo Entrega');
    H.smsEstado = null;
    const kA = await linksDe(fa.op), sA2 = await M.seguimientoMandao(pide, fa.r.numero);
    ok(kA.counterpart?.n === 1 && kA.origin?.n === 1 && /no le llegó/.test(fa.r.linkNo?.es ?? '') && !/quien entrega/.test(fa.r.linkNo?.es ?? ''),
      `falla el SMS de quien recibe: los dos links existen y se dice el de quien recibe («${fa.r.linkNo?.es}»)`);
    ok(sA2.reenviar === 'counterpart' && sA2.linkOrigen?.link === 'vivo' && sA2.linkOrigen.linkSms === 'en_camino', 'el seguimiento: «Reenviar link» a quien recibe; el de quien entrega, vivo y en camino');
    // (b) Falla el SMS de quien entrega: se dice que es el suyo y «Reenviar link» va a esa parte, sin revocar el de quien recibe.
    H.smsEstado = (x) => (/^mandao-origen:\d+$/.test(x.origen?.id ?? '') ? 'fallo' : null);
    const fb = await entreDos('Juana Recibe', 'Kiko Falla');
    H.smsEstado = null;
    const sB = await M.seguimientoMandao(pide, fb.r.numero);
    ok(/^Link de quien entrega: .*no le llegó/.test(fb.r.linkNo?.es ?? '') && /^Link for the person handing it over: /.test(fb.r.linkNo?.en ?? '') && sB.reenviar === 'origin' && sB.linkOrigen?.linkSms === 'fallo' && /^Link de quien entrega/.test(sB.linkNo?.es ?? ''),
      `falla el SMS de quien entrega: al pedir y en el seguimiento dice de quién es («${sB.linkNo?.es}»)`);
    const nB = SMS.length, reB = await M.reenviarLink(pide, fb.r.numero), kB2 = await linksDe(fb.op);
    ok(reB.ok && reB.papel === 'origin' && SMS.length === nB + 1 && SMS.at(-1).origen?.id === `mandao-origen:${fb.op}` && kB2.origin?.n === 2 && kB2.origin.v === 1 && kB2.counterpart?.n === 1 && kB2.counterpart.v === 1,
      'Reenviar link: un SMS solo a quien entrega; el link de quien recibe sigue vivo (no se revoca ni se gasta un SMS)');
    const sB2 = await M.seguimientoMandao(pide, fb.r.numero);
    ok(sB2.linkNo === null && sB2.reenviar === null && sB2.linkOrigen?.link === 'vivo', 'ya reenviado: nada que reclamar');
    // (c) Falta el link de quien entrega (el tope se llenó entre el chequeo y su link): se dice y se reenvía cuando hay lugar.
    const hoyC = (await v1(`select count(*)::int as n from shipment_links where created_by = $1::uuid and role in ('counterpart', 'origin') and created_at > now() - interval '24 hours'`, [pide])).n;
    H.alRetener = async () => { await cfg('mandao_sms_persona_dia', hoyC + 1); };
    const fc = await entreDos('Lola Recibe', 'Memo Sin Link');
    H.alRetener = null;
    const kC = await linksDe(fc.op), sC2 = await M.seguimientoMandao(pide, fc.r.numero);
    ok(kC.counterpart?.n === 1 && !kC.origin && /^Link de quien entrega: Ya mandaste muchos links hoy/.test(fc.r.linkNo?.es ?? '') && sC2.reenviar === 'origin' && sC2.linkOrigen?.link === 'sin_link',
      `falta el de quien entrega: se dice («${fc.r.linkNo?.es}») y el seguimiento lo sabe (sin_link)`);
    await cfg('mandao_sms_persona_dia', 50);
    const reC = await M.reenviarLink(pide, fc.r.numero), kC2 = await linksDe(fc.op);
    ok(reC.ok && reC.papel === 'origin' && kC2.origin?.n === 1 && kC2.counterpart?.v === 1, 'con lugar otra vez, «Reenviar link» crea el de quien entrega (y no toca el de quien recibe)');
    // Control: sin nada que reclamar, «Reenviar link» sigue yendo a la otra persona (como antes).
    const reD = await M.reenviarLink(pide, fb.r.numero), kD = await linksDe(fb.op);
    ok(reD.ok && reD.papel === 'counterpart' && kD.counterpart?.n === 2 && kD.origin?.n === 2, `control: sin nada que reclamar, a quien recibe (${reD.ok ? reD.papel : msg(reD)})`);

    console.log('\n3. (B-3) Nadie lo tomó: la otra persona se entera');
    const c3 = await pedido('Gil Nadie', { tipo: 'send' });
    const n3 = SMS.length;
    ok(await nadie(c3.leg) === 'no_driver', 'nadie lo tomó (el despacho real)');
    const nd = SMS.slice(n3).filter((x) => x.tpl === 'mandao_nadie');
    ok(nd.length === 1 && nd[0].origen?.id === `mandao:${c3.op}` && nd[0].tel === c3.sms[0].tel && /no encontramos repartidor para el Mandao de Marta/.test(nd[0].texto) && /couldn't find a driver for Marta's Mandao/.test(nd[0].texto),
      `le llega un SMS ES/EN, al mismo número de su link: «${(nd[0]?.texto ?? '').split('\n')[0]}»`);
    ok(!/llega|en camino|pronto|reembols/i.test(nd[0]?.texto ?? ''), 'no promete nada (ni que llega, ni un reembolso)');
    await D.barrerDespacho();
    ok(SMS.slice(n3).filter((x) => x.tpl === 'mandao_nadie').length === 1, 'otro barrido: no sale otro');
    const pr3 = (await M.seguimientoMandao(pide, c3.numero)).sinRepartidor?.precioCents;
    const re3 = await M.reintentarMandao(pide, c3.numero, pr3);
    ok(re3.ok, `«Intentar de nuevo» (${msg(re3)})`);
    // Pasa el tiempo (en la prueba todo es la misma transacción: el aviso anterior se atrasa un minuto).
    await atrasar(`update sms_outbox set created_at = created_at - interval '1 minute' where origin_id = $1 and tpl = 'mandao_nadie'`, [`mandao:${c3.op}`]);
    ok(await nadie(c3.leg) === 'no_driver' && SMS.slice(n3).filter((x) => x.tpl === 'mandao_nadie').length === 2, 'otra vez nadie: sale uno más (uno por cada «nadie lo tomó»)');

    console.log('\n5. (C-3/C-9) «Intentar de nuevo» y «Programarlo», con tope');
    await cfg('mandao_otra_vez_pedido', 2);
    const e = await pedido('Eva Otra', { tipo: 'send' });
    const otraVez = async () => { await nadie(e.leg); const p = (await M.seguimientoMandao(pide, e.numero)).sinRepartidor; return M.reintentarMandao(pide, e.numero, p?.precioCents ?? 0); };
    const e1 = await otraVez(), e2 = await otraVez();
    ok(e1.ok && e2.ok, `dos intentos (el tope del Mandao en 2): ${msg(e1)} · ${msg(e2)}`);
    await nadie(e.leg);
    const sE = (await M.seguimientoMandao(pide, e.numero)).sinRepartidor;
    ok(sE && 'no' in sE && /muchas veces/.test(sE.no.es), `el seguimiento ya no ofrece otro: «${sE?.no?.es ?? JSON.stringify(sE)}»`);
    const e3 = await M.reintentarMandao(pide, e.numero, 1000);
    const am = await v1(`select ((current_date + 1) + time '15:00') at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`);
    const e4 = await M.programarMandao(pide, e.numero, { desde: new Date(am.d).toISOString(), hasta: new Date(new Date(am.d).getTime() + 3600_000).toISOString() }, 1000);
    ok(!e3.ok && /Cancélalo sin cargo/.test(msg(e3)) && !e4.ok && /muchas veces/.test(msg(e4)) && await estadoDe(e.leg) === 'no_driver', `ni «Intentar de nuevo» ni «Programarlo»: «${msg(e3)}»`);
    const sq = await falla(`select mandao_reintentar($1::bigint, $2::uuid)`, [e.leg, pide]);
    ok(/mandao: tope de intentos \(pedido\)/.test(sq ?? '') && await estadoDe(e.leg) === 'no_driver', `la base tampoco (y el tramo no se mueve): «${sq}»`);
    const nE = (await v1(`select count(*)::int as n from mandao_otra_vez where operation_id = $1::bigint`, [e.op])).n;
    ok(nE === 2, `cada intento queda anotado (${nE})`);
    const bor = await falla(`delete from mandao_otra_vez where operation_id = $1::bigint`, [e.op]);
    ok(/solo inserción/.test(bor ?? ''), `los intentos no se borran: «${bor}»`);
    // Por persona al día: el tope del Mandao más alto, el de la persona en lo que ya lleva hoy.
    await cfg('mandao_otra_vez_pedido', 20);
    const yaHoy = (await v1(`select count(*)::int as n from mandao_otra_vez where user_id = $1::uuid and at > now() - interval '24 hours'`, [pide])).n;
    await cfg('mandao_otra_vez_persona_dia', yaHoy);
    const pE = (await M.seguimientoMandao(pide, e.numero)).sinRepartidor;
    const e5 = await M.reintentarMandao(pide, e.numero, pE?.precioCents ?? 0);
    ok(pE && 'no' in pE && !e5.ok && /Hoy ya lo intentaste muchas veces/.test(msg(e5)), `el tope por persona (${yaHoy} hoy): «${msg(e5)}»`);
    const sq2 = await falla(`select mandao_reintentar($1::bigint, $2::uuid)`, [e.leg, pide]);
    ok(/mandao: tope de intentos \(persona\)/.test(sq2 ?? ''), `la base también: «${sq2}»`);
    await cfg('mandao_otra_vez_persona_dia', 10);
    const pOk = (await M.seguimientoMandao(pide, e.numero)).sinRepartidor;
    const e6 = await M.reintentarMandao(pide, e.numero, pOk?.precioCents ?? 0);
    const st6 = await estadoDe(e.leg);
    ok(e6.ok && ['searching', 'offered'].includes(st6), `control: con lugar en el tope, sí (se busca otra vez) (${msg(e6)}; ${st6})`);

    console.log('\n6. (C-2) Las direcciones, dentro de la ciudad');
    const zips = (await v1(`select zips from cities where id = 'hzl'`)).zips;
    ok(zips.includes('18201') && !zips.includes('19104'), 'Hazleton tiene 18201 y no 19104 (control)');
    const f1 = await contacto(pide, 'Fer Lejos', null);
    const fuera = await M.cotizarMandao(pide, base(pide, f1, dir, { tipo: 'send', direccion: { otra: { calle: '45 W Broad St', zip: '19104' } } }));
    ok(!fuera.ok && /fuera de tu ciudad/.test(msg(fuera)), `una dirección escrita con el código postal de otra ciudad no se cotiza: «${msg(fuera)}»`);
    const bF = base(pide, f1, dir, { tipo: 'send', fotoId: await foto(pide), direccion: { otra: { calle: '45 W Broad St', zip: '19104' } } });
    const pF = await M.pedirMandao(pide, { ...bF, cotizaciones: [], totalVistoCents: 0 });
    ok(!pF.ok && /fuera de tu ciudad/.test(msg(pF)) && (await v1(`select count(*)::int as n from operations where client_key = $1::uuid`, [bF.clave])).n === 0, `ni se pide: «${msg(pF)}»`);
    ok(await M.fueraDeLaCiudad('hzl', ['18201', null]) === true && await M.fueraDeLaCiudad('hzl', ['18201', '']) === true && await M.fueraDeLaCiudad('hzl', ['18201']) === false,
      'una dirección sin código postal cuenta como fuera (falla cerrado); control: la de Hazleton, dentro');
    const dentro = await M.cotizarMandao(pide, base(pide, f1, dir, { tipo: 'send', direccion: { otra: { calle: '45 W Broad St', zip: '18201' } } }));
    ok(dentro.ok, `control: con el de Hazleton, sí (${msg(dentro)})`);
    const g = await pedido('Gabi Link', { tipo: 'send', direccion: 'laPone' }, null);
    const tG = tokenDe(g.sms.find((x) => x.tpl === 'mandao_link')), dG = dev();
    await E.verLink(tG, dG);
    const lF = await E.actuarLink(tG, dG, { lugar: { ...X.lugar(P.oeste, '45 W Broad St'), zip: '19104' } });
    const libre = (await v1(`select acted_at is null as l from shipment_links where operation_id = $1::bigint and role = 'counterpart'`, [g.op])).l;
    ok(!lF.ok && /fuera de la ciudad de este Mandao/.test(msg(lF)) && libre, `por el link tampoco, y el link no se gasta: «${msg(lF)}»`);
    const lOk = await E.actuarLink(tG, dG, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    ok(lOk.ok, `control: la de Hazleton, sí (${msg(lOk)})`);

    console.log('\n7. (LAUNCH) La IP: solo X-Real-IP');
    const CAB = { h: {} };
    const CU = cargar('apps/web/lib/cuenta.ts', { 'next/headers': { headers: async () => new Headers(CAB.h), cookies: async () => ({ get: () => undefined }) },
      './app-nativa-comun': {}, './motivos-plantilla': {}, './db': X.B, './codigos': cargar('apps/web/lib/codigos.ts', { './db': X.B }), '@/lib/cookie-segura': {}, '@/lib/zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }) });
    const antes = process.env.TOLATINO_ENTORNO;
    try {
      delete process.env.TOLATINO_ENTORNO;
      CAB.h = { 'x-forwarded-for': '203.0.113.50' };
      ok(await CU.ipCliente() === null, 'solo X-Forwarded-For (lo escribe quien pide): no hay IP');
      CAB.h = { 'x-real-ip': '198.51.100.20', 'x-forwarded-for': '203.0.113.50, 10.0.0.1' };
      ok(await CU.ipCliente() === '198.51.100.20', 'con X-Real-IP (la pone nginx): esa, nunca la de X-Forwarded-For');
      CAB.h = { 'x-real-ip': '1.2.3.4; drop table' };
      ok(await CU.ipCliente() === null, 'una X-Real-IP que no es IP: no hay IP');
      process.env.TOLATINO_ENTORNO = 'produccion';
      CAB.h = { 'x-forwarded-for': '203.0.113.50' };
      ok(await CU.ipCliente() === CU.SIN_IP && CU.SIN_IP === '0.0.0.0', 'en producción sin X-Real-IP: SIN_IP (un tope compartido; la columna inet nunca recibe texto del cliente)');
    } finally { if (antes === undefined) delete process.env.TOLATINO_ENTORNO; else process.env.TOLATINO_ENTORNO = antes; }
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} mdo9w12l1: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
