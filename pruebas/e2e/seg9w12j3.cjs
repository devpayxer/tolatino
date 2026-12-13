// 5 dic (9w-12j3; LAUNCH «Límite por IP para abrir y actuar sobre links de Envíos y Mandao», «Los ajustes de saldo por aprobar no vencen», «No hay una cola
// global "Ajustes por aprobar"» y «Repetir la llave de un pedido de ajuste ya cerrado») · De punta a punta. Dos partes:
//   A. LOS ARCHIVOS REALES (lib/link-ip.ts, app/envio/[token]/acciones.ts, lib/repartidor-dinero.ts, lib/admin-ajustes.ts) en UNA transacción que se deshace:
//      1. La conexión: la red de la IP (IPv4 entera, IPv6 su /64), solo su huella con la llave (nunca la IP), sin IP no hay tope por conexión.
//      2. Intentos fallidos por conexión en la hora (link_ip_fallos_hora): con el tope lleno esa conexión no abre, ni confirma, ni llama, ni con un link
//         bueno; otra conexión sí; la misma red /64 de IPv6 cuenta junta. Acciones por minuto (link_ip_acciones_min). Si la base no responde, no pasa.
//         La purga (2 horas). La base sola: una «huella» que no es una huella no entra.
//      3. Los ajustes por aprobar vencen (reparto_ajuste_vence_dias): el vencido no sale en «por aprobar», no se aprueba (ni por la app ni a mano en la
//         base), queda «vencido» (estado, sin borrar) con su auditoría; el barrido (ajustes_vencer); repetir la llave dice lo que de verdad pasó.
//      4. La cola global (colaAjustes): el permiso, las ciudades, «lo pediste tú» y «es tu cuenta», los filtros, las cifras y el cursor.
//   B. CON DATOS GUARDADOS (prepararGuardado: lo confirmado se deshace al final), las pantallas servidas a 390 y a 1440 (ES y EN): Transacciones › Ajustes
//      por aprobar (aprobar con nota desde la cola; lo que pidió quien mira no se le ofrece) y el link con la conexión en espera (X-Real-IP, como nginx).
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/seg9w12j3.cjs  (con correr.mjs --servir). Capturas en $CAP9W12J3 (por defecto <salida>/cap/9w12j3/).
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
const inventado = () => randomBytes(16).toString('base64url');
// IPs de documentación (RFC 5737 y RFC 3849): nunca son de nadie.
const IP_A = '203.0.113.7', IP_B = '198.51.100.23', IP_C = '192.0.2.44';

async function parteA() {
  console.log('A. Los archivos reales, en una transacción que se deshace');
  const X = await ENV.preparar();
  try {
    const { B, E, CIF, v1, suelta, falla, atrasar, nuevo, tramos, abrir, asignar, pide, otroUsuario, admin, indep, uIndep, uOtroRep, P, lugar } = X;
    let ip = null, disp = null;
    const LIP = cargar('apps/web/lib/link-ip.ts', { './db': B, './cifrado': CIF, 'next/headers': { headers: async () => new Map([['x-real-ip', ip]]) } });   // 9w-12k1: la IP sale solo de X-Real-IP
    const TOP = cargar('apps/web/lib/topes.ts', { './db': B, './cifrado': CIF });
    const LK = cargar('apps/web/app/envio/[token]/acciones.ts', { '@/lib/reparto-etapa': cargar('apps/web/lib/reparto-etapa.ts', { './db': B }),   // 9dd-5 · la etapa la dice la base (la semilla de pruebas: 2)
      '@/lib/cuenta': { dispositivo: async () => disp },
      '@/lib/llamada': { pedirLlamadaDesdeLink: async () => ({ ok: true, numero: '+15705550100' }) }, '@/lib/mandao-vista': { ventanaISO: () => null },
      '@/lib/topes': TOP, 'next/headers': { headers: async () => new Map([['user-agent', 'Mozilla/5.0 (iPhone)']]) }, '@/lib/reparto-envios': E, '@/lib/link-ip': LIP });
    const huellaDe = async (x) => { ip = x; return LIP.conexionLink(); };

    console.log('\n1. La conexión: su red y solo su huella');
    ok(LIP.redDeIp(IP_A) === 'v4:203.0.113.7' && LIP.redDeIp(`::ffff:${IP_A}`) === 'v4:203.0.113.7', 'IPv4 entera (también escrita como IPv6)');
    ok(LIP.redDeIp('2001:db8:1:2::abcd') === 'v6:2001:db8:1:2::/64' && LIP.redDeIp('2001:0db8:0001:0002:ffff:0:0:1') === 'v6:2001:db8:1:2::/64' && LIP.redDeIp('2001:db8:1:3::1') === 'v6:2001:db8:1:3::/64',
      'IPv6: su red /64 (la misma casa o teléfono, la misma red; otra /64, otra)');
    ok(['', 'hola', '999.1.1.1', '1.2.3', '2001:db8::1::2', '1:2:3:4:5:6:7:8:9', 'g::1'].every((x) => LIP.redDeIp(x) === null), 'lo que no es una IP: nada');
    const hA = await huellaDe(IP_A), hA6 = await huellaDe('2001:db8:1:2::abcd'), hA6b = await huellaDe('2001:db8:1:2::9999'), hB6 = await huellaDe('2001:db8:1:3::1');
    ok(/^[0-9a-f]{64}$/.test(hA ?? '') && hA !== sha(`link-ip:v4:${IP_A}`) && hA !== sha(IP_A), 'la huella es de 64 hex y lleva la llave (no es el sha256 de la IP: no se adivina)');
    ok(hA6 === hA6b && hA6 !== hB6, 'dos IPv6 de la misma /64: la misma huella; otra /64: otra');
    ok((await huellaDe(null)) === null && (await LIP.conexionPasa(null, true)) === 'ok', 'sin IP (sin nginx delante): no hay tope por conexión');
    // Revisión de 9w-12j3 · En producción una petición sin IP (o con una que no se entiende) no queda sin tope: comparte la huella «sin-ip» y su tope.
    // (La llave de producción es obligatoria: la del entorno de pruebas, ENT.sec, sirve aquí.)
    const entornoAntes = process.env.TOLATINO_ENTORNO;
    ENT.sec('DATOS_SECRET');
    process.env.TOLATINO_ENTORNO = 'produccion';
    let hSin = null, hRara = null, hConIp = null, pasaSin = null;
    try { hSin = await huellaDe(null); hRara = await huellaDe('no-es-una-ip'); hConIp = await huellaDe(IP_A); pasaSin = await LIP.conexionPasa(hSin, false); }
    finally { if (entornoAntes === undefined) delete process.env.TOLATINO_ENTORNO; else process.env.TOLATINO_ENTORNO = entornoAntes; }
    ok(/^[0-9a-f]{64}$/.test(hSin ?? '') && hSin === hRara && hSin !== hConIp && pasaSin === 'ok', 'en producción, sin IP (o con una que no se entiende) hay tope igual: una huella compartida que la base cuenta');
    ok(/huella inválida/.test((await falla(`select link_ip_fallo($1)`, [IP_A])) ?? '') && /huella inválida/.test((await falla(`select link_ip_pasa($1, true)`, ['abc'])) ?? ''),
      'la base sola: una IP en claro (o cualquier cosa que no sea una huella) no entra');

    console.log('\n2. Intentos fallidos por conexión en la hora');
    await config(suelta, 'link_ip_fallos_hora', 5);
    await config(suelta, 'link_ip_acciones_min', 30);
    const m = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [m1] = await tramos(m.id);
    await abrir(m.id, m1.id); await asignar(m1.id, indep);
    const lks = [];
    for (let i = 0; i < 3; i++) lks.push(await E.nuevoLink({ userId: pide }, m.numero, 'follow'));
    ip = IP_A; disp = 'dispositivo-j3-a-00000001';
    const malos = [];
    for (let i = 0; i < 5; i++) malos.push(await LK.lkAbrir(inventado()));
    ok(malos.every((r) => !r.ok && !r.espera), 'cinco links inventados desde una conexión: no abren (sin decir por qué)');
    const fallosA = (await v1(`select coalesce(sum(n), 0)::int as n from link_ip_counts where ip_hash = $1 and kind = 'fallo'`, [hA])).n;
    ok(fallosA === 5, `la base cuenta 5 intentos fallidos de esa conexión (${fallosA})`);
    const bueno = await LK.lkAbrir(lks[0].token);
    ok(!bueno.ok && bueno.espera?.es === 'Muchos intentos desde esta conexión. Espera una hora e intenta otra vez.' && /Wait an hour/.test(bueno.espera.en),
      `con el tope lleno, ni un link bueno abre desde esa conexión, y se dice en palabras («${bueno.espera?.es ?? 'abrió'}»)`);
    const libre = await v1(`select device_hash from shipment_links where token_hash = $1`, [sha(lks[0].token)]);
    ok(libre && libre.device_hash === null, 'y el link no quedó atado a nadie');
    const cf = await LK.lkConfirmar(lks[0].token, {}), ll = await LK.lkLlamar(lks[0].token, String(m1.id));
    ok(!cf.ok && /Espera una hora/.test(cf.msg.es) && !ll.ok && /Espera una hora/.test(ll.msg.es), 'tampoco confirma ni llama');
    ip = IP_B; disp = 'dispositivo-j3-b-00000002';
    const otra = await LK.lkAbrir(lks[0].token);
    ok(otra.ok, 'otra conexión: el mismo link abre (el tope es de la conexión, no del link)');
    const ajeno = await LK.lkConfirmar(lks[1].token, {});
    ok(!ajeno.ok && /ya no sirve/.test(ajeno.msg.es) && (await v1(`select coalesce(sum(n), 0)::int as n from link_ip_counts where ip_hash = $1 and kind = 'fallo'`, [await huellaDe(IP_B)])).n === 1,
      'confirmar un link que no es de este teléfono: «ya no sirve» y suma un intento fallido a su conexión');
    ip = IP_B;
    const llInv = await LK.lkLlamar(inventado(), String(m1.id));
    ok(!llInv.ok && (await v1(`select coalesce(sum(n), 0)::int as n from link_ip_counts where ip_hash = $1 and kind = 'fallo'`, [await huellaDe(IP_B)])).n === 2, 'llamar con un link inventado también suma');
    // IPv6: la misma /64 cuenta junta.
    disp = 'dispositivo-j3-c-00000003';
    for (let i = 0; i < 5; i++) { ip = `2001:db8:1:2::${(i + 1).toString(16)}`; await LK.lkAbrir(inventado()); }
    ip = '2001:db8:1:2::ffff';
    const v6 = await LK.lkAbrir(lks[2].token);
    ip = '2001:db8:1:3::1';
    const v6otra = await LK.lkAbrir(lks[2].token);
    ok(!v6.ok && !!v6.espera && v6otra.ok, 'IPv6: cinco direcciones de la misma /64 llenan el tope de esa red; otra /64 abre');

    console.log('\n3. Acciones por minuto y la purga');
    await config(suelta, 'link_ip_acciones_min', 5);
    ip = IP_C; disp = 'dispositivo-j3-b-00000002';
    const seguidas = [];
    for (let i = 0; i < 6; i++) seguidas.push(await LK.lkAbrir(lks[0].token));
    ok(seguidas.slice(0, 5).every((r) => r.ok) && !seguidas[5].ok && seguidas[5].espera?.es === 'Muchos intentos seguidos. Espera un minuto.', `cinco acciones en un minuto pasan; la sexta espera un minuto («${seguidas[5].espera?.es ?? 'pasó'}»)`);
    const cnf = await LK.lkConfirmar(lks[0].token, {});
    ok(!cnf.ok && /Espera un minuto/.test(cnf.msg.es), 'confirmar también cuenta en las acciones de esa conexión');
    await config(suelta, 'link_ip_acciones_min', 30);
    const filas = await suelta(`select ip_hash, kind, n from link_ip_counts`);
    ok(filas.rows.length > 0 && filas.rows.every((r) => /^[0-9a-f]{64}$/.test(r.ip_hash) && ['accion', 'fallo'].includes(r.kind)) && !/203\.0\.113|198\.51\.100|192\.0\.2|2001:db8/.test(JSON.stringify(filas.rows)),
      `en link_ip_counts solo huellas y cuentas (${filas.rows.length} filas), ninguna IP`);
    ok((await v1(`select count(*)::int as n from information_schema.columns where table_name = 'link_ip_counts' and column_name not in ('ip_hash', 'kind', 'window_start', 'n')`)).n === 0,
      'la tabla no tiene dónde guardar una IP, una cuenta ni un teléfono');
    await suelta(`update link_ip_counts set window_start = window_start - interval '3 hours' where ip_hash = $1`, [hA]);
    const purgadas = await LIP.purgarConexiones();
    ip = IP_A; disp = 'dispositivo-j3-a-00000001';
    const vuelve = await LK.lkAbrir(lks[1].token);
    const quedan = (await v1(`select count(*)::int as n from link_ip_counts where ip_hash = $1 and kind = 'fallo'`, [hA])).n;
    ok(purgadas >= 2 && quedan === 0 && vuelve.ok, `la purga quita lo de más de 2 horas (${purgadas}) y esa conexión vuelve a abrir (quedan ${quedan} fallos; abre ${vuelve.ok}${vuelve.espera ? ` «${vuelve.espera.es}»` : ''})`);
    const LIPcaida = cargar('apps/web/lib/link-ip.ts', { './db': { db: () => ({ query: async () => { throw new Error('sin base'); } }) }, './cifrado': CIF, 'next/headers': { headers: async () => new Map([['x-real-ip', IP_A]]) } });
    ok((await LIPcaida.conexionPasa(hA, true)) === 'fallos', 'si la base no responde, la conexión no pasa (cerrado)');

    console.log('\n4. Los ajustes por aprobar vencen');
    const M = RDM.montar(B);
    const S = { id: admin, role: 'admin', cities: [], puede: () => true }, S2 = { ...S, id: otroUsuario };
    const libro = async (u = uOtroRep) => (await v1(`select coalesce(sum(amount_cents), 0)::int as s from driver_ledger where user_id = $1::uuid`, [u])).s;
    const pedido = async (llave) => v1(`select id::text as id, status, decided_by::text as quien, decided_at, decision_note as nota, ledger_id from driver_adjust_requests where idempotency_key = $1`, [`equipo:${llave}`]);
    const pedir = async (llave, centavos, quien = S, rep = uOtroRep) => M.RD.asientoDelEquipo(quien, { repartidor: rep, clase: 'adjustment', centavos, nota: `Bono ${llave}`, llave });
    const vieja = async (llave, dias) => atrasar(`update driver_adjust_requests set created_at = now() - make_interval(days => $2) where idempotency_key = $1`, [`equipo:${llave}`, dias]);
    await config(suelta, 'reparto_ajuste_dia_cents', 1000);
    await config(suelta, 'reparto_ajuste_vence_dias', 7);
    const L0 = await libro();
    const v1r = await pedir('j3-v1', 2000);
    await vieja('j3-v1', 8);
    const pv = await pedido('j3-v1');
    ok(v1r.ok && v1r.porAprobar && pv.status === 'pending', 'un ajuste que pasa el tope queda por aprobar');
    ok(!(await M.RD.ajustesPorAprobar(S2, uOtroRep)).some((a) => a.id === pv.id), 'a los 8 días (plazo 7) ya no sale en «por aprobar» del 360°');
    ok(/el pedido venció/.test((await falla(`update driver_adjust_requests set status = 'approved', decided_by = $2::uuid, decision_note = 'A mano' where id = $1::bigint`, [pv.id, otroUsuario])) ?? ''),
      'la base sola: un pendiente que pasó su plazo no se aprueba, aunque el barrido no haya pasado');
    ok(/sin la aprobación de otra persona/.test((await falla(`insert into driver_ledger (user_id, kind, amount_cents, idempotency_key, note, created_by) values ($1::uuid, 'adjustment', 2000, $2, 'Falso', $3::uuid)`, [uOtroRep, `aprobado:${pv.id}`, otroUsuario])) ?? ''),
      'la base sola: su «aprobado:» no entra al libro');
    const ap = await M.RD.decidirAjuste(S2, pv.id, true, 'Revisé el motivo y está bien');
    const pv2 = await pedido('j3-v1');
    ok(!ap.ok && /venció sin decidirse/.test(ap.msg.es) && /expired without a decision/.test(ap.msg.en) && (await libro()) === L0, `aprobarlo por la app: no entra al libro y se dice («${ap.ok ? 'pasó' : ap.msg.es}»)`);
    ok(pv2.status === 'expired' && pv2.quien === null && pv2.decided_at !== null && pv2.nota === null && pv2.ledger_id === null, 'y queda «vencido» (estado, sin nadie que lo decidiera, sin nota, sin asiento): nada se borra');
    ok(/ya se decidió/.test((await falla(`update driver_adjust_requests set status = 'approved', decided_by = $2::uuid, decision_note = 'Ahora sí' where id = $1::bigint`, [pv.id, otroUsuario])) ?? '')
      && /nada se borra/.test((await falla(`delete from driver_adjust_requests where id = $1::bigint`, [pv.id])) ?? ''), 'la base sola: un vencido no se aprueba después ni se borra');
    const v2r = await pedir('j3-v2', 1500), pv2b = await pedido('j3-v2');
    ok(v2r.porAprobar && /todavía no vence/.test((await falla(`update driver_adjust_requests set status = 'expired' where id = $1::bigint`, [pv2b.id])) ?? ''), 'la base sola: uno a tiempo no se vence a mano');
    await vieja('j3-v2', 9);
    const au0 = (await v1(`select count(*)::int as n from audit_entries where action = 'repartidor.ajuste_vencido' and actor_kind = 'system'`)).n;
    const vencidos = await M.RD.vencerAjustes();
    const pv3 = await pedido('j3-v2');
    const au1 = await v1(`select count(*)::int as n, max(after->>'pedido') filter (where after->>'pedido' = $1) as p from audit_entries where action = 'repartidor.ajuste_vencido' and actor_kind = 'system'`, [pv2b.id]);
    ok(vencidos >= 1 && pv3.status === 'expired' && au1.n === au0 + vencidos && au1.p === pv2b.id, `el barrido vence los que pasaron su plazo (${vencidos}) con su renglón de auditoría del sistema`);
    ok((await M.RD.vencerAjustes()) === 0, 'otra pasada del barrido: nada (no vence dos veces)');
    const v3r = await pedir('j3-v3', 1500), pv4 = await pedido('j3-v3');
    await config(suelta, 'reparto_ajuste_vence_dias', 30);
    await vieja('j3-v3', 8);
    ok(v3r.porAprobar && (await M.RD.vencerAjustes()) === 0 && (await M.RD.ajustesPorAprobar(S2, uOtroRep)).some((a) => a.id === pv4.id), 'el plazo es de Configuración: con 30 días, uno de 8 sigue por aprobar');
    await config(suelta, 'reparto_ajuste_vence_dias', 7);
    await vieja('j3-v3', 1);

    console.log('\n5. Repetir la llave dice lo que de verdad pasó');
    const r1 = await pedir('j3-v1', 2000);
    ok(!r1.ok && /venció sin que nadie lo decidiera/.test(r1.msg.es) && /expired without a decision/.test(r1.msg.en) && (await libro()) === L0, `vencido: «${r1.ok ? 'ok' : r1.msg.es.slice(0, 50)}…»`);
    const pp = await pedir('j3-p', 1200), ppb = await pedir('j3-p', 1200);
    ok(pp.porAprobar && ppb.ok && ppb.porAprobar && ppb.ya === 'pending', 'pendiente: el mismo pedido, «sigue por aprobar»');
    const pa = await pedido('j3-p');
    const apb = await M.RD.decidirAjuste(S2, pa.id, true, 'Confirmado con el repartidor');
    const L1 = await libro();
    const pab = await pedir('j3-p', 1200);
    ok(apb.ok && L1 === L0 + 1200 && pab.ok && pab.ya === 'approved' && !pab.porAprobar && (await libro()) === L1, 'aprobado: «ya está en el libro», sin otro asiento');
    const pr = await pedir('j3-r', 1300), prr = await pedido('j3-r');
    await M.RD.decidirAjuste(S2, prr.id, false, 'El motivo no alcanza');
    const prb = await pedir('j3-r', 1300);
    ok(pr.porAprobar && !prb.ok && /lo rechazó/.test(prb.msg.es) && /rejected it/.test(prb.msg.en) && (await libro()) === L1, `rechazado: «${prb.ok ? 'ok' : prb.msg.es.slice(0, 50)}…»`);
    const dRe = await M.RD.decidirAjuste(S2, prr.id, true, 'Ahora sí'), dAp = await M.RD.decidirAjuste(S2, pa.id, false, 'Ahora no');
    ok(!dRe.ok && /ya se rechazó/.test(dRe.msg.es) && !dAp.ok && /ya se aprobó/.test(dAp.msg.es), 'decidir otra vez dice cómo quedó (rechazado, aprobado)');
    const dVe = await M.RD.decidirAjuste(S2, pv.id, true, 'Otra vez');
    ok(!dVe.ok && /venció/.test(dVe.msg.es), 'y uno vencido, que venció');

    console.log('\n6. La cola global: Transacciones › Ajustes por aprobar');
    const A = cargar('apps/web/lib/admin-ajustes.ts', { './db': B });
    const sinVer = await A.colaAjustes({ ...S2, puede: () => false }, 'pendientes', null, uOtroRep);
    ok(sinVer === null, 'sin «Transacciones › ver»: nada');
    const q = await A.colaAjustes(S2, 'pendientes', null, uOtroRep);
    ok(!!q && q.filas.length === 1 && q.filas[0].id === pv4.id && q.filas[0].estado === 'pending' && q.kpi.pendientes === 1 && q.puedeDecidir, `por aprobar: solo el que sigue a tiempo (${q?.filas.map((f) => f.id).join(',')})`);
    ok(!/570|555|Church/.test(JSON.stringify(q)) && q.filas[0].nombre === 'Omar P.' && q.filas[0].quien === 'Ada P.', `con el nombre corto (${q.filas[0].nombre}, pidió ${q.filas[0].quien}), sin teléfonos`);
    const qv = await A.colaAjustes(S2, 'vencidos', null, uOtroRep), qa = await A.colaAjustes(S2, 'aprobados', null, uOtroRep), qr = await A.colaAjustes(S2, 'rechazados', null, uOtroRep);
    ok(qv.filas.map((f) => f.id).sort().join() === [pv.id, pv2b.id].sort().join() && qv.filas.every((f) => f.estado === 'expired'), 'vencidos: los dos');
    ok(qa.filas.length === 1 && qa.filas[0].id === pa.id && qa.filas[0].decidio === 'Nora P.' && qa.filas[0].notaDecision === 'Confirmado con el repartidor' && qr.filas.length === 1 && qr.filas[0].id === prr.id,
      'aprobados y rechazados: con quién lo decidió y su nota');
    ok(q.kpi.aprobados === 1 && q.kpi.cerrados === 3, `las cifras de 30 días (aprobados ${q.kpi.aprobados}, rechazados o vencidos ${q.kpi.cerrados})`);
    const qMio = await A.colaAjustes(S, 'pendientes', null, uOtroRep), qSuyo = await A.colaAjustes({ ...S2, id: uOtroRep }, 'pendientes', null, uOtroRep);
    ok(qMio.filas[0].mio && !qMio.filas[0].suyo && !q.filas[0].mio && qSuyo.filas[0].suyo, '«lo pediste tú» para quien lo pidió; «es tu cuenta» para el repartidor');
    ok((await A.colaAjustes({ ...S2, cities: ['alw'] }, 'pendientes', null, uOtroRep)).filas.length === 0 && (await A.colaAjustes({ ...S2, cities: ['hzl'] }, 'pendientes', null, uOtroRep)).filas.length === 1,
      'de otra ciudad no se ve; de la suya, sí');
    ok((await A.colaAjustes(S2, 'pendientes', "1; drop table users", uOtroRep)).filas.length === 1 && (await A.colaAjustes(S2, 'cualquiera', null, 'no-es-uuid')) !== null, 'un cursor o un repartidor que no valen se ignoran');
    // El cursor: 33 pendientes de Inés (a mano en la base, como los deja asientoDelEquipo), del más viejo al más nuevo, sin repetir ni saltar ninguno.
    for (let i = 0; i < 33; i++) await suelta(`insert into driver_adjust_requests (user_id, city_id, amount_cents, note, idempotency_key, requested_by) values ($1::uuid, 'hzl', 500, $2, $3, $4::uuid)`, [uIndep, `Bono ${i}`, `equipo:j3-cur-${i}`, admin]);
    await atrasar(`update driver_adjust_requests set created_at = now() - interval '6 days 12 hours' where idempotency_key = 'equipo:j3-cur-0'`);
    const c1 = await A.colaAjustes(S2, 'pendientes', null, uIndep), c2 = c1?.sigue ? await A.colaAjustes(S2, 'pendientes', c1.sigue, uIndep) : null;
    const ids = [...(c1?.filas ?? []), ...(c2?.filas ?? [])].map((f) => Number(f.id));
    ok(c1.filas.length === 30 && !!c1.sigue && c2.filas.length === 3 && c2.sigue === null && new Set(ids).size === 33 && ids.every((x, i) => i === 0 || x > ids[i - 1]), `cursor: 30 + 3, en orden, sin repetir (${c1.filas.length}+${c2?.filas.length})`);
    ok(c1.kpi.pendientes === 33 && c1.kpi.vencenHoy === 1, `vencen hoy: el que lleva 6 días y medio (${c1.kpi.vencenHoy})`);
    const desdeCola = await M.RD.decidirAjuste(S2, c1.filas[0].id, true, 'Revisé el motivo y está bien');
    ok(desdeCola.ok && (await A.colaAjustes(S2, 'pendientes', null, uIndep)).kpi.pendientes === 32, 'aprobar uno de la cola lo saca de «por aprobar»');
  } finally { await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. Las pantallas servidas (datos guardados que se deshacen)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.CAP9W12J3 || path.join(ENT.S, 'cap', '9w12j3');
  fs.mkdirSync(OUT, { recursive: true });
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { E, v1, suelta, atrasar, nuevo, tramos, abrir, asignar, pide, admin, indep, uIndep, uOtroRep, uFijo, P, lugar } = X;
    await RDM.encender(v1);
    const yo = (await v1(`select id::text as id from users where phone = '+15705550199'`)).id;
    const m = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [m1] = await tramos(m.id);
    await abrir(m.id, m1.id); await asignar(m1.id, indep);
    const lk = await E.nuevoLink({ userId: pide }, m.numero, 'follow');
    await config(suelta, 'link_ip_fallos_hora', 5);
    await config(suelta, 'reparto_ajuste_vence_dias', 7);
    const pedir = (u, monto, nota, llave, quien) => suelta(`insert into driver_adjust_requests (user_id, city_id, amount_cents, note, idempotency_key, requested_by) values ($1::uuid, 'hzl', $2, $3, $4, $5::uuid)`, [u, monto, nota, `equipo:${llave}`, quien]);
    await pedir(uIndep, 2500, 'Bono por la semana de nieve', 'seg9w12j3-a', admin);
    await pedir(uOtroRep, 1500, 'Bono por una entrega difícil', 'seg9w12j3-mio', yo);
    await pedir(uFijo, 1800, 'Bono por cubrir el domingo', 'seg9w12j3-v', admin);
    await atrasar(`update driver_adjust_requests set created_at = now() - interval '9 days' where idempotency_key = 'equipo:seg9w12j3-v'`);
    await suelta(`select ajustes_vencer()`);
    await X.publicar();

    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn().catch(() => false)) return true; await dormir(250); } return false; };
    const err = [];
    br = await chromium.launch();
    const VIS = { tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, esc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } };
    const txt = async (pg) => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
    const sinScroll = async (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

    console.log('\n1. Transacciones › Ajustes por aprobar');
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
    for (const [corto, lang] of [['tel', 'es'], ['tel', 'en'], ['esc', 'es']]) {
      const { ctx, pg } = await entrarAdmin(VIS[corto], lang);
      await pg.goto(`${ENT.B}/admin/transacciones/ajustes`);
      const listo = await espera(async () => /Bono por la semana de nieve/.test(await txt(pg)));
      // En el teléfono, la primera fila a la vista (la barra de abajo es fija: en una captura de página entera taparía el medio); en la computadora, entera.
      if (corto === 'tel') await pg.getByText(/Bono por la semana de nieve/).first().evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {});
      await dormir(400);
      await pg.screenshot({ path: path.join(OUT, `cola-${corto}-${lang}.png`), fullPage: corto === 'esc' });
      const t = await txt(pg);
      const ver = lang === 'en' ? [/Adjustments to approve/, /YOU REQUESTED IT/, /EXPIRE TODAY/, /expires/] : [/Ajustes por aprobar/, /LO PEDISTE TÚ/, /VENCEN HOY/, /vence/];
      const nApr = await pg.getByRole('button', { name: lang === 'en' ? 'Approve' : 'Aprobar', exact: true }).count();
      ok(listo && ver.every((r) => r.test(t)) && /\+\$25\.00/.test(t) && /\+\$15\.00/.test(t) && !/Bono por cubrir el domingo/.test(t) && nApr === 1 && await sinScroll(pg),
        `cola ${corto} ${lang}: los dos por aprobar (con su plazo), el vencido fuera; «Aprobar» solo en el que no pidió quien mira (${nApr}); sin scroll de lado`);
      if (corto === 'esc') {
        await pg.getByRole('button', { name: 'Vencidos', exact: true }).first().click();
        const venc = await espera(async () => /Bono por cubrir el domingo/.test(await txt(pg)) && /VENCIDO/.test(await txt(pg)));
        await dormir(300);
        await pg.screenshot({ path: path.join(OUT, `cola-vencidos-${corto}-es.png`), fullPage: true });
        ok(venc && !/Bono por la semana de nieve/.test(await txt(pg)) && (await pg.getByRole('button', { name: 'Aprobar', exact: true }).count()) === 0, 'filtro «Vencidos»: el vencido, sin «Aprobar»');
        await pg.getByRole('button', { name: 'Por aprobar', exact: true }).first().click();
        ok(await espera(async () => /Bono por la semana de nieve/.test(await txt(pg))), 'esperaba ver «Bono por la semana de nieve»');
        await pg.getByRole('button', { name: 'Aprobar', exact: true }).first().click();
        const modal = await espera(async () => /Aprobar el ajuste/.test(await txt(pg)));
        await pg.getByText('Revisé el motivo y está bien', { exact: true }).first().click();
        await dormir(300);
        const tm = await txt(pg);
        ok(modal && (tm.match(/Aprobar el ajuste/g) ?? []).length === 1 && !/Ajustes por aprobar/.test(tm), 'la hoja de aprobar: el título una vez y una sola cabecera (la de la hoja)');
        await pg.screenshot({ path: path.join(OUT, `cola-aprobar-${corto}-es.png`), fullPage: false });
        await pg.getByRole('button', { name: 'Aprobar', exact: true }).last().click();
        const entro = await espera(async () => Number(sql(`select count(*) from driver_ledger where user_id = '${uIndep}' and idempotency_key like 'aprobado:%' and amount_cents = 2500`)) === 1);
        const p = sql(`select status || '|' || coalesce(decision_note, '') || '|' || (decided_by = '${yo}')::text from driver_adjust_requests where idempotency_key = 'equipo:seg9w12j3-a'`);
        ok(entro && p === 'approved|Revisé el motivo y está bien|true', `aprobar con nota desde la cola: entra al libro, a nombre de quien aprobó (${p})`);
        ok(await espera(async () => !/Bono por la semana de nieve/.test(await txt(pg)), 8000), 'esperaba que dejara de verse «Bono por la semana de nieve»');
        await pg.screenshot({ path: path.join(OUT, `cola-aprobado-${corto}-es.png`), fullPage: true });
        ok(Number(sql(`select count(*) from driver_ledger where user_id = '${uOtroRep}' and idempotency_key like 'aprobado:%'`)) === 0, 'el que pidió quien mira sigue sin aprobar');
      }
      await ctx.close();
    }

    console.log('\n2. El link con la conexión en espera (X-Real-IP, como lo pone nginx)');
    const conIp = async (corto, lang, ipx) => {
      const ctx = await br.newContext({ ...VIS[corto], locale: lang === 'en' ? 'en-US' : 'es-US', extraHTTPHeaders: { 'x-real-ip': ipx } });
      await ctx.addCookies([{ name: 'tl_lang', value: lang, url: ENT.B }]);
      const pg = await ctx.newPage(); pg.on('pageerror', (e) => err.push(e.message));
      return { ctx, pg };
    };
    {
      const { ctx, pg } = await conIp('tel', 'es', IP_A);
      for (let i = 0; i < 5; i++) await pg.goto(`${ENT.B}/envio/${inventado()}`);
      ok(/ya no abre/i.test(await txt(pg)) && !/Muchos intentos/.test(await txt(pg)), 'cinco links que no abren: «ya no abre», sin decir por qué');
      await ctx.close();
    }
    for (const [corto, lang] of [['tel', 'es'], ['esc', 'es'], ['tel', 'en']]) {
      const { ctx, pg } = await conIp(corto, lang, IP_A);
      await pg.goto(`${ENT.B}/envio/${lk.token}`);
      const listo = await espera(async () => (lang === 'en' ? /Too many tries from this connection/ : /Muchos intentos desde esta conexión/).test(await txt(pg)));
      await dormir(300);
      await pg.screenshot({ path: path.join(OUT, `link-espera-${corto}-${lang}.png`), fullPage: true });
      const t = await txt(pg);
      ok(listo && (lang === 'en' ? /Wait an hour/ : /Espera una hora/).test(t) && !/Inés|Church/.test(t) && await sinScroll(pg), `link ${corto} ${lang}: con el tope lleno, ni un link bueno; «espera una hora»; sin scroll de lado`);
      await ctx.close();
    }
    ok(sql(`select coalesce(max(device_hash), '') from shipment_links where token_hash = '${sha(lk.token)}'`) === '', 'el link bueno sigue sin atarse');
    {
      const { ctx, pg } = await conIp('tel', 'es', IP_B);
      await pg.goto(`${ENT.B}/envio/${lk.token}`);
      const abre = await espera(async () => /Inés P\./.test(await txt(pg)));
      ok(abre, 'desde otra conexión, el mismo link abre');
      await ctx.close();
    }
    const enClaro = sql(`select count(*) from link_ip_counts where ip_hash !~ '^[0-9a-f]{64}$' or ip_hash like '%203.0.113%'`);
    ok(enClaro === '0' && Number(sql(`select count(*) from link_ip_counts`)) > 0, 'lo que guardó el servidor: solo huellas');
    ok(err.length === 0, `sin errores de la página (${err.slice(0, 2).join(' · ') || 'ninguno'})`);
  } finally {
    if (br) await br.close();
    await X.cerrar();
  }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); if (!process.env.SEG9W12J3_SIN_PANTALLAS) await parteB(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${fallas ? '✗' : '✓'} seg9w12j3: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
