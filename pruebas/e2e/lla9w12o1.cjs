// 6 dic (9w-12o1) · Dos líneas de LAUNCH «→ 9w-12», de punta a punta contra la base de pruebas con los archivos REALES (apps/web/lib/llamada.ts,
// voz-proveedor.ts y canales-proveedor.ts con el SIMULADOR de Telnyx; mandao-cliente.ts y despacho_programados de 0304), cada parte en UNA transacción
// que se deshace al final.
//   A. «La llamada se toma solo por el número de quien llama» (revisión de seguridad 9w-12, B8) · Cada «Llamar» trae su PIN de 2 dígitos (del servidor; en
//      la base solo su huella con sal). Con el número verificado por la red (STIR/SHAKEN «A») se puentea como siempre; sin verificar («B», «C» o sin dato)
//      To'Latino contesta y pide el PIN: con el correcto se puentea, mal hasta el tope (Configuración) y cuelga; quien cuelga o no marca queda «bloqueada»;
//      con el PIN bien pero el viaje ya terminado, no se puentea; el intento de la app anterior (sin PIN) sin verificar, no se puentea; desde el link, igual.
//   B. «Una ida que espera la verificación puede salir pasada su ventana» (9w-12n1) · La ida programada que esperó al banco sale con su ventana corrida lo
//      que esperó (hasta 30 minutos), el cambio de estado lo dice y quien pidió recibe mandao_ida_corrida una vez; sin espera, nada cambia.
//   C. La pantalla servida (necesita el servidor: pruebas/servir/servir.sh): el PIN junto a «Llamar» en Mandao, en el link de la otra persona y en el
//      viaje del repartidor; 390 y 1440, ES y EN, con captura (LLA9W12O1_CAPTURAS=carpeta; si no, la salida de las pruebas). Lo escrito se confirma
//      para el servidor y se deshace al final (prepararGuardado).
// Uso: DATABASE_URL=… node pruebas/e2e/lla9w12o1.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { preparar: prepararLlamada } = require('../lib/llamada-prueba.cjs');
const { preparar, prepararGuardado } = require('../lib/envios-prueba.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
if (process.env.STRIPE_SECRET_KEY) { console.error('✗ esta prueba corre contra el simulador: quita STRIPE_SECRET_KEY'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

async function parteA() {
  let X = null;
  try {
    X = await prepararLlamada();
    const { L, V, CIF, suelta, v1, atrasar, config, telDe, mandaoAceptado, entregar, llamadas, ordenes, pide, uIndep, E } = X;
    const NUM = V.numeroVoz(), telInes = await telDe(uIndep);
    const fila = async (id) => v1(`select status, end_reason as motivo, pin_tries as intentos, pin_salt as sal, pin_hash as h, call_ref is not null as tomada from masked_calls where id = $1::bigint`, [id]);
    const ultima = async (leg) => (await llamadas(leg)).at(-1);
    // Muchas llamadas seguidas en el mismo viaje: las anteriores se corren 11 minutos atrás para no topar con «espera» (eso lo prueban lla9w6 y alrevesLlamada).
    const pedir = async () => { await atrasar(`update masked_calls set created_at = created_at - interval '11 minutes' where leg_id = $1::bigint`, [m.leg]); return L.pedirLlamada({ userId: uIndep }, m.leg, 'counterpart'); };
    const otroPin = (p) => String((Number(p) + 37) % 100).padStart(2, '0');

    await config('llamada_max_tramo', 20);
    console.log('\nA1. El PIN de cada «Llamar»');
    const m = await mandaoAceptado();
    const i1 = await pedir();
    const f1 = await fila((await ultima(m.leg)).id);
    ok(i1.ok && i1.numero === NUM && /^\d{2}$/.test(i1.pin), `«Llamar» devuelve el número de To'Latino y un PIN de 2 dígitos (${i1.ok ? 'PIN de 2' : i1.msg.es})`);
    ok(/^[a-f0-9]{32}$/.test(f1.sal) && f1.h === CIF.huella(`llamada-pin:${f1.sal}:${i1.pin}`) && f1.intentos === 0, 'en la base solo su huella con sal (HMAC con la llave de los datos), nunca el PIN');
    const cols = (await suelta(`select column_name from information_schema.columns where table_name = 'masked_calls' and column_name = any($1::text[]) order by 1`, [['pin_hash', 'pin_salt', 'pin_tries']])).rows.map((x) => x.column_name).join();
    ok(cols === 'pin_hash,pin_salt,pin_tries', `masked_calls guarda del PIN su huella, su sal y los intentos (${cols})`);
    const pines = new Set();
    for (let k = 0; k < 3; k++) { const r = await pedir(); if (r.ok) pines.add(r.pin); }
    await suelta(`select set_config('tl.llamada', '1', true)`);
    await suelta(`update masked_calls set status = 'expired' where leg_id = $1::bigint and status = 'intent'`, [m.leg]);
    await suelta(`select set_config('tl.llamada', '0', true)`);
    ok(pines.size >= 1 && [...pines].every((p) => /^\d{2}$/.test(p)), 'cada intento trae el suyo, del servidor');

    console.log('\nA2. Con el número verificado por la red («A»): como siempre');
    await pedir();
    let antes = V.ordenesSimulador().length;
    const s1 = await L.simularLlamada(telInes, { atestacion: 'A', segundos: 30 });
    ok(s1?.resultado === 'puenteada' && s1.estado === 'completed' && s1.pedidos === 0 && !ordenes(antes).some((x) => x.accion === 'gather_using_speak'), `puenteada sin pedir el PIN (${s1?.resultado}, ${s1?.pedidos})`);

    console.log('\nA3. Sin verificar («C»): To\'Latino pide el PIN');
    const i3 = await pedir();
    antes = V.ordenesSimulador().length;
    const s3 = await L.simularLlamada(telInes, { atestacion: 'C', pin: [i3.pin], segundos: 61 });
    const o3 = ordenes(antes).map((x) => x.accion).join(' → ');
    ok(s3?.resultado === 'puenteada' && s3.estado === 'completed' && s3.pedidos === 1 && o3.startsWith('answer → gather_using_speak → transfer'), `contesta, pide el PIN y con el correcto puentea (${o3})`);
    ok(ordenes(antes).filter((x) => x.accion === 'gather_using_speak').every((x) => !/\d/.test(x.texto ?? '') && /PIN/.test(x.texto ?? '') && /<lang xml:lang="en-US">/.test(x.texto ?? '')), 'lo que dice no lleva ningún número (ni el PIN ni un teléfono), en español y en inglés');
    ok(ordenes(antes).find((x) => x.accion === 'transfer')?.aHuella === CIF.huella(m.tel), 'el puente va a la persona que entrega, como siempre');

    console.log('\nA4. Sin dato de la red: mal una vez y bien la segunda');
    const i4 = await pedir();
    const s4 = await L.simularLlamada(telInes, { atestacion: null, pin: [otroPin(i4.pin), i4.pin] });
    const f4 = await fila((await ultima(m.leg)).id);
    ok(s4?.resultado === 'puenteada' && s4.pedidos === 2 && f4.intentos === 1 && f4.status === 'completed', `«otra vez» y puentea con el correcto (${s4?.resultado}, ${s4?.pedidos} pedidos, ${f4.intentos} mal)`);

    console.log('\nA5. Quien falsifica el número: el PIN mal hasta el tope y cuelga');
    const i5 = await pedir();
    antes = V.ordenesSimulador().length;
    const malo = otroPin(i5.pin);
    const s5 = await L.simularLlamada(telInes, { atestacion: 'B', pin: [malo, malo, malo, i5.pin] });
    const f5 = await fila((await ultima(m.leg)).id);
    const o5 = ordenes(antes).map((x) => x.accion);
    ok(s5?.resultado === 'pin_fin' && f5.status === 'blocked' && f5.motivo === 'pin_malo' && f5.intentos === 3 && s5.pedidos === 3, `3 veces mal: «bloqueada: pin_malo» (${s5?.resultado}, ${f5.status}/${f5.motivo}, ${f5.intentos})`);
    ok(!o5.includes('transfer') && o5.at(-1) === 'hangup', 'nunca se puentea y To\'Latino cuelga');
    const s5b = await L.simularLlamada(telInes, { atestacion: 'A' });
    ok(s5b?.resultado === 'sin_intento', 'el intento ya se usó: marcar otra vez (aunque sea verificado) no puentea');

    console.log('\nA6. El tope sale de Configuración');
    await config('llamada_pin_intentos', 1);
    const i6 = await pedir();
    const s6 = await L.simularLlamada(telInes, { atestacion: 'C', pin: [otroPin(i6.pin), i6.pin] });
    ok(s6?.resultado === 'pin_fin' && s6.pedidos === 1 && (await fila((await ultima(m.leg)).id)).motivo === 'pin_malo', `con 1 intento, la primera mal cuelga (${s6?.pedidos})`);
    await config('llamada_pin_intentos', 3);

    console.log('\nA7. Cuelga, no marca o tarda');
    await pedir();
    const s7 = await L.simularLlamada(telInes, { atestacion: 'C', pin: [] });
    const f7 = await fila((await ultima(m.leg)).id);
    ok(s7?.resultado === 'colgo_pin' && f7.status === 'blocked' && f7.motivo === 'colgo_pin', `colgó esperando el PIN: «bloqueada: colgo_pin» (${f7.status}/${f7.motivo})`);
    await pedir();
    const s7b = await L.simularLlamada(telInes, { atestacion: 'C', pin: ['', '', ''] });
    ok(s7b?.resultado === 'pin_fin' && (await fila((await ultima(m.leg)).id)).motivo === 'pin_malo', 'no marcó nada a tiempo, tres veces: cuenta como mal y cuelga');
    // Una llamada que espera el PIN y se queda (sin más eventos): el barrido la cierra a los 3 minutos.
    await pedir();
    const ev = V.eventoSimulado('call.initiated', { call_control_id: 'v3:sim-quieta-9w12o1-0001', direction: 'incoming', from: telInes, to: NUM, state: 'parked', shaken_stir_attestation: 'C', shaken_stir_validated: false });
    await L.recibirEventoVoz(ev.cuerpo, ev.firma, ev.hora);
    const q = await ultima(m.leg);
    ok(q.status === 'pin', `entró sin verificar: espera el PIN («pin», ${q.status})`);
    await atrasar(`update masked_calls set claimed_at = now() - interval '4 minutes' where id = $1::bigint`, [q.id]);
    const b = await L.barrerLlamadas();
    const fq = await fila(q.id);
    ok(b.cerradas >= 1 && fq.status === 'blocked' && fq.motivo === 'pin_sin_marcar', `el barrido la cierra: «bloqueada: pin_sin_marcar» (${fq.status}/${fq.motivo})`);

    console.log('\nA8. Desde el link de la otra persona');
    const lk = await E.nuevoLink({ userId: pide }, m.numero, 'counterpart');
    await E.verLink(lk.token, 'dispositivo-de-rosa-9w12o1-01');
    const i8 = await L.pedirLlamadaDesdeLink(lk.token, 'dispositivo-de-rosa-9w12o1-01', m.leg);
    antes = V.ordenesSimulador().length;
    const s8 = await L.simularLlamada(m.tel, { atestacion: 'C', pin: [i8.pin] });
    ok(i8.ok && /^\d{2}$/.test(i8.pin) && s8?.resultado === 'puenteada' && ordenes(antes).find((x) => x.accion === 'transfer')?.aHuella === CIF.huella(telInes), 'su «Llamar» trae su PIN; sin verificar lo pide y con el correcto la puentea con Inés');

    console.log('\nA9. El intento de la app anterior (sin PIN) y sin verificar');
    await suelta(`select llamada_intentar($1::bigint, 'driver', 'counterpart', $2::uuid, $3, 'simulador')`, [m.leg, uIndep, CIF.huella(telInes)]);
    antes = V.ordenesSimulador().length;
    const s9 = await L.simularLlamada(telInes, { atestacion: 'C', pin: ['12'] });
    const f9 = await ultima(m.leg);
    ok(s9?.resultado !== 'puenteada' && !ordenes(antes).some((x) => x.accion === 'transfer') && f9.status === 'blocked' && f9.motivo === 'sin_pin', `no se puentea: «bloqueada: sin_pin» (${s9?.resultado}, ${f9.status}/${f9.motivo})`);

    console.log('\nA10. El PIN bien, pero el viaje terminó mientras tanto');
    const i10 = await pedir();
    const ev10 = V.eventoSimulado('call.initiated', { call_control_id: 'v3:sim-tarde-9w12o1-0001', direction: 'incoming', from: telInes, to: NUM, state: 'parked', shaken_stir_attestation: 'C', shaken_stir_validated: false });
    await L.recibirEventoVoz(ev10.cuerpo, ev10.firma, ev10.hora);
    const k10 = await ultima(m.leg);
    await entregar(m.leg);
    antes = V.ordenesSimulador().length;
    const g10 = V.eventoSimulado('call.gather.ended', { call_control_id: 'v3:sim-tarde-9w12o1-0001', direction: 'incoming', client_state: V.estadoCliente({ p: k10.id }), digits: i10.pin, status: 'valid' });
    await L.recibirEventoVoz(g10.cuerpo, g10.firma, g10.hora);
    const f10 = await fila(k10.id);
    ok(f10.status === 'blocked' && f10.motivo === 'viaje_terminado' && !ordenes(antes).some((x) => x.accion === 'transfer') && ordenes(antes).at(-1)?.accion === 'hangup', `con el PIN bien se vuelve a mirar todo: el viaje terminó, no se puentea (${f10.status}/${f10.motivo})`);
  } catch (e) {
    ok(false, `se cortó (A): ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
}

async function parteB() {
  let X = null;
  try {
    X = await preparar();
    const { v1, suelta, atrasar, falla } = X;
    const Km = await montarMandao(X);
    await suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const { H, AVISOS, contacto, pedir, legs } = Km;
    const pide = X.pide, dir = await Km.casa(pide);
    const programados = async () => (await suelta(`select leg_id::text as l from despacho_programados()`)).rows.map((x) => x.l);
    const enUnDia = async (dias, hora) => {
      const v = await v1(`select ((current_date + $1::int) + $2::time) at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`, [dias, hora]);
      return { desde: new Date(v.d).toISOString(), hasta: new Date(new Date(v.d).getTime() + 3600_000).toISOString() };
    };
    const yaToca = (numero) => atrasar(`update shipments s set window_start = now() + interval '5 minutes', window_end = now() + interval '65 minutes' from operations o where o.id = s.operation_id and o.number = $1`, [numero]);
    const ventana = async (numero) => v1(`select extract(epoch from s.window_start)::bigint as d, extract(epoch from s.window_end)::bigint as h from shipments s join operations o on o.id = s.operation_id where o.number = $1`, [numero]);
    const estado = async (leg) => (await v1(`select status from delivery_legs where id = $1::bigint`, [leg])).status;
    const espera = async (leg) => v1(`select released_at is not null as salio, shift_min as min, notified_at is not null as avisada from delivery_leg_waits where leg_id = $1::bigint`, [leg]);
    const cobro = async (leg) => v1(`select c.id::text, c.status from leg_charges c where c.leg_id = $1::bigint and c.kind = 'leg' order by c.id desc limit 1`, [leg]);
    let nV = 0;
    const verificacion = async (cobroId, minutos) => {
      const c = await v1(`select pi, amount_cents as monto from leg_charges where id = $1::bigint`, [cobroId]);
      await suelta(`insert into payment_actions (pi, base_idem, idem, user_id, city_id, kind, amount_cents, expires_at)
        values ($1, $2, $3, $4::uuid, 'hzl', 'en_sesion', $5, now() + ($6 || ' minutes')::interval)
        on conflict (pi) do update set expires_at = excluded.expires_at`, [c.pi, `tramo-${cobroId}`, `tramo-${cobroId}-n${++nV}`, pide, c.monto, String(minutos)]);
    };
    let hora = 13;
    const programadoConVuelta = async (nombre) => {
      const c = await contacto(pide, nombre);
      let n = 0;
      H.alRetener = async (o) => (o.meta.kind === 'leg' && ++n === 2 ? { ok: true, estado: 'accion', pi: `pi_3ds_${o.idem}` } : null);
      let r;
      try { ({ r } = await pedir(pide, Km.base(pide, c, dir, { vuelta: true, cuando: 'later', ventana: await enUnDia(2, `${hora++}:00`) }))); } finally { H.alRetener = null; }
      if (!r.ok) throw new Error(`pedir: ${r.msg.es}`);
      const [ida, dos] = await legs(r.numero);
      const cv = await cobro(dos.id);
      await verificacion(cv.id, 10);
      await yaToca(r.numero);
      return { numero: r.numero, ida: ida.id, dos: dos.id, cv };
    };
    const confirmar = (cv) => suelta(`update leg_charges set status = 'held', failure_code = null where id = $1::bigint and status = 'pending'`, [cv.id]);

    console.log('\nB1. La ida espera 12 minutos al banco: su ventana se corre 12 minutos y se avisa');
    const a = await programadoConVuelta('Ana Corre');
    ok(!(await programados()).includes(a.ida) && (await espera(a.ida))?.salio === false, 'el despacho no la abre y anota desde cuándo espera');
    await programados();
    ok((await suelta(`select count(*)::int as n from delivery_leg_waits where leg_id = $1::bigint`, [a.ida])).rows[0].n === 1, 'una sola fila por tramo, aunque el despacho pase otra vez');
    await atrasar(`update delivery_leg_waits set held_at = now() - interval '12 minutes 20 seconds' where leg_id = $1::bigint`, [a.ida]);
    const va = await ventana(a.numero);
    await confirmar(a.cv);
    ok((await programados()).includes(a.ida) && ['searching', 'offered'].includes(await estado(a.ida)), 'confirmada: la ida sale');
    const va2 = await ventana(a.numero), ea = await espera(a.ida);
    ok(va2.d - va.d === 720 && va2.h - va.h === 720 && ea.salio && ea.min === 12, `la ventana entera se corre 12 minutos (inicio +${(va2.d - va.d) / 60}, fin +${(va2.h - va.h) / 60}; anotado ${ea.min})`);
    const nota = (await v1(`select note from delivery_leg_events where leg_id = $1::bigint and to_status = 'searching' order by id desc limit 1`, [a.ida])).note;
    ok(/se corrió 12 min/.test(nota), `el cambio de estado lo dice («${nota}»)`);
    const n0 = AVISOS.length;
    const av = await Km.M.avisarIdasCorridas();
    const avA = AVISOS.slice(n0).filter((x) => x[1] === 'mandao_ida_corrida');
    ok(av >= 1 && avA.length === 1 && avA[0][0] === pide && avA[0][2].numero === a.numero && avA[0][2].min === 12 && /\d:\d\d/.test(avA[0][2].desde.es) && /\d:\d\d/.test(avA[0][2].hasta.en) && avA[0][3].unaVez === `mdo-ida-corrida:${a.ida}`,
      `quien pidió recibe «sale un poco más tarde» con la hora nueva (${avA[0]?.[2]?.desde?.es}–${avA[0]?.[2]?.hasta?.es})`);
    const n1 = AVISOS.length;
    await Km.M.avisarIdasCorridas();
    ok(AVISOS.length === n1 && (await espera(a.ida)).avisada, 'una vez: queda anotado avisado');

    console.log('\nB2. Esperó 50 minutos: se corre como mucho 30');
    const b = await programadoConVuelta('Beto Tope');
    await programados();
    await atrasar(`update delivery_leg_waits set held_at = now() - interval '50 minutes' where leg_id = $1::bigint`, [b.ida]);
    const vb = await ventana(b.numero);
    await confirmar(b.cv);
    await programados();
    const vb2 = await ventana(b.numero);
    ok(vb2.d - vb.d === 1800 && (await espera(b.ida)).min === 30, `30 minutos (+${(vb2.d - vb.d) / 60})`);

    console.log('\nB3. Sin espera que contar, nada cambia');
    const c = await programadoConVuelta('Ceci Rapida');
    await programados();
    const vc = await ventana(c.numero);
    await confirmar(c.cv);
    await programados();
    const vc2 = await ventana(c.numero), n2 = AVISOS.length;
    await Km.M.avisarIdasCorridas();
    ok(vc2.d === vc.d && (await espera(c.ida)).min === 0 && !AVISOS.slice(n2).some((x) => x[2]?.numero === c.numero), 'confirmada al momento: la ventana sigue igual y no hay aviso');
    const c0 = await contacto(pide, 'Dani Sin Vuelta');
    const { r: rd } = await pedir(pide, Km.base(pide, c0, dir, { cuando: 'later', ventana: await enUnDia(2, `${hora++}:00`) }));
    await yaToca(rd.numero);
    const [idd] = await legs(rd.numero);
    ok((await programados()).includes(idd.id) && !(await espera(idd.id)), 'control: un Mandao programado sin vuelta sale como siempre (sin fila de espera)');

    console.log('\nB4. Nadie más corre la ventana');
    const e = await programadoConVuelta('Eva Mano');
    const fm = await falla(`update shipments s set window_start = s.window_start + interval '10 minutes', window_end = s.window_end + interval '10 minutes' from operations o where o.id = s.operation_id and o.number = $1`, [e.numero]);
    ok(/la ventana la escoge la otra persona/.test(fm ?? ''), `a mano, sin la marca del despacho: no (${(fm ?? 'pasó').slice(0, 60)})`);
  } catch (e) {
    ok(false, `se cortó (B): ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar().catch(() => {});
  }
}

async function parteC() {
  console.log('\nC. La pantalla servida: el PIN junto a «Llamar» (390 y 1440, ES y EN)');
  const { chromium } = require('playwright');
  const OUT = process.env.LLA9W12O1_CAPTURAS ? `${process.env.LLA9W12O1_CAPTURAS.replace(/\/$/, '')}/` : path.join(ENT.OUT, 'lla9w12o1') + '/';
  fs.mkdirSync(OUT, { recursive: true });
  const B = ENT.B;
  const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
  const api = (pg, u, b) => pg.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
  const entrar = async (pg, tel) => { await pg.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(pg, '/api/cuenta/codigo', { telefono: tel }); await api(pg, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const espera = async (f, ms = 20000) => { const t1 = Date.now(); while (Date.now() - t1 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
  const X = await prepararGuardado();
  let br = null;
  try {
    const { suelta, v1, nuevo, tramos, lugar, P, pide, uIndep, publicar } = X;
    await suelta(`insert into feature_flags (key, enabled) values ('reparto.llamada_oculta', false) on conflict (key) do nothing`);
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.llamada_oculta'`);
    const m = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St'), otra: { nombre: 'Rosa Gómez', telefono: await require('../lib/telefono-libre.cjs').telNuevo((q, p) => v1(q, p)), lugar: lugar(P.norte) } });
    if (!m.ok) throw new Error(`crear: ${m.msg.es}`);
    const [t] = await tramos(m.id);
    const c = await X.abrir(m.id, t.id); if (!c.ok) throw new Error(`abrir: ${c.msg.es}`);
    const a = await X.asignar(t.id, X.indep); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
    const lk = await X.E.nuevoLink({ userId: pide }, m.numero, 'counterpart');
    if (!lk.ok) throw new Error(`link: ${lk.msg.es}`);
    await publicar();
    const tel10 = async (u) => (await v1(`select right(phone, 10) as t from users where id = $1::uuid`, [u])).t;
    const telPide = await tel10(pide), telInes = await tel10(uIndep);
    const huellas = async () => (await v1(`select count(*)::int as n from masked_calls k where k.leg_id = $1::bigint and k.pin_hash is not null`, [t.id])).n;
    br = await chromium.launch();
    const VISTAS = [
      ['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, false],
      ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'es-US' }, false],
      ['teléfono en inglés', 'tel-en', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' }, true]];
    let dispositivo = null;   // el link vale en UN teléfono: las tres vistas, con las cookies del primero que lo abrió
    for (const [pantalla, ruta, tel] of [['Mandao (quien pidió)', 'mandao', telPide], ['el link de la otra persona', 'link', null], ['el viaje del repartidor', 'repartidor', telInes]]) {
      if (ruta === 'repartidor') {
        // Escribirle o llamarle aparece en la puerta («Llegué al lugar»): el tramo se pone ahí (sin la geocerca de la app; lo deshace cerrar()).
        await X.atrasar(`update delivery_legs set status = 'at_pickup', status_at = now() where id = $1::bigint`, [t.id]);
        await publicar();
      }
      for (const [nom, corto, o, en] of VISTAS) {
        const ctx = await br.newContext(ruta === 'link' && dispositivo ? { ...o, storageState: dispositivo } : o), pg = await ctx.newPage();
        if (en) await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
        // El marcador (tel:) no se abre en la prueba: se anota a dónde iría.
        await pg.addInitScript(() => { window.__tel = null; document.addEventListener('click', (e) => { const x = e.target.closest?.('a[href^="tel:"]'); if (x) { window.__tel = x.getAttribute('href'); e.preventDefault(); } }, true); });
        if (tel) await entrar(pg, tel);
        await pg.goto(B + (ruta === 'mandao' ? `/mandao?n=${m.numero}` : ruta === 'link' ? lk.ruta : '/repartidor'), { waitUntil: 'domcontentloaded', timeout: 60000 });
        const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
        const L = en ? 'Call' : 'Llamar';
        const boton = ruta === 'repartidor' ? pg.getByRole('button', { name: en ? /^Call the / : /^Llamar a / }) : pg.getByRole('button', { name: L, exact: true });
        const hay = await espera(async () => (await boton.count()) > 0);
        if (!hay) { ok(false, `${pantalla} · ${nom}: no encontré «${L}»`); await pg.screenshot({ path: `${OUT}${ruta}-sin-boton-${corto}.png`, fullPage: true }); await ctx.close(); continue; }
        const antes = await huellas();
        await pg.route('**/*', (r) => r.request().url().startsWith('tel:') ? r.abort() : r.continue());
        await boton.first().click().catch(() => null);
        const re = /PIN(?: de esta llamada:| for this call:)? (\d{2})/;
        const visto = await espera(async () => re.test(await txt()), 15000);
        const pin = (await txt()).match(re)?.[1];
        await pg.waitForTimeout(400);
        if (ruta !== 'repartidor') await pg.locator('[data-pin-llamada]').first().scrollIntoViewIfNeeded().catch(() => null);
        await pg.screenshot({ path: `${OUT}${ruta}-pin-${corto}.png` });
        const k = await v1(`select pin_salt as sal, pin_hash as h from masked_calls k where k.leg_id = $1::bigint order by k.id desc limit 1`, [t.id]);
        ok(visto && /^\d{2}$/.test(pin ?? '') && (await huellas()) === antes + 1 && k.h === X.CIF.huella(`llamada-pin:${k.sal}:${pin}`),
          `${pantalla} · ${nom}: tras «${L}», el PIN del servidor a la vista (${pin ? 'PIN de 2' : 'sin PIN'}; en la base solo su huella)`);
        ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${pantalla} · ${nom}: sin scroll horizontal`);
        if (ruta === 'link' && !dispositivo) dispositivo = await ctx.storageState();
        await ctx.close();
        // Cada «Llamar» de esta parte deja su intento: se vencen para que el siguiente no tope con «espera».
        await X.atrasar(`update masked_calls set created_at = created_at - interval '11 minutes', status = case when status = 'intent' then 'expired' else status end where leg_id = $1::bigint`, [t.id]);
        await publicar();
      }
    }
  } catch (e) {
    ok(false, `se cortó (C): ${e.stack || e.message}`);
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  await parteA();
  await parteB();
  await parteC();
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
