/* Contrato de los canales (7h): el código real de canales-proveedor.ts contra la especificación OFICIAL de Telnyx y de Meta. Un servidor
   local hace de proveedor: recibe la llamada real (método, ruta, encabezados y cuerpo) y la valida con el esquema del pedido de la
   especificación (tipos, obligatorios, enumerados, $ref). Si mandamos un campo que el proveedor no acepta o falta uno obligatorio, falla. */
const http = require('http'), fs = require('fs'), crypto = require('crypto');
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const TX = JSON.parse(fs.readFileSync(process.env.TELNYX_SPEC, 'utf8')), META = JSON.parse(fs.readFileSync(process.env.META_SPEC, 'utf8'));
const ref = (spec, r) => r.replace(/^#\//, '').split('/').reduce((o, k) => o[k.replace(/~1/g, '/').replace(/~0/g, '~')], spec);
// Validador mínimo de JSON Schema (lo que usan estas dos especificaciones para el cuerpo de un pedido).
function validar(spec, s, v, ruta = '$', err = []) {
  if (!s) return err;
  if (s.$ref) return validar(spec, ref(spec, s.$ref), v, ruta, err);
  // allOf (Meta: BaseMessageProperties + TextMessage): se unen las propiedades y los obligatorios de todas las partes; «sin más campos» vale
  // para la unión (así lo lee el proveedor: los campos de la base siguen permitidos).
  if (s.allOf) {
    const partes = s.allOf.map((x) => (x.$ref ? ref(spec, x.$ref) : x)), props = {}, req = [];
    let cerrado = false;
    for (const x of partes) { Object.assign(props, x.properties ?? {}); req.push(...(x.required ?? [])); if (x.additionalProperties === false) cerrado = true; if (x.allOf || x.oneOf) validar(spec, x, v, ruta, err); }
    return validar(spec, { type: 'object', properties: props, required: req, additionalProperties: cerrado ? false : undefined }, v, ruta, err);
  }
  // Con discriminador (Meta: «type» → TextMessage…): se valida contra la opción que nombra, con sus errores.
  if (s.discriminator?.mapping && v && typeof v === 'object' && s.discriminator.mapping[v[s.discriminator.propertyName]]) validar(spec, { $ref: s.discriminator.mapping[v[s.discriminator.propertyName]] }, v, ruta, err);
  else if (s.oneOf || s.anyOf) { const L = s.oneOf || s.anyOf; if (!L.some((x) => !validar(spec, x, v, ruta, []).length)) err.push(`${ruta}: no cumple ninguna opción`); }
  const tipo = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v;
  if (s.type && !(s.type === tipo || (s.type === 'number' && tipo === 'integer'))) { err.push(`${ruta}: es ${tipo}, se esperaba ${s.type}`); return err; }
  if (s.enum && !s.enum.includes(v)) err.push(`${ruta}: «${v}» no está en ${JSON.stringify(s.enum)}`);
  if (tipo === 'object') {
    for (const k of s.required ?? []) if (!(k in v)) err.push(`${ruta}.${k}: falta (obligatorio)`);
    const props = s.properties ?? {};
    for (const [k, x] of Object.entries(v)) {
      if (props[k]) validar(spec, props[k], x, `${ruta}.${k}`, err);
      else if (s.additionalProperties === false) err.push(`${ruta}.${k}: el proveedor no acepta este campo`);
    }
  }
  if (tipo === 'array' && s.items) v.forEach((x, i) => validar(spec, s.items, x, `${ruta}[${i}]`, err));
  return err;
}
const cuerpoDe = (spec, ruta, metodo) => { const op = spec.paths[ruta]?.[metodo]; const b = op?.requestBody?.$ref ? ref(spec, op.requestBody.$ref) : op?.requestBody; return b?.content?.['application/json']?.schema; };

(async () => {
  let ultimo = null;
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    ultimo = { metodo: req.method, ruta: req.url, h: req.headers, cuerpo: b ? JSON.parse(b) : null };
    res.setHeader('content-type', 'application/json');
    res.end(req.url.startsWith('/v2/') ? JSON.stringify({ data: { id: crypto.randomUUID(), record_type: 'message' } }) : JSON.stringify({ messaging_product: 'whatsapp', contacts: [{ input: '15705550122', wa_id: '15705550122' }], messages: [{ id: 'wamid.PRUEBA' }] }));
  }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  Object.assign(process.env, { TELNYX_API_KEY: 'KEY_PRUEBA', TOLATINO_SMS_MODO: 'telnyx', TELNYX_API_BASE: base, WHATSAPP_TOKEN: 'EAAPRUEBA', WHATSAPP_API_BASE: base });
  const P = require(process.env.CONTRATO_OUT + '/compa/canales-proveedor.js');

  // ── Telnyx: POST /v2/messages (servidor https://api.telnyx.com/v2 + ruta /messages) ──
  ok(TX.servers.some((s) => s.url === 'https://api.telnyx.com/v2') && TX.paths['/messages']?.post, 'Telnyx: la especificación publica POST /messages en https://api.telnyx.com/v2');
  const r1 = await P.mandar('telnyx', '+15705559001', '+15705550122', 'Hola. Más: https://pruebas.tolatino.com/ayuda/reservar-mesa');
  ok(r1.ok && /^[0-9a-f-]{36}$/.test(r1.id), 'mandar (Telnyx): leyó el id del mensaje de la respuesta (data.id)');
  ok(ultimo.metodo === 'POST' && ultimo.ruta === '/v2/messages' && ultimo.h.authorization === 'Bearer KEY_PRUEBA' && /application\/json/.test(ultimo.h['content-type']), 'Telnyx: POST /v2/messages con Bearer y JSON');
  const e1 = validar(TX, cuerpoDe(TX, '/messages', 'post'), ultimo.cuerpo);
  ok(!e1.length, `Telnyx: el cuerpo cumple CreateMessageRequest${e1.length ? ' — ' + e1.join('; ') : ''}`);
  // ── La entrada de Telnyx: un message.received con el esquema publicado (InboundMessagePayload) ──
  const S = TX.components.schemas, pl = S.InboundMessagePayload ?? S.MessagingInboundMessagePayload;
  ok(pl?.properties?.from && pl.properties.to?.type === 'array' && pl.properties.text && pl.properties.id && pl.properties.direction?.enum?.includes('inbound'), 'Telnyx: InboundMessagePayload trae id, direction, from, to[] y text');
  const ej = { data: { event_type: 'message.received', id: crypto.randomUUID(), occurred_at: new Date().toISOString(), record_type: 'event',
    payload: { record_type: 'message', direction: 'inbound', id: crypto.randomUUID(), type: 'SMS', from: { phone_number: '+15705550122', carrier: 'X', line_type: 'Wireless' }, to: [{ phone_number: '+15705559001', status: 'webhook_delivered' }], text: 'hola', media: [], received_at: new Date().toISOString() } } };
  const e2 = validar(TX, pl, ej.data.payload);
  ok(!e2.length, `Telnyx: el ejemplo de entrada cumple el esquema${e2.length ? ' — ' + e2.join('; ') : ''}`);
  const L = P.leerTelnyx(ej);
  ok(L.length === 1 && L[0].de === '+15705550122' && L[0].para === '+15705559001' && L[0].texto === 'hola' && L[0].id === ej.data.payload.id, 'leerTelnyx: el id del mensaje, de, para y el texto');
  ok(!P.leerTelnyx({ data: { ...ej.data, event_type: 'message.finalized' } }).length, 'leerTelnyx: un aviso de entrega no es un mensaje');
  // ── Meta: POST /{Version}/{Phone-Number-ID}/messages ──
  const RM = '/{Version}/{Phone-Number-ID}/messages';
  ok(!!META.paths[RM]?.post && META.servers.some((s) => s.url === 'https://graph.facebook.com'), 'Meta: la especificación publica POST /{Version}/{Phone-Number-ID}/messages en https://graph.facebook.com');
  const r2 = await P.mandar('whatsapp', '100200300400', '+15705550122', 'Hola. Más: https://pruebas.tolatino.com/ayuda/reservar-mesa');
  ok(r2.ok && r2.id === 'wamid.PRUEBA', 'mandar (WhatsApp): leyó el wamid de la respuesta');
  ok(ultimo.metodo === 'POST' && /^\/v\d+\.\d+\/100200300400\/messages$/.test(ultimo.ruta) && ultimo.h.authorization === 'Bearer EAAPRUEBA', `Meta: POST ${ultimo.ruta} con Bearer`);
  ok(ultimo.ruta.startsWith('/v23.0/'), 'Meta: la versión es la de la especificación (v23.0)');
  const e3 = validar(META, cuerpoDe(META, RM, 'post'), ultimo.cuerpo);
  ok(!e3.length, `Meta: el cuerpo cumple Message${e3.length ? ' — ' + e3.join('; ') : ''}`);
  ok(ultimo.cuerpo.type === 'text' && ultimo.cuerpo.text.preview_url === false && ultimo.cuerpo.to === '15705550122', 'Meta: texto sin vista previa del enlace, «to» sin «+»');
  ok(!(await P.mandar('whatsapp', 'no-es-un-id', '+15705550122', 'x')).ok, 'Meta: un phone_number_id que no es número no se llama');
  // ── 9l · Escribir primero: una plantilla aprobada (type template) en el mismo POST /messages ──
  const r3 = await P.mandarPlantilla('100200300400', '+15705550122', 'tl_soporte', 'es', ['TK-1042', 'https://pruebas.tolatino.com/soporte?caso=TK-1042']);
  ok(r3.ok && r3.id === 'wamid.PRUEBA', 'mandarPlantilla: leyó el wamid de la respuesta');
  const e4 = validar(META, cuerpoDe(META, RM, 'post'), ultimo.cuerpo);
  ok(!e4.length && ultimo.cuerpo.type === 'template' && ultimo.cuerpo.template.name === 'tl_soporte' && ultimo.cuerpo.template.language.code === 'es', `Meta: la plantilla cumple Message (type template)${e4.length ? ' — ' + e4.join('; ') : ''}`);
  // ── 9l · Mandar una plantilla a Meta: POST /{Version}/{WABA-ID}/message_templates ──
  const RT = '/{Version}/{WABA-ID}/message_templates';
  ok(!!META.paths[RT]?.post, 'Meta: la especificación publica POST /{Version}/{WABA-ID}/message_templates');
  process.env.WHATSAPP_WABA_ID = '900800700600';
  const r4 = await P.crearPlantillaMeta({ nombre: 'tl_cita', idioma: 'es', categoria: 'UTILITY', cuerpo: 'Tu cita en {{1}} quedó confirmada para el {{2}} a las {{3}}. Detalles: {{4}}', ejemplo: ['Barbería', '14/11', '3:30 PM', 'https://tolatino.com/cita/C-1'] });
  ok(r4.ok && ultimo.metodo === 'POST' && ultimo.ruta === '/v23.0/900800700600/message_templates' && ultimo.h.authorization === 'Bearer EAAPRUEBA', `Meta: POST ${ultimo.ruta} con Bearer`);
  const e5 = validar(META, cuerpoDe(META, RT, 'post'), ultimo.cuerpo);
  ok(!e5.length, `Meta: el cuerpo de la plantilla cumple la especificación${e5.length ? ' — ' + e5.join('; ') : ''}`);
  // ── 9l · Los avisos de entrega: Telnyx message.finalized (to[].status con el enumerado publicado) y Meta statuses ──
  const ST = TX.components.schemas.OutboundMessagePayload?.properties?.to?.items?.properties?.status?.enum ?? [];
  ok(['delivered', 'delivery_failed', 'sending_failed', 'expired'].every((x) => ST.includes(x)), 'Telnyx: los estados de entrega que leemos están en el enumerado publicado');
  const fin = (st) => ({ data: { event_type: 'message.finalized', payload: { id: 'm1', to: [{ phone_number: '+15705550122', status: st }], errors: st === 'delivered' ? [] : [{ code: '40002' }] } } });
  ok(P.leerEstadosTelnyx(fin('delivered'))[0].final === 'entregado' && P.leerEstadosTelnyx(fin('delivery_failed'))[0].final === 'fallo' && P.leerEstadosTelnyx(fin('delivery_failed'))[0].codigo === '40002', 'leerEstadosTelnyx: entregado o falló, con su código');
  ok(!P.leerEstadosTelnyx(ej).length, 'leerEstadosTelnyx: un mensaje que entra no es un aviso de entrega');
  const wst = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { statuses: [{ id: 'wamid.X', status: 'delivered' }, { id: 'wamid.Y', status: 'failed', errors: [{ code: 131047 }] }] } }] }] };
  const W = P.leerEstadosWhatsApp(wst);
  ok(W.length === 2 && W[0].final === 'entregado' && W[1].final === 'fallo' && W[1].codigo === '131047', 'leerEstadosWhatsApp: delivered → entregado, failed → falló con su código');
  const wmsg = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '100200300400' }, messages: [{ id: 'wamid.E', from: '15705550122', type: 'text', timestamp: String(Math.floor(Date.now() / 1000)), text: { body: 'hola' } }] } }] }] };
  const WM = P.leerWhatsApp(wmsg);
  ok(WM.length === 1 && WM[0].de === '+15705550122' && WM[0].para === '100200300400' && WM[0].texto === 'hola' && !P.leerWhatsApp(wst).length, 'leerWhatsApp: el mensaje que entra (y un aviso de entrega no es un mensaje)');
  const pst = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'message_template_status_update', value: { event: 'REJECTED', message_template_id: 123, message_template_name: 'tl_cita', message_template_language: 'es', reason: 'INVALID_FORMAT' } }] }] };
  const PL = P.leerPlantillasWhatsApp(pst);
  ok(PL.length === 1 && PL[0].estado === 'rechazada' && PL[0].motivo === 'INVALID_FORMAT' && PL[0].nombre === 'tl_cita', 'leerPlantillasWhatsApp: el estado de la plantilla en Meta y su motivo');
  // ── Firmas: las mismas reglas que publica cada proveedor ──
  const kp = crypto.generateKeyPairSync('ed25519'); process.env.TELNYX_PUBLIC_KEY = kp.publicKey.export({ type: 'spki', format: 'der' }).subarray(12).toString('base64');
  const cuerpo = Buffer.from(JSON.stringify(ej)), ts = String(Math.floor(Date.now() / 1000)), sig = crypto.sign(null, Buffer.from(`${ts}|${cuerpo}`), kp.privateKey).toString('base64');
  ok(P.firmaTelnyx(cuerpo, sig, ts, Number(ts), 300).ok, 'Telnyx: Ed25519 sobre «telnyx-timestamp|cuerpo» con la llave pública');
  ok(!P.firmaTelnyx(cuerpo, sig, String(Number(ts) - 1), Number(ts), 300).ok && P.firmaTelnyx(cuerpo, sig, ts, Number(ts) + 400, 300).motivo === 'hora', 'Telnyx: otra hora o fuera de la ventana → no');
  const SECRETO_PRUEBA = crypto.randomBytes(16).toString('hex'); process.env.WHATSAPP_APP_SECRET = SECRETO_PRUEBA;   // al azar en cada corrida
  ok(P.firmaWhatsApp(cuerpo, 'sha256=' + crypto.createHmac('sha256', SECRETO_PRUEBA).update(cuerpo).digest('hex')).ok, 'Meta: X-Hub-Signature-256 = sha256=HMAC(secreto de la app, cuerpo)');
  ok(!P.firmaWhatsApp(cuerpo, 'sha256=' + crypto.createHmac('sha256', 'otro').update(cuerpo).digest('hex')).ok, 'Meta: con otro secreto → no');
  // ── 23 nov · «Probar» de Integraciones › Llaves: lecturas de solo lectura que la especificación publica (nada se manda a nadie) ──
  ok(!!TX.paths['/balance']?.get, 'Telnyx: la especificación publica GET /balance (en https://api.telnyx.com/v2)');
  const pt = await P.probarTelnyx();
  ok(pt.ok && pt.resultado === 'sirve' && ultimo.metodo === 'GET' && ultimo.ruta === '/v2/balance' && ultimo.h.authorization === 'Bearer KEY_PRUEBA' && ultimo.cuerpo === null, 'probarTelnyx: GET /v2/balance con Bearer y sin cuerpo');
  const RW = '/{Version}/{WABA-ID}';
  ok(!!META.paths[RW]?.get && (META.paths[RW].get.parameters ?? []).some((x) => (x.$ref ? ref(META, x.$ref) : x).name === 'fields'), 'Meta: la especificación publica GET /{Version}/{WABA-ID} con «fields»');
  const pm = await P.probarMeta();
  ok(pm.ok && ultimo.metodo === 'GET' && ultimo.ruta === '/v23.0/900800700600?fields=id' && ultimo.h.authorization === 'Bearer EAAPRUEBA' && ultimo.cuerpo === null, `probarMeta: GET ${ultimo.ruta} con Bearer y sin cuerpo`);
  delete process.env.WHATSAPP_WABA_ID;
  ok((await P.probarMeta()).resultado === 'falta_waba', 'probarMeta: sin el ID de la cuenta no se llama');
  process.env.WHATSAPP_WABA_ID = '900800700600';
  // ── 9w-6 · Telnyx Voice (Call Control): POST /v2/calls/{call_control_id}/actions/{answer|reject|transfer|speak|hangup}, el cuerpo que arma cuerpoVoz ──
  delete process.env.TELNYX_FROM;
  process.env.TELNYX_VOZ_APP = '1494404757140276705';
  ok(!P.vozTelnyxLista(), 'vozTelnyxLista: sin el número de To\'Latino, la voz no está lista');
  process.env.TELNYX_FROM = '+15705559001';
  delete process.env.TELNYX_VOZ_APP;
  ok(!P.vozTelnyxLista(), 'vozTelnyxLista: con las llaves del SMS pero sin la aplicación de Call Control (la de la voz), no está lista');
  process.env.TELNYX_VOZ_APP = 'no-es-un-id';
  ok(!P.vozTelnyxLista(), 'vozTelnyxLista: con una aplicación de Call Control mal escrita, no está lista');
  process.env.TELNYX_VOZ_APP = '1494404757140276705';
  ok(P.vozTelnyxLista(), 'vozTelnyxLista: con la llave, la llave pública, el número y la aplicación de la voz, sí');
  const LL = 'v3:prueba-llamada-0001', st = Buffer.from(JSON.stringify({ k: '42' })).toString('base64');
  for (const [o, mira] of [
    [{ accion: 'answer', estado: st }, (c) => c.client_state === st],
    [{ accion: 'reject' }, (c) => c.cause === 'CALL_REJECTED' && Object.keys(c).sort().join() === 'cause,command_id'],
    [{ accion: 'transfer', a: '+15705550122', limiteSeg: 600, estado: st }, (c) => c.to === '+15705550122' && c.from === '+15705559001' && c.timeout_secs === 30 && c.time_limit_secs === 600 && c.target_leg_client_state === st && !Object.keys(c).some((k) => /record/.test(k))],
    [{ accion: 'speak', texto: 'No tienes un pedido activo.', idioma: 'es-US', estado: st }, (c) => c.payload && c.voice === 'AWS.Polly.Lupe-Neural' && c.language === 'es-US'],
    [{ accion: 'speak', texto: "You don't have an active order.", idioma: 'en-US', estado: st }, (c) => c.voice === 'AWS.Polly.Joanna-Neural' && c.language === 'en-US'],
    [{ accion: 'hangup' }, (c) => Object.keys(c).join() === 'command_id'],
  ]) {
    const ruta = `/calls/{call_control_id}/actions/${o.accion}`;
    ok(!!TX.paths[ruta]?.post, `Telnyx: la especificación publica POST ${ruta}`);
    ultimo = null;
    ok(await P.ordenVozTelnyx(LL, o, `tl-42-${o.accion}`), `ordenVozTelnyx (${o.accion}): la orden sale`);
    ok(ultimo.metodo === 'POST' && ultimo.ruta === `/v2/calls/${encodeURIComponent(LL)}/actions/${o.accion}` && ultimo.h.authorization === 'Bearer KEY_PRUEBA' && ultimo.cuerpo.command_id === `tl-42-${o.accion}`, `Telnyx (${o.accion}): POST a la llamada con Bearer y su command_id`);
    const ev = validar(TX, cuerpoDe(TX, ruta, 'post'), ultimo.cuerpo);
    ok(!ev.length && mira(ultimo.cuerpo), `Telnyx (${o.accion}): el cuerpo cumple la especificación${ev.length ? ' — ' + ev.join('; ') : ''}`);
  }
  const lim = (() => { const x = cuerpoDe(TX, '/calls/{call_control_id}/actions/transfer', 'post'); return (x.$ref ? ref(TX, x.$ref) : x).properties.time_limit_secs; })();
  ok(lim.minimum <= 60 && lim.maximum >= 1800, 'Telnyx: time_limit_secs admite de 60 s a 30 min (el tope de la llamada)');
  ultimo = null;
  ok(!(await P.ordenVozTelnyx(LL, { accion: 'transfer', a: '5705550122', limiteSeg: 600, estado: st }, 'tl-x')) && ultimo === null, 'ordenVozTelnyx: un número que no es E.164 de EE. UU. no se marca (nada sale)');
  delete process.env.TELNYX_FROM;
  ok(!(await P.ordenVozTelnyx(LL, { accion: 'transfer', a: '+15705550122', limiteSeg: 600, estado: st }, 'tl-y')) && ultimo === null, 'ordenVozTelnyx: sin el número de To\'Latino el puente no sale (nunca con otro)');
  srv.close();
  console.log('\ncontrato de los canales ✓');
})().catch((e) => { console.error(e); process.exit(1); });
