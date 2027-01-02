// 5 dic (9w-12k1; LAUNCH «El barrido sinRepartidorDetalle corre sin candado», «actuarLink podría usar el tope del día», «ipCliente cae a X-Forwarded-For»,
// «Repetir la llave de un ajuste responde el estado del pedido sin comprobar…» y «"Nadie en el origen" reusa la incidencia "otro" abierta», lo que faltaba) ·
// De punta a punta, con LOS ARCHIVOS REALES en UNA transacción que se deshace (la base queda como estaba):
//   1. La IP del tope de links sale SOLO de X-Real-IP (lib/link-ip.ts › ipReal; la pone nginx): X-Forwarded-For (lo escribe el cliente) no cuenta.
//   2. El tope del día de «Confirmar» por link (link_confirmar_dia, 0297 y 1528): se cuenta en la fila del link (sin datos de nadie), no se purga, el día nuevo vuelve
//      a empezar; un link vencido, revocado, de los que solo siguen o inventado no cuenta ni escribe; sin base no pasa; un link nace en 0.
//   3. Repetir la llave de un ajuste del equipo: solo «ya está» si es EL MISMO pedido (repartidor, monto, quien lo pidió); si no, «esa llave ya se usó para
//      otro pedido» y nada se escribe.
//   4. La incidencia que ya está en la cola sube a alta (nunca baja; lo decidido y lo resuelto no se tocan).
//   5. Lo retenido de un tramo se suelta por el candado del tramo (soltarTramoConCandado): el barrido (repartidor-dinero) con la espera de fábrica; el Mandao
//      (peticiones web) y el «Devuelto» con la corta.
// Sin pantallas nuevas: el único texto nuevo que ve una persona (el tope del día del link) sale por el mismo aviso de siempre del link (se mira aquí en ES/EN).
// Uso: DATABASE_URL=… node pruebas/e2e/seg9w12k1.cjs  (o pruebas/correr.mjs seg9w12k1).
require('../lib/entorno.cjs');
const { createHash, randomBytes } = require('crypto');
const ENV = require('../lib/envios-prueba.cjs');
const RDM = require('../lib/repartidor-dinero.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const config = (suelta, k, n) => suelta(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, n]);
const sha = (t) => createHash('sha256').update(t).digest('hex');
const inventado = () => randomBytes(16).toString('base64url');
const IP_A = '203.0.113.7';   // RFC 5737: nunca es de nadie
const t0 = Date.now();

(async () => {
  const X = await ENV.preparar();
  try {
    const { B, E, CIF, v1, suelta, falla, nuevo, tramos, abrir, asignar, pide, otroUsuario, admin, indep, uIndep, uOtroRep, NEG, P, lugar } = X;
    const negocio = { userId: pide, negocio: NEG };

    console.log('1. La IP del tope de links: solo X-Real-IP');
    let H = new Map();
    const LIP = cargar('apps/web/lib/link-ip.ts', { './db': B, './cifrado': CIF, 'next/headers': { headers: async () => H } });
    H = new Map([['x-forwarded-for', `${IP_A}, 10.0.0.1`]]);
    ok((await LIP.ipReal()) === null && (await LIP.conexionLink()) === null, 'solo X-Forwarded-For (lo escribe quien llama): no hay IP');
    H = new Map([['x-real-ip', IP_A], ['x-forwarded-for', '198.51.100.23']]);
    const hA = await LIP.conexionLink();
    H = new Map([['x-real-ip', IP_A], ['x-forwarded-for', '192.0.2.44']]);
    ok((await LIP.ipReal()) === IP_A && hA !== null && hA === (await LIP.conexionLink()), 'con X-Real-IP (la pone nginx): esa, y cambiar X-Forwarded-For no cambia la huella');
    H = new Map([['x-real-ip', ' 2001:db8::1 ']]);
    ok((await LIP.ipReal()) === '2001:db8::1', 'IPv6, sin espacios');
    for (const x of ['<script>', 'hola mundo', '1.2.3.4; drop']) { H = new Map([['x-real-ip', x]]); ok((await LIP.ipReal()) === null, `X-Real-IP que no es una IP («${x}»): nada`); }

    console.log('\n2. El tope del día de «Confirmar» por link');
    await config(suelta, 'link_confirmar_dia', 5);
    await config(suelta, 'envio_compartir_dia', 10);
    let disp = null; H = new Map();   // sin IP: aquí se prueba el tope por link (el de la conexión, en seg9w12j3)
    const TOP = cargar('apps/web/lib/topes.ts', { './db': B, './cifrado': CIF });
    const LK = cargar('apps/web/app/envio/[token]/acciones.ts', { '@/lib/reparto-etapa': cargar('apps/web/lib/reparto-etapa.ts', { './db': B }),   // 9dd-5 · la etapa la dice la base (la semilla de pruebas: 2)
      '@/lib/cuenta': { dispositivo: async () => disp }, '@/lib/llamada': {}, '@/lib/mandao-vista': { ventanaISO: () => null },
      '@/lib/topes': TOP, 'next/headers': { headers: async () => new Map([['user-agent', 'Mozilla/5.0 (iPhone)']]) }, '@/lib/reparto-envios': E, '@/lib/link-ip': LIP });
    // Un Envío del negocio en que la dirección la pone la otra persona: «Confirmar» sin dirección no actúa (actuarLink dice que falta) y el link sigue vivo.
    const c = await nuevo(negocio, { tipo: 'collect', paga: 'counterpart', direccionLaPone: 'counterpart', otra: { nombre: 'Luis Pérez', telefono: '570 555 0142' }, cobroCents: 1800, cobroRotulo: 'Arreglo' });
    const k1 = await E.nuevoLink(negocio, c.numero, 'counterpart');
    disp = 'dispositivo-k1-luis-0000001';
    ok(k1.ok && (await LK.lkAbrir(k1.token)).ok, 'el link de la otra persona abre (y queda atado a su teléfono)');
    const cuenta = async (t) => v1(`select confirm_n as n, confirm_day::text as d, (now() at time zone 'America/New_York')::date::text as hoy from shipment_links where token_hash = $1`, [sha(t)]);
    ok((await cuenta(k1.token)).n === 0 && (await cuenta(k1.token)).d === null, 'nace en 0, sin día');
    const intentos = [];
    for (let i = 0; i < 5; i++) intentos.push(await LK.lkConfirmar(k1.token, {}));
    ok(intentos.every((r) => !r.ok && !/tope de intentos/.test(r.msg.es)), `cinco «Confirmar» pasan el tope (y dicen lo que falta: «${intentos[0].ok ? 'ok' : intentos[0].msg.es}»)`);
    const c5 = await cuenta(k1.token);
    ok(c5.n === 5 && c5.d === c5.hoy, `la base lleva la cuenta en la fila del link: ${c5.n}, el día de la ciudad del envío (${c5.d})`);
    const sexto = await LK.lkConfirmar(k1.token, {});
    ok(!sexto.ok && sexto.msg.es === LIP.ESPERA_DIA.es && sexto.msg.en === LIP.ESPERA_DIA.en, `el sexto: «${sexto.ok ? 'pasó' : sexto.msg.es}»`);
    ok(/tope de intentos de hoy/.test(LIP.ESPERA_DIA.es) && /mañana/.test(LIP.ESPERA_DIA.es) && /today's limit/.test(LIP.ESPERA_DIA.en) && /tomorrow/.test(LIP.ESPERA_DIA.en), 'el aviso en ES y EN (qué pasó y qué hacer)');
    const septimo = await LK.lkConfirmar(k1.token, {});
    ok(!septimo.ok && septimo.msg.es === LIP.ESPERA_DIA.es && (await cuenta(k1.token)).n === 7, 'insistir también cuenta: sigue afuera hasta mañana');
    await suelta(`delete from rate_counters where scope = 'link_confirmar'`);   // lo que la purga de 10 minutos quita: el tope del día sigue
    ok((await LK.lkConfirmar(k1.token, {})).msg?.es === LIP.ESPERA_DIA.es, 'sin el tope del minuto (lo purga el barrido a los 10 minutos), el del día sigue');
    await suelta(`update shipment_links set confirm_day = confirm_day - 1 where token_hash = $1`, [sha(k1.token)]);
    const manana = await LK.lkConfirmar(k1.token, {});
    ok(!manana.ok && manana.msg.es !== LIP.ESPERA_DIA.es && (await cuenta(k1.token)).n === 1, `el día siguiente vuelve a empezar en 1 («${manana.ok ? 'ok' : manana.msg.es}»)`);
    await config(suelta, 'link_confirmar_dia', 200);
    ok((await v1(`select link_confirmar_pasa($1) as p`, [sha(k1.token)])).p === true, 'el tope es de Configuración (con 200, pasa)');
    await config(suelta, 'link_confirmar_dia', 5);
    ok(/fuera de los límites \(5 a 200\)/.test((await falla(`insert into platform_config (key, value) values ('link_confirmar_dia', to_jsonb(4)) on conflict (key) do update set value = excluded.value`)) ?? '')
      && /fuera de los límites \(5 a 200\)/.test((await falla(`insert into platform_config (key, value) values ('link_confirmar_dia', to_jsonb(201)) on conflict (key) do update set value = excluded.value`)) ?? ''), 'Configuración con límites: 4 o 201 no entran (5 a 200)');
    // OA (1528) · El día es el de la ciudad del ENVÍO. La ciudad pasa a Los Ángeles y el reloj de hoy_en_ciudad se fija (todo en esta transacción, y se
    // repone): 23:30 en Los Ángeles ya es el día siguiente en el Este, y allá el tope gastado sigue gastado hasta SU medianoche.
    ok(/el link no se edita/.test((await falla(`update shipment_links set city_id = (select id from cities where id <> shipment_links.city_id limit 1) where token_hash = $1`, [sha(k1.token)])) ?? ''), 'la ciudad de un link ya creado no se puede cambiar');
    const ciudadLink = (await v1(`select city_id as c from shipment_links where token_hash = $1`, [sha(k1.token)])).c;
    const zonaAntes = (await v1(`select timezone as z from cities where id = $1`, [ciudadLink])).z, fnAntes = (await v1(`select pg_get_functiondef('hoy_en_ciudad(text)'::regprocedure) as d`)).d;
    await suelta(`update cities set timezone = 'America/Los_Angeles' where id = $1`, [ciudadLink]);
    const reloj = async (t) => suelta(`create or replace function hoy_en_ciudad(p_city text) returns date language sql stable as $f$
      select (timestamptz '${t}' at time zone coalesce((select c.timezone from cities c where c.id = p_city), 'America/New_York'))::date $f$`);
    await suelta(`update shipment_links set confirm_day = null, confirm_n = 0 where token_hash = $1`, [sha(k1.token)]);
    const pasa = async () => (await v1(`select link_confirmar_pasa($1) as p`, [sha(k1.token)])).p;
    await reloj('2027-01-10 07:00:00Z');   // 23:00 del 9 en Los Ángeles, 02:00 del 10 en el Este
    const gasto = []; for (let i = 0; i < 5; i++) gasto.push(await pasa());
    await reloj('2027-01-10 07:30:00Z');   // 23:30 en Los Ángeles
    ok(gasto.every(Boolean) && (await pasa()) === false && (await cuenta(k1.token)).d === '2027-01-09', 'a las 23:30 de Los Ángeles el tope gastado sigue gastado (allá todavía es el 9)');
    await reloj('2027-01-10 08:01:00Z');   // 00:01 del 10 en Los Ángeles
    ok((await pasa()) === true && (await cuenta(k1.token)).n === 1 && (await cuenta(k1.token)).d === '2027-01-10', 'a su medianoche vuelve a 1');
    await suelta(fnAntes);
    await suelta(`update cities set timezone = $2 where id = $1`, [ciudadLink, zonaAntes]);
    // Lo que no cuenta ni escribe.
    const k2 = await E.nuevoLink(negocio, c.numero, 'counterpart');   // reemplaza (revoca) al anterior
    const antes = await cuenta(k1.token);
    ok((await v1(`select link_confirmar_pasa($1) as p`, [sha(k1.token)])).p === null && (await cuenta(k1.token)).n === antes.n, 'un link revocado: no pasa y no escribe');
    const fl = await E.nuevoLink(negocio, c.numero, 'follow');
    ok((await v1(`select link_confirmar_pasa($1) as p`, [sha(fl.token)])).p === null && (await cuenta(fl.token)).n === 0, 'uno de los que solo siguen: no pasa y no escribe');
    const inv = sha(inventado());
    ok((await v1(`select link_confirmar_pasa($1) as p`, [inv])).p === null && (await v1(`select count(*)::int as n from shipment_links where token_hash = $1`, [inv])).n === 0, 'uno inventado: no pasa y no deja fila');
    ok((await v1(`select link_confirmar_pasa($1) as a, link_confirmar_pasa(null) as b, link_confirmar_pasa($2) as c2`, [k2.token, "x' or 1=1 --"])).a === false, 'algo que no es una huella (el token en claro, nada, una inyección): no');
    await X.atrasar(`update shipment_links set created_at = now() - interval '8 days', expires_at = now() - interval '1 day' where token_hash = $1`, [sha(k2.token)]);
    ok((await v1(`select link_confirmar_pasa($1) as p`, [sha(k2.token)])).p === null && (await cuenta(k2.token)).n === 0, 'un link vencido: no pasa y no escribe');
    const LIPcaida = cargar('apps/web/lib/link-ip.ts', { './db': { db: () => ({ query: async () => { throw new Error('sin base'); } }) }, './cifrado': CIF, 'next/headers': { headers: async () => new Map() } });
    ok((await LIPcaida.linkConfirmarPasa(inventado())) === false, 'si la base no responde: no pasa (cerrado)');
    const op = (await v1(`select id::text as id from operations where number = $1`, [c.numero])).id;
    const th = 'd'.repeat(64);
    await suelta(`insert into shipment_links (operation_id, city_id, role, token_hash, expires_at, confirm_day, confirm_n) values ($1::bigint, 'hzl', 'follow', $2, now() + interval '1 day', current_date, 9)`, [op, th]);
    ok((await v1(`select confirm_n as n, confirm_day from shipment_links where token_hash = $1`, [th])).n === 0, 'un link nace en 0 aunque quien lo inserte mande otra cuenta');
    ok(/shipment_links_confirmar/.test((await falla(`update shipment_links set confirm_n = 0, confirm_day = current_date where token_hash = $1`, [sha(k1.token)])) ?? '')
      && /shipment_links_confirmar/.test((await falla(`update shipment_links set confirm_n = -1 where token_hash = $1`, [sha(k1.token)])) ?? ''), 'la base sola: la cuenta y su día van juntos y nunca es negativa');
    ok((await v1(`select count(*)::int as n from information_schema.columns where table_name = 'shipment_links' and column_name like 'confirm%'`)).n === 2, 'solo dos columnas nuevas (un día y un número): nada de una persona');

    console.log('\n3. Repetir la llave de un ajuste: solo si es el mismo pedido');
    const M = RDM.montar(B);
    const S = { id: admin, role: 'admin', cities: [], puede: () => true }, S2 = { ...S, id: otroUsuario };
    const libro = async (u) => (await v1(`select coalesce(sum(amount_cents), 0)::int as s, count(*)::int as n from driver_ledger where user_id = $1::uuid`, [u]));
    const pedidos = async (llave) => (await v1(`select count(*)::int as n from driver_adjust_requests where idempotency_key = $1`, [`equipo:${llave}`])).n;
    const ajuste = (quien, rep, centavos, llave, clase = 'adjustment', tramo = null) => M.RD.asientoDelEquipo(quien, { repartidor: rep, clase, centavos, nota: `Bono ${llave}`, llave, tramo });
    const otraLlave = (r) => !r.ok && /Esa llave ya se usó para otro pedido: no se escribió nada/.test(r.msg.es) && /That key was already used for another request/.test(r.msg.en);
    await config(suelta, 'reparto_ajuste_dia_cents', 100000);
    const a = await ajuste(S, uOtroRep, 600, 'k1-a');
    const LO = await libro(uOtroRep), LI = await libro(uIndep);
    ok(a.ok && !a.porAprobar, 'un ajuste dentro del tope entra al libro');
    const aRep = await ajuste(S, uIndep, 600, 'k1-a'), aMonto = await ajuste(S, uOtroRep, 700, 'k1-a'), aQuien = await ajuste(S2, uOtroRep, 600, 'k1-a');
    const aNeg = await ajuste(S, uOtroRep, -600, 'k1-a');
    ok(otraLlave(aRep) && otraLlave(aMonto) && otraLlave(aQuien) && otraLlave(aNeg), `la misma llave con otro repartidor, otro monto, otra persona o un descuento: «${aRep.ok ? 'ok' : aRep.msg.es}»`);
    ok(JSON.stringify(await libro(uOtroRep)) === JSON.stringify(LO) && JSON.stringify(await libro(uIndep)) === JSON.stringify(LI) && (await pedidos('k1-a')) === 0, 'y no se escribió nada (ni asiento ni pedido)');
    const aMismo = await ajuste(S, uOtroRep, 600, 'k1-a');
    ok(aMismo.ok && JSON.stringify(await libro(uOtroRep)) === JSON.stringify(LO), 'el mismo toque otra vez: «listo», sin otro asiento');
    await config(suelta, 'reparto_ajuste_dia_cents', 1000);
    const p = await ajuste(S, uOtroRep, 5000, 'k1-p');
    ok(p.ok && p.porAprobar && (await pedidos('k1-p')) === 1, 'uno que pasa el tope queda por aprobar');
    const pRep = await ajuste(S, uIndep, 5000, 'k1-p'), pMonto = await ajuste(S, uOtroRep, 4000, 'k1-p'), pQuien = await ajuste(S2, uOtroRep, 5000, 'k1-p'), pNeg = await ajuste(S, uIndep, -500, 'k1-p');
    ok(otraLlave(pRep) && otraLlave(pMonto) && otraLlave(pQuien) && otraLlave(pNeg), 'con la llave de ese pedido: otro repartidor, otro monto, otra persona o un descuento no reciben su estado');
    ok((await pedidos('k1-p')) === 1 && JSON.stringify(await libro(uIndep)) === JSON.stringify(LI) && (await v1(`select count(*)::int as n from driver_ledger where idempotency_key = 'equipo:k1-p'`)).n === 0, 'y nada se escribe');
    const pMismo = await ajuste(S, uOtroRep, 5000, 'k1-p');
    ok(pMismo.ok && pMismo.porAprobar && pMismo.ya === 'pending', 'el mismo pedido otra vez: «sigue por aprobar»');

    console.log('\n4. La incidencia que ya está en la cola sube a alta (y nunca baja)');
    const RA = cargar('apps/web/lib/repartidor-admin.ts', { './db': B, './admin': { auditar: async () => {} }, './reclamos': cargar('apps/web/lib/reclamos.ts', { './db': B, './visible-publico': cargar('apps/web/lib/visible-publico.ts') }),
      './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './avisos': { avisar: async () => true, avisarNegocio: async () => true }, './su-persona': {} });
    const m = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [m1] = await tramos(m.id);
    await abrir(m.id, m1.id); await asignar(m1.id, indep);
    const inc = (await v1(`insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
      select l.operation_id, $2::uuid, l.driver_id, null, l.city_id, 'otro', '{"es":"Otro problema.","en":"Another problem."}'::jsonb from delivery_legs l where l.id = $1::bigint returning id::text as id`, [m1.id, uIndep])).id;
    const cola = async () => (await suelta(`select priority as p, status as s from queue_items where queue = 'entrega' and subject_kind = 'delivery_incident' and subject_id = $1 order by id`, [inc])).rows;
    await RA.incidenciaACola(inc);
    ok(JSON.stringify(await cola()) === '[{"p":"normal","s":"open"}]', 'entra a la cola normal');
    await RA.incidenciaACola(inc, true);
    ok(JSON.stringify(await cola()) === '[{"p":"alta","s":"open"}]', '«Nadie en el origen» (alta) sobre el caso ya en cola: sube a alta, la misma fila');
    await RA.incidenciaACola(inc);
    ok(JSON.stringify(await cola()) === '[{"p":"alta","s":"open"}]', 'otro aviso normal: no le baja la prioridad');
    await Promise.all([RA.incidenciaACola(inc, true), RA.incidenciaACola(inc)]);
    ok((await cola()).length === 1, 'dos a la vez: una sola fila');
    await suelta(`update queue_items set status = 'decided', decision = 'hecho', decided_by = $2::uuid, decided_at = now(), priority = 'normal' where queue = 'entrega' and subject_id = $1`, [inc, admin]);
    await suelta(`update delivery_incidents set status = 'resolved', resolution = 'Resuelto en la prueba', resolved_by = $2::uuid, resolved_at = now() where id = $1::bigint`, [inc, admin]);
    await RA.incidenciaACola(inc, true);
    ok(JSON.stringify(await cola()) === '[{"p":"normal","s":"decided"}]', 'resuelta y decidida: nada se toca ni se abre');

    console.log('\n5. Lo retenido de un tramo se suelta por el candado del tramo');
    M.CANDADOS.length = 0;
    await M.RD.sinRepartidor(m1.id);
    ok(M.CANDADOS.length === 1 && M.CANDADOS[0].tramo === String(m1.id) && M.CANDADOS[0].espera === null, `el barrido (sinRepartidor) por soltarTramoConCandado, con la espera de fábrica (${JSON.stringify(M.CANDADOS)})`);
    const K = await montarMandao(X);
    const dir = await K.casa(pide), rosa = await K.contacto(pide, 'Rosa Gómez');
    const { r: md } = await K.pedir(pide, K.base(pide, rosa, dir));
    const [ld] = md.ok ? await K.legs(md.numero) : [];
    K.CANDADOS.length = 0;
    const xc = md.ok ? await K.M.cancelarMandao(pide, md.numero, 0, X.randomUUID()) : md;
    ok(xc.ok && K.CANDADOS.some((x) => x.tramo === ld?.id) && K.CANDADOS.every((x) => x.espera === 5000), `cancelar un Mandao (una petición web): por el candado, con la espera corta (${JSON.stringify(K.CANDADOS)})`);
    ok((await K.cobros(md.numero)).every((x) => x.status === 'released'), 'y lo retenido quedó soltado');
    // «Devuelto» (trasDevolver): la vuelta cancelada de un Mandao se suelta por el candado, con la espera corta (es la petición del repartidor).
    const visto = [];
    const MBx = cargar('apps/web/lib/mandao-barrido.ts', { './db': { db: () => ({ query: async (q) => (/d\.seq = 2/.test(q) ? { rows: [{ id: '424242' }] } : { rows: [] }) }) },
      './fotos-privadas': {}, './medios': { mediosListos: () => false }, './barrido-uno': {}, './mandao-cliente': {}, './repartidor-dinero': {}, './dinero-alertas': {}, './avisos': {},
      './repartidor-ofertas': { SOLTAR_ESPERA_MS: 15000, SOLTAR_ESPERA_WEB_MS: 5000, soltarTramoConCandado: async (t, o) => { visto.push({ tramo: String(t), espera: o?.esperaMs ?? null }); return { soltados: 0, quedan: 0, deja: false }; } } });
    await MBx.trasDevolver('4242');
    ok(JSON.stringify(visto) === '[{"tramo":"424242","espera":5000}]', `«Devuelto»: la vuelta, por el candado, con la espera corta (${JSON.stringify(visto)})`);
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e}`);
  } finally {
    await X.cerrar();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
