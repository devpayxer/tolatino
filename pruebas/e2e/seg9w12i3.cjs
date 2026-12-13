// 5 dic (9w-12i3; revisión de seguridad 9w-12, B2, B3, B4, B7 y B9; LAUNCH «Links de "Compartir" sin tope» y «lkConfirmar cuenta el tope por token antes de
// validarlo») · Seguridad de links, llamadas y saldos, de punta a punta. Dos partes:
//   A. LOS ARCHIVOS REALES (lib/reparto-envios.ts, app/envio/[token]/acciones.ts, lib/repartidor-dinero.ts) en UNA transacción que se deshace:
//      1. «Compartir» con tope por envío en 24 horas (Configuración › envio_compartir_dia): la app lo dice en palabras y la base lo impone sola; el de la
//         otra persona no cuenta; lo de hace más de 24 horas tampoco.
//      2. Quien solo sigue (link «follow») ve los pasos, el repartidor con su nombre corto y la ventana: ni calles, ni el cobro, ni qué va, ni el número,
//         ni el código, ni el precio, ni el carro. El de quien recibe sí ve lo suyo (control).
//      3. «Confirmar» del link cuenta el tope solo con un link vivo y atado a ESE dispositivo: un token inventado o ajeno no deja fila en rate_counters.
//      4. envioAdmin (Super Admin) no da la dirección completa de nadie.
//      5. Del negocio llama solo su dueño o quien lleva «Hoy» (ord) o «Entrega» (dlv) en su panel (llamada_quien_es).
//      6. Ajustes positivos al saldo con tope por persona del equipo al día (reparto_ajuste_dia_cents): lo que lo pasa queda por aprobar y lo aprueba OTRA
//         persona; la base lo impone sola (el tope, el «aprobado:» falso, la misma persona, editar, borrar).
//   B. CON DATOS GUARDADOS (prepararGuardado: lo confirmado se deshace al final): dos a la vez en la base (dos conexiones de verdad: el link y el ajuste),
//      y las pantallas servidas, a 390 y a 1440 (ES y EN): el link de «Compartir» y el 360° del repartidor con «Ajustes por aprobar» (aprobar con nota).
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/seg9w12i3.cjs  (con correr.mjs --servir). Capturas en $CAP9W12I3 (por defecto <salida>/cap/9w12i3/).
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs');
const { createHash, randomBytes } = require('crypto');
const ENV = require('../lib/envios-prueba.cjs');
const RDM = require('../lib/repartidor-dinero.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const config = (suelta, k, n) => suelta(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, n]);
const sha = (t) => createHash('sha256').update(t).digest('hex');

async function parteA() {
  console.log('A. Los archivos reales, en una transacción que se deshace');
  const X = await ENV.preparar();
  try {
    const { B, E, CIF, v1, suelta, falla, atrasar, nuevo, tramos, abrir, asignar, pide, otroUsuario, admin, indep, uOtroRep, NEG, P, lugar } = X;
    const persona = { userId: pide }, negocio = { userId: pide, negocio: NEG };

    console.log('\n1. «Compartir» con tope por envío al día');
    await config(suelta, 'envio_compartir_dia', 3);
    const m = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const f = [];
    for (let i = 0; i < 3; i++) f.push(await E.nuevoLink(persona, m.numero, 'follow'));
    ok(f.every((x) => x.ok), 'tres links de «Compartir» con el tope en 3');
    const f4 = await E.nuevoLink(persona, m.numero, 'follow');
    ok(!f4.ok && /Ya compartiste este envío 3 veces hoy/.test(f4.msg.es) && /3 times today/.test(f4.msg.en), `el cuarto no nace y se dice en palabras («${f4.ok ? 'pasó' : f4.msg.es}»)`);
    ok((await v1(`select count(*)::int as n from shipment_links k join operations o on o.id = k.operation_id where o.number = $1 and k.role = 'follow'`, [m.numero])).n === 3, 'en la base quedan 3 (ninguna fila de más)');
    const e1 = await falla(`insert into shipment_links (operation_id, city_id, role, token_hash, expires_at) values ($1::bigint, 'hzl', 'follow', $2, now() + interval '7 days')`, [m.id, 'c'.repeat(64)]);
    ok(/envio: tope de links para seguir/.test(e1 ?? ''), `la base sola tampoco lo deja nacer (${(e1 ?? 'pasó').slice(0, 60)})`);
    const c = await nuevo(negocio, { tipo: 'collect', paga: 'counterpart', direccionLaPone: 'counterpart', otra: { nombre: 'Luis Pérez', telefono: '570 555 0142' }, cobroCents: 1800, cobroRotulo: 'Arreglo' });
    for (let i = 0; i < 3; i++) await E.nuevoLink(negocio, c.numero, 'follow');
    const k1 = await E.nuevoLink(negocio, c.numero, 'counterpart'), k2 = await E.nuevoLink(negocio, c.numero, 'counterpart');
    ok(k1.ok && k2.ok, 'el link de la otra persona no cuenta en el tope de «Compartir» (y sigue reemplazando al anterior)');
    await atrasar(`update shipment_links set created_at = now() - interval '25 hours', expires_at = now() + interval '5 days' where token_hash = $1`, [sha(f[0].token)]);
    const f5 = await E.nuevoLink(persona, m.numero, 'follow');
    ok(f5.ok, 'uno de hace más de 24 horas ya no cuenta: nace otro');
    await config(suelta, 'envio_compartir_dia', 10);

    console.log('\n2. Quien solo sigue ve poco');
    const [m1] = await tramos(m.id);
    await abrir(m.id, m1.id); await asignar(m1.id, indep);
    const vf = await E.verLink(f5.token, 'dispositivo-de-tio-00000001');
    const s = vf.ok ? vf.envio : null, t = s?.tramos?.[0];
    ok(!!s && s.papel === 'follow' && s.numero === '' && s.que === '' && s.categoria === '' && s.tamano === '' && s.paga === '' && s.cobro === null && !s.soyQuienPaga && !s.puedoActuar,
      'la vista de «Compartir»: papel follow, sin número, sin qué va, sin quién paga, sin cobro y sin actuar');
    ok(!!t && t.recogida.calle === null && t.recogida.completa === null && t.recogida.nombre === null && t.entrega.calle === null && t.entrega.completa === null && t.entrega.nombre === null,
      'ni la calle, ni la dirección, ni el nombre de nadie en la recogida ni en la entrega');
    ok(!!t && t.codigo === null && t.precioCents === null && t.millas === null && t.repartidor?.nombre === 'Inés P.' && t.repartidor?.vehiculo === null && Array.isArray(t.pasos),
      `ni el código, ni el precio, ni el carro; el repartidor con su nombre corto (${t?.repartidor?.nombre}) y los pasos`);
    ok(!/Church|570|555|Corolla|Toyota|Gris/.test(JSON.stringify(s)), 'en todo lo que sale: ni la calle, ni un teléfono, ni el carro');
    const lc = await E.nuevoLink(negocio, c.numero, 'follow'), fc = await E.verLink(lc.ok ? lc.token : '', 'dispositivo-de-ana-00000002');
    ok(fc.ok && fc.envio.cobro === null && fc.envio.papel === 'follow', 'el de un envío con cobro: a quien sigue no le sale el cobro');
    const vk = await E.verLink(k2.token, 'dispositivo-de-luis-0000003');
    ok(vk.ok && vk.envio.papel === 'counterpart' && vk.envio.cobro?.cents === 1800 && vk.envio.soyQuienPaga && vk.envio.puedoActuar, 'control: quien recibe sí ve su cobro y puede actuar');

    console.log('\n3. «Confirmar» cuenta el tope solo con un link vivo y suyo');
    let disp = null;
    const TOP = cargar('apps/web/lib/topes.ts', { './db': B, './cifrado': CIF });
    const LK = cargar('apps/web/app/envio/[token]/acciones.ts', { '@/lib/reparto-etapa': cargar('apps/web/lib/reparto-etapa.ts', { './db': B }),   // 9dd-5 · la etapa la dice la base (la semilla de pruebas: 2)
      '@/lib/cuenta': { dispositivo: async () => disp }, '@/lib/llamada': {}, '@/lib/mandao-vista': { ventanaISO: () => null },
      '@/lib/topes': TOP, 'next/headers': { headers: async () => new Map([['user-agent', 'Mozilla/5.0 (iPhone)']]) }, '@/lib/reparto-envios': E,
      // 9w-12j3 · El tope por conexión (lib/link-ip.ts, el real): sin IP, como sin nginx delante (aquí se prueba el tope por link; el de la conexión, en seg9w12j3).
      '@/lib/link-ip': cargar('apps/web/lib/link-ip.ts', { './db': B, './cifrado': CIF, 'next/headers': { headers: async () => new Map() } }) });
    const contados = async () => (await v1(`select coalesce(sum(n), 0)::int as n from rate_counters where scope = 'link_confirmar'`)).n;
    const n0 = await contados();
    disp = 'dispositivo-de-tio-00000001';
    const inv = await LK.lkConfirmar(randomBytes(16).toString('base64url'), { calle: '1 Calle', lat: 40.95, lng: -75.97 });
    ok(!inv.ok && /ya no sirve/.test(inv.msg.es) && (await contados()) === n0, 'un token inventado: «ya no sirve» y ninguna fila en el tope');
    disp = 'dispositivo-de-otro-0000009';
    const ajeno = await LK.lkConfirmar(f5.token, {});
    ok(!ajeno.ok && (await contados()) === n0, 'el link de otro dispositivo tampoco cuenta');
    disp = 'dispositivo-de-tio-00000001';
    const suyo = await LK.lkConfirmar(f5.token, {});
    ok(!suyo.ok && (await contados()) === n0 + 1, 'su link, en su dispositivo: cuenta (y «Compartir» igual no actúa)');

    console.log('\n4. El Super Admin no recibe la dirección completa de nadie');
    const b = await nuevo(persona, { ciudad: 'hzl', tipo: 'between', cuando: 'counterpart', origen: { nombre: 'Tía Carmen', telefono: '570 555 0177', lugar: lugar(P.oeste, '45 W Broad St') } });
    for (const num of [m.numero, b.numero]) {
      const ad = await E.envioAdmin({ puede: () => true, cities: [] }, num);
      const lugares = (ad?.tramos ?? []).flatMap((x) => [x.recogida, x.entrega]);
      ok(!!ad && lugares.length > 0 && lugares.every((l) => l.completa === null) && !/300 S Church|45 W Broad|"apto"|Tocar el timbre/.test(JSON.stringify(ad)), `envioAdmin ${num}: ninguna dirección completa (${lugares.length} lugares)`);
    }

    console.log('\n5. Del negocio llama quien lleva «Hoy» o «Entrega» en su panel (la base)');
    const d = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [d1] = await tramos(d.id);
    await abrir(d.id, d1.id); await asignar(d1.id, X.fijo);
    const miembro = async (n, kind, partes) => { const u = await X.usuario(n); await v1(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, $3, $4, 'active', $5::text[]) returning id`, [NEG, u, kind, `${n} Prueba`, partes]); return u; };
    const quien = async (u) => (await v1(`select llamada_quien_es($1::bigint, 'business', $2::uuid, null) as q`, [d1.id, u])).q;
    const uSinPanel = await miembro('Rosa', 'staff', []), uMsg = await miembro('Rita', 'staff', ['msg']), uOrd = await miembro('Lupe', 'staff', ['ord']), uDlv = await miembro('Dani', 'staff', ['dlv']), uAll = await miembro('Toni', 'staff', ['all']);
    ok((await quien(uSinPanel)) === false && (await quien(uMsg)) === false, 'sin partes del panel, o con solo «Mensajes»: no llama');
    ok((await quien(uOrd)) === true && (await quien(uDlv)) === true && (await quien(uAll)) === true, 'con «Hoy», con «Entrega» o con todo: llama');
    await suelta(`update business_members set panel_off_at = now(), panel_off_by = $2::uuid, panel_off_reason = 'prueba 9w-12i3' where business_id = $1 and user_id = $3::uuid`, [NEG, pide, uOrd]);
    ok((await quien(uOrd)) === false, 'con el panel apagado, aunque lleve «Hoy»: no llama');

    console.log('\n6. Ajustes al saldo: tope por persona del equipo al día y la segunda firma');
    const M = RDM.montar(B);
    const S = { id: admin, role: 'admin', cities: [], puede: () => true }, S2 = { ...S, id: otroUsuario };
    const libro = async () => (await v1(`select coalesce(sum(amount_cents), 0)::int as s from driver_ledger where user_id = $1::uuid`, [uOtroRep])).s;
    await config(suelta, 'reparto_ajuste_dia_cents', 1000);
    const L0 = await libro();
    const a1 = await M.RD.asientoDelEquipo(S, { repartidor: uOtroRep, clase: 'adjustment', centavos: 600, nota: 'Bono por la lluvia', llave: 'seg-a1' });
    ok(a1.ok && !a1.porAprobar && (await libro()) === L0 + 600, 'dentro del tope ($6 de $10): entra al libro');
    const a2 = await M.RD.asientoDelEquipo(S, { repartidor: uOtroRep, clase: 'adjustment', centavos: 500, nota: 'Bono por la nieve', llave: 'seg-a2' });
    const ped = await v1(`select id::text as id, status, requested_by::text as pidio, amount_cents as monto, ledger_id from driver_adjust_requests where idempotency_key = 'equipo:seg-a2'`);
    ok(a2.ok && a2.porAprobar && (await libro()) === L0 + 600 && ped?.status === 'pending' && ped.pidio === admin && ped.monto === 500, 'pasa el tope ($6 + $5 > $10): queda por aprobar y el libro no se mueve');
    const a2b = await M.RD.asientoDelEquipo(S, { repartidor: uOtroRep, clase: 'adjustment', centavos: 500, nota: 'Bono por la nieve', llave: 'seg-a2' });
    ok(a2b.ok && a2b.porAprobar && (await v1(`select count(*)::int as n from driver_adjust_requests where idempotency_key = 'equipo:seg-a2'`)).n === 1, 'el mismo toque otra vez: el mismo pedido, no otro');
    // Revisión (5 dic) · El mismo toque de un ajuste que YA entró, con el tope casi lleno ($6 + $6 > $10): es el mismo asiento; ni error, ni otro pedido, ni otro renglón.
    const a1b = await M.RD.asientoDelEquipo(S, { repartidor: uOtroRep, clase: 'adjustment', centavos: 600, nota: 'Bono por la lluvia', llave: 'seg-a1' });
    ok(a1b.ok && !a1b.porAprobar && (await libro()) === L0 + 600 && (await v1(`select count(*)::int as n from driver_adjust_requests where idempotency_key = 'equipo:seg-a1'`)).n === 0
      && (await v1(`select count(*)::int as n from driver_ledger where idempotency_key = 'equipo:seg-a1'`)).n === 1, `repetir un ajuste que ya entró no sale como «pasa el tope» ni deja un pedido («${a1b.ok ? 'ok' : a1b.msg.es}»)`);
    const neg = await M.RD.asientoDelEquipo(S, { repartidor: uOtroRep, clase: 'adjustment', centavos: -100, nota: 'Corrige un bono doble', llave: 'seg-a3' });
    ok(neg.ok && (await libro()) === L0 + 500, 'un ajuste negativo no pide tope (resta)');
    ok((await v1(`select ajuste_equipo_usado($1::uuid)::int as n`, [admin])).n === 600, 'lo usado del día: solo lo positivo de esa persona ($6)');
    ok(/ajuste: pasa el tope del día/.test((await falla(`insert into driver_ledger (user_id, kind, amount_cents, idempotency_key, note, created_by) values ($1::uuid, 'adjustment', 500, 'equipo:a-mano', 'A mano', $2::uuid)`, [uOtroRep, admin])) ?? ''),
      'la base sola: un asiento a mano que pasa el tope no entra');
    ok(/sin la aprobación de otra persona/.test((await falla(`insert into driver_ledger (user_id, kind, amount_cents, idempotency_key, note, created_by) values ($1::uuid, 'adjustment', 500, $2, 'Falso', $3::uuid)`, [uOtroRep, `aprobado:${ped.id}`, otroUsuario])) ?? ''),
      'la base sola: un «aprobado:» de un pedido pendiente no entra');
    ok(/otra persona del equipo/.test((await falla(`update driver_adjust_requests set status = 'approved', decided_by = $2::uuid, decision_note = 'Yo mismo' where id = $1::bigint`, [ped.id, admin])) ?? ''), 'la base sola: quien lo pidió no lo aprueba');
    ok(/no se edita/.test((await falla(`update driver_adjust_requests set amount_cents = 99999 where id = $1::bigint`, [ped.id])) ?? ''), 'la base sola: el pedido no se edita (ni el monto)');
    ok(/nada se borra/.test((await falla(`delete from driver_adjust_requests where id = $1::bigint`, [ped.id])) ?? ''), 'la base sola: nada se borra');
    const propio = await M.RD.decidirAjuste(S, ped.id, true, 'Lo apruebo yo');
    ok(!propio.ok && /lo pediste tú/.test(propio.msg.es) && (await libro()) === L0 + 500, `quien lo pidió no lo aprueba por la app («${propio.ok ? 'pasó' : propio.msg.es}»)`);
    const sinNota = await M.RD.decidirAjuste(S2, ped.id, true, 'no');
    ok(!sinNota.ok && (await libro()) === L0 + 500, 'sin nota (3 letras o más), nada');
    const lista0 = await M.RD.ajustesPorAprobar(S2, uOtroRep), listaMia = await M.RD.ajustesPorAprobar(S, uOtroRep);
    ok(lista0.length === 1 && lista0[0].id === ped.id && lista0[0].monto === 500 && !lista0[0].mio && listaMia[0]?.mio === true && !/570|555/.test(JSON.stringify(lista0)), 'el 360° lo lista: «por aprobar» para otra persona, «lo pediste tú» para quien lo pidió');
    const ap = await M.RD.decidirAjuste(S2, ped.id, true, 'Revisé la nieve y está bien');
    const ped2 = await v1(`select status, decided_by::text as quien, ledger_id::text as libro from driver_adjust_requests where id = $1::bigint`, [ped.id]);
    const asiento = ped2.libro ? await v1(`select created_by::text as por, amount_cents as monto, idempotency_key as llave from driver_ledger where id = $1::bigint`, [ped2.libro]) : null;
    ok(ap.ok && (await libro()) === L0 + 1000 && ped2.status === 'approved' && ped2.quien === otroUsuario && asiento?.por === otroUsuario && asiento.monto === 500 && asiento.llave === `aprobado:${ped.id}`,
      'otra persona lo aprueba: entra al libro a su nombre, con la llave aprobado:<pedido>, atado al pedido');
    ok((await v1(`select ajuste_equipo_usado($1::uuid)::int as n`, [otroUsuario])).n === 0, 'lo aprobado no cuenta en el tope de quien aprueba');
    ok(!(await M.RD.decidirAjuste(S2, ped.id, true, 'Otra vez')).ok && !(await M.RD.decidirAjuste(S2, ped.id, false, 'Ahora no')).ok && (await libro()) === L0 + 1000, 'decidido una vez: no se decide otra vez');
    ok(/ya se decidió|no se edita/.test((await falla(`update driver_adjust_requests set status = 'rejected' where id = $1::bigint`, [ped.id])) ?? ''), 'la base sola: un pedido decidido no cambia');
    const a4 = await M.RD.asientoDelEquipo(S, { repartidor: uOtroRep, clase: 'adjustment', centavos: 500, nota: 'Otro bono', llave: 'seg-a4' });
    const p4 = await v1(`select id::text as id from driver_adjust_requests where idempotency_key = 'equipo:seg-a4'`);
    const re = await M.RD.decidirAjuste(S2, p4.id, false, 'El motivo no alcanza');
    ok(a4.porAprobar && re.ok && (await libro()) === L0 + 1000 && (await v1(`select status, ledger_id from driver_adjust_requests where id = $1::bigint`, [p4.id])).status === 'rejected', 'rechazado: no entra al libro');
    const sobreSi = await M.RD.asientoDelEquipo({ ...S, id: otroUsuario }, { repartidor: uOtroRep, clase: 'adjustment', centavos: 2000, nota: 'Bono grande', llave: 'seg-a5' });
    const p5 = await v1(`select id::text as id from driver_adjust_requests where idempotency_key = 'equipo:seg-a5'`);
    const suyoMismo = await M.RD.decidirAjuste({ ...S, id: uOtroRep }, p5.id, true, 'Es para mí');
    ok(sobreSi.porAprobar && !suyoMismo.ok && /tuya/.test(suyoMismo.msg.es) && (await libro()) === L0 + 1000, 'nadie aprueba un ajuste a su propia cuenta');
    ok(!(await M.RD.decidirAjuste({ ...S2, puede: (a, b2) => a === 'tx' && b2 === 'ver' }, p5.id, true, 'Sin permiso')).ok && (await M.RD.ajustesPorAprobar({ ...S2, cities: ['alw'] }, uOtroRep)).length === 0,
      'sin «Transacciones › aprobar» no aprueba; de otra ciudad ni lo ve');
  } finally { await X.cerrar(); }
}


// Dos a la vez, con dos conexiones propias de la prueba (no la transacción del helper): lo que ya confirmó publicar() lo ven las dos; lo que confirma
// cada una lo deshace X.cerrar() con todo lo demás (la foto de la base). El segundo espera el candado (pg_stat_activity: «Lock») y no pasa el tope.
async function dosALaVez(o) {
  const { v1, opId, uOtroRep, admin, otras, Client } = o;
  console.log('\n1. Dos a la vez (dos conexiones): un solo link y un solo ajuste pasan');
  const con = async () => { const k = new Client({ connectionString: ENT.DBURL }); await k.connect(); otras.push(k); return k; };
  const [k1, k2] = [await con(), await con()];
  const pidDe = async (k) => (await k.query('select pg_backend_pid() as p')).rows[0].p;
  const esperando = async (pid) => { for (let i = 0; i < 40; i++) { if ((await v1(`select wait_event_type as w from pg_stat_activity where pid = $1`, [pid]))?.w === 'Lock') return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  const insLink = (k, h) => k.query(`insert into shipment_links (operation_id, city_id, role, token_hash, expires_at) values ($1::bigint, 'hzl', 'follow', $2, now() + interval '7 days')`, [opId, h]);
  const pidB = await pidDe(k2);
  await k1.query('begin'); await k2.query('begin');
  await insLink(k1, sha(`seg-a-${Date.now()}`));
  const pB = insLink(k2, sha(`seg-b-${Date.now()}`)).then(() => null, (e) => String(e.message));
  const bloq = await esperando(pidB);
  await k1.query('commit');
  const eB = await pB; await k2.query('rollback');
  ok(bloq && /envio: tope de links para seguir/.test(eB ?? '') && (await v1(`select count(*)::int as n from shipment_links where operation_id = $1::bigint and role = 'follow'`, [opId])).n === 4,
    `dos links a la vez con un lugar libre: uno nace, el otro espera el candado y no pasa (${eB ? eB.slice(0, 40) : 'pasó'})`);
  const L0 = (await v1(`select coalesce(sum(amount_cents), 0)::int as s from driver_ledger where user_id = $1::uuid`, [uOtroRep])).s;
  const insAj = (k, n) => k.query(`insert into driver_ledger (user_id, kind, amount_cents, idempotency_key, note, created_by) values ($1::uuid, 'adjustment', 600, $2, 'A la vez', $3::uuid)`, [uOtroRep, `equipo:seg-vez-${n}-${Date.now()}`, admin]);
  await k1.query('begin'); await k2.query('begin');
  await insAj(k1, 1);
  const pB2 = insAj(k2, 2).then(() => null, (e) => String(e.message));
  const bloq2 = await esperando(pidB);
  await k1.query('commit');
  const eB2 = await pB2; await k2.query('rollback');
  const L1 = (await v1(`select coalesce(sum(amount_cents), 0)::int as s from driver_ledger where user_id = $1::uuid`, [uOtroRep])).s;
  ok(bloq2 && /ajuste: pasa el tope del día/.test(eB2 ?? '') && L1 === L0 + 600, `dos ajustes de $6 a la vez con tope de $10: el segundo espera el candado de esa persona y no pasa (${eB2 ? eB2.slice(0, 40) : 'pasó'})`);
}

async function parteB() {
  console.log('\nB. Dos a la vez y las pantallas servidas (datos guardados que se deshacen)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
  const OUT = process.env.CAP9W12I3 || path.join(ENT.S, 'cap', '9w12i3');
  fs.mkdirSync(OUT, { recursive: true });
  const X = await ENV.prepararGuardado();
  let br = null; const otras = [];
  try {
    const { E, v1, suelta, nuevo, tramos, abrir, asignar, pide, admin, indep, uIndep, uOtroRep, P, lugar } = X;
    await RDM.encender(v1);
    const m = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [m1] = await tramos(m.id);
    await abrir(m.id, m1.id); await asignar(m1.id, indep);
    const links = [];
    for (let i = 0; i < 3; i++) links.push(await E.nuevoLink({ userId: pide }, m.numero, 'follow'));
    await config(suelta, 'envio_compartir_dia', 4);
    await config(suelta, 'reparto_ajuste_dia_cents', 1000);
    await suelta(`insert into driver_adjust_requests (user_id, city_id, amount_cents, note, idempotency_key, requested_by) values ($1::uuid, 'hzl', 2500, 'Bono por la semana de nieve', 'equipo:seg9w12i3-ui', $2::uuid)`, [uIndep, admin]);
    await X.publicar();

    await dosALaVez({ v1, opId: m.id, uOtroRep, admin, otras, Client });

    console.log('\n2. Las pantallas');
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn().catch(() => false)) return true; await dormir(250); } return false; };
    const err = [];
    br = await chromium.launch();
    const VIS = [['tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }]];
    const txt = async (pg) => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
    const sinScroll = async (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    // El link de «Compartir»: un link por dispositivo (se ata al primero que lo abre).
    const vistas = [['tel', 'es', links[0]], ['esc', 'es', links[1]], ['tel', 'en', links[2]]];
    for (const [corto, lang, lk] of vistas) {
      const ctx = await br.newContext({ ...VIS.find((v) => v[0] === corto)[1], locale: lang === 'en' ? 'en-US' : 'es-US' });
      await ctx.addCookies([{ name: 'tl_lang', value: lang, url: ENT.B }]);
      const pg = await ctx.newPage(); pg.on('pageerror', (e) => err.push(e.message));
      await pg.goto(`${ENT.B}/envio/${lk.token}`);
      const listo = await espera(async () => (/Inés P\./.test(await txt(pg)) && (lang === 'en' ? /\bWhen\b/i : /Cuándo/i).test(await txt(pg))));
      await dormir(400);
      await pg.screenshot({ path: path.join(OUT, `seguir-${corto}-${lang}.png`), fullPage: true });
      const t = await txt(pg), mal = /Church|tu casa|your place|Qué va|What's inside|Corolla|Toyota|\$\d|\b(?:E|M|MD)-\d{3,}/.exec(t)?.[0], ancho = await sinScroll(pg);
      ok(listo && !mal && ancho,
        `«Compartir» ${corto} ${lang}: el repartidor con su nombre corto y «${lang === 'en' ? 'When' : 'Cuándo'}»; ni calle, ni «tu casa», ni qué va, ni carro, ni precio, ni número; sin scroll de lado${listo && !mal && ancho ? '' : ` (listo ${listo}, «${mal ?? ''}», ancho ${ancho})`}`);
      await ctx.close();
    }
    // El 360° del repartidor con «Ajustes por aprobar»: lo pidió Ada; lo aprueba el admin de las pruebas (otra persona).
    const entrarAdmin = async (o, lang) => {
      const ctx = await br.newContext({ ...o, locale: lang === 'en' ? 'en-US' : 'es-US' });
      await ctx.addCookies([{ name: 'tl_lang', value: lang, url: ENT.B }]);
      const pg = await ctx.newPage(); pg.on('pageerror', (e) => err.push(e.message));
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      return { ctx, pg };
    };
    for (const [corto, o, lang] of [['tel', VIS[0][1], 'es'], ['tel', VIS[0][1], 'en'], ['esc', VIS[1][1], 'es']]) {
      const { ctx, pg } = await entrarAdmin(o, lang);
      await pg.goto(`${ENT.B}/admin/repartidores/${uIndep}`);
      const re = lang === 'en' ? /ADJUSTMENTS TO APPROVE · 1/ : /AJUSTES POR APROBAR · 1/;
      const listo = await espera(async () => re.test(await txt(pg)));
      // En el teléfono, el bloque a la vista (la barra de abajo es fija: en una captura de página entera taparía el medio); en la computadora, la página entera.
      await pg.getByText(re).first().evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {});
      await dormir(400);
      await pg.screenshot({ path: path.join(OUT, `ajuste-por-aprobar-${corto}-${lang}.png`), fullPage: corto === 'esc' });
      const t = await txt(pg);
      ok(listo && /\+\$25\.00/.test(t) && /Bono por la semana de nieve/.test(t) && (lang === 'en' ? /TO APPROVE/.test(t) : /POR APROBAR/.test(t)) && await sinScroll(pg), `360° ${corto} ${lang}: «Ajustes por aprobar» con el monto, la nota y quién lo pidió; sin scroll de lado`);
      if (corto === 'esc') {
        await pg.getByRole('button', { name: 'Aprobar', exact: true }).first().click();
        const modal = await espera(async () => /Aprobar el ajuste/.test(await txt(pg)));
        await pg.getByText('Revisé el motivo y está bien', { exact: true }).first().click();
        await dormir(300);
        await pg.screenshot({ path: path.join(OUT, `ajuste-aprobar-${corto}-es.png`), fullPage: false });
        await pg.getByRole('button', { name: 'Aprobar', exact: true }).last().click();
        const entro = await espera(async () => Number(sql(`select count(*) from driver_ledger where user_id = '${uIndep}' and idempotency_key like 'aprobado:%' and amount_cents = 2500`)) === 1);
        const p = sql(`select status || '|' || coalesce(decision_note, '') || '|' || (decided_by <> requested_by)::text from driver_adjust_requests where idempotency_key = 'equipo:seg9w12i3-ui'`);
        ok(modal && entro && p === 'approved|Revisé el motivo y está bien|true', `aprobar con nota desde el 360°: entra al libro y el pedido queda aprobado por otra persona (${p})`);
        ok(await espera(async () => !/AJUSTES POR APROBAR/.test(await txt(pg)), 8000), 'esperaba que dejara de verse «AJUSTES POR APROBAR»');
        await pg.screenshot({ path: path.join(OUT, `ajuste-aprobado-${corto}-es.png`), fullPage: true });
      }
      await ctx.close();
    }
    ok(err.length === 0, `sin errores de la página (${err.slice(0, 2).join(' · ') || 'ninguno'})`);
  } finally {
    for (const k of otras) await k.end().catch(() => {});
    if (br) await br.close();
    await X.cerrar();
  }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); if (!process.env.SEG9W12I3_SIN_PANTALLAS) await parteB(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${fallas ? '✗' : '✓'} seg9w12i3: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
