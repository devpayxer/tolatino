/* 23 nov · Simulador de las LECTURAS de «Probar» (Super Admin › Sistema › Integraciones › Proveedores): lo que cada proveedor contesta a la llamada más barata
   que hace el botón, con la forma de su especificación. Un puerto por proveedor (pruebas/lib/puertos.cjs: provStripe, provTelnyx, provMeta, provSes,
   provAnthropic); el servidor de pruebas los llama por STRIPE_API_BASE, TELNYX_API_BASE, WHATSAPP_API_BASE, SES_API_BASE y ANTHROPIC_API_BASE
   (pruebas/servir/servir.sh; las cinco, PROHIBIDAS en producción: infra/comun/secretos.json).
   - Stripe  GET /v1/balance                      200 { object: "balance", available[], pending[], livemode } · 401 { error: { type: "invalid_request_error" } }
   - Stripe  (whconn) /v1/webhook_endpoints: GET (lista, sin secret) · POST (crea: { id, url, enabled_events, status, metadata, secret whsec_… SOLO aquí })
             · POST /{id} (enabled_events, disabled) · GET /v1/accounts?limit=1: 200 { data: [] } con Connect activado; sin él, 400 invalid_request_error
             «… signed up for Connect …» (connectStripe(false)). Los endpoints y sus secretos viven en la memoria de este proceso (endpointsStripe).
   - Telnyx  GET /v2/balance                      200 { data: UserBalance (spec3.json) }                     · 401 { errors: [{ code: "10009", title, detail }] }
   - Meta    GET /{versión}/{WABA}?fields=id      200 { id }                                                 · 401 { error: { type: "OAuthException", code: 190, error_subcode: 463 } }
             (la especificación fijada en scripts/contrato-canales/correr.sh: GET /{Version}/{WABA-ID}, 401 con código 190; un WABA que no es el de la cuenta: 400, código 100)
   - SES     GET /v2/email/account                200 GetAccount (SendQuota, SendingEnabled, ProductionAccessEnabled, EnforcementStatus…)
             · 403 { message } con x-amzn-ErrorType: UnrecognizedClientException (ID que no conoce) o SignatureDoesNotMatch (firma que no cuadra).
             La firma SigV4 se RECALCULA aquí con la llave secreta que la prueba dio para ESE ID (método, ruta, consulta, las cabeceras firmadas tal como
             llegaron —host incluido, en orden y sin repetir—, el hash del cuerpo, la fecha y el alcance región/ses): una firma hecha con otra llave o para otro host no pasa.
             (Los campos de GetAccount, de memoria de la referencia de la API v2 de SES: no se pudo leer en línea el 23 nov; la app solo lee el estado HTTP.)
   - IA      GET /v1/models                       200 { data: [{ type: "model", id, display_name, created_at }], has_more, first_id, last_id }
             · 401 { type: "error", error: { type: "authentication_error" } } · sin anthropic-version: 400 · /v1/messages NO se simula: 404 (el motor de
             pruebas de El Compa es lib/compa/modelo-simulador.ts).
   - Cloudflare POST /client/v4/zones/{zona}/purge_cache {files}  200 { success: true, result: { id } } · 403 code 10000 (otra llave) · 404 code 7003 (otra zona)
             · 400 (sin «files» o más de 100) · fallarCf(n, 429|500). La usan la purga del borde y su «Probar» (lib/borde.ts; prueba fot-purga).
   - DoorDash Drive v2 (9dd-1; DOORDASH_API_BASE) · JWT HS256 verificado, cotizar / aceptar / leer / cambiar la propina / cancelar con los códigos de su
             especificación, estados, avisos con su «Authorization». El detalle, junto al código (doordash).
   - RSS     (AO 5b, las fuentes de noticias de los anfitriones; NOTICIAS_RSS_BASE) GET /__dns/<servidor> → { direcciones: [...] } de la tabla que la prueba
             le dio con `dns` (404 si no está: como un nombre que no existe) · GET /fuente/<servidor><ruta> → lo que la prueba le dio con `fuente` (estado,
             tipo, cuerpo, redirección, gzip, «bytes»: un cuerpo de ese tamaño, para el tope; o «reintentar»: la cabecera Retry-After, p. ej. estado 429
             con reintentar '1800' o una fecha HTTP). Nunca sale a internet: solo contesta lo que se le dio.
   Solo contesta con 200 a la llave que la prueba le dio con `aceptar`; cualquier otra, 401 (o el código de su especificación). Lo que se le dio vive SOLO en la
   memoria de este proceso. Registra cada llamada con la HUELLA (sha256) de lo que llegó firmado, nunca el valor, para que la prueba compare huellas sin imprimir
   la llave. Sin dependencias. Se usa desde la prueba de punta a punta (prov9v): `const sim = await require('.../proveedores-sim/sim.cjs').iniciar({ stripe: 4410, … })`. */
'use strict';
const http = require('http'), crypto = require('crypto');
const huella = (v) => crypto.createHash('sha256').update(String(v), 'utf8').digest('hex');
const fin = (res, estado, cuerpo) => { res.writeHead(estado, { 'content-type': 'application/json' }); res.end(JSON.stringify(cuerpo)); };
const bearer = (h) => { const m = /^Bearer\s+(\S+)$/i.exec(String(h ?? '')); return m ? m[1] : null; };
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s, 'utf8').digest();
const cuerpoDe = (req) => new Promise((ok) => { const c = []; req.on('data', (x) => c.push(x)); req.on('end', () => ok(Buffer.concat(c))); req.on('error', () => ok(Buffer.alloc(0))); });
// SigV4, del lado del que recibe: la cadena canónica sale de lo que LLEGÓ (no de lo que la app quiso mandar).
const rfc3986 = (x) => encodeURIComponent(x).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function firmaSigV4(req, u, cuerpo, f, secreto) {
  const consulta = [...u.searchParams].map(([k, v]) => [rfc3986(k), rfc3986(v)]).sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&');
  const nombres = f.firmados.split(';');
  const canon = nombres.map((k) => `${k}:${String(req.headers[k] ?? '').trim().replace(/\s+/g, ' ')}\n`).join('');
  const pedido = [req.method, u.pathname, consulta, canon, f.firmados, crypto.createHash('sha256').update(cuerpo).digest('hex')].join('\n');
  const alcance = `${f.dia}/${f.region}/${f.servicio}/aws4_request`;
  const sts = ['AWS4-HMAC-SHA256', req.headers['x-amz-date'], alcance, crypto.createHash('sha256').update(pedido, 'utf8').digest('hex')].join('\n');
  const kFirma = hmac(hmac(hmac(hmac(`AWS4${secreto}`, f.dia), f.region), f.servicio), 'aws4_request');
  return crypto.createHmac('sha256', kFirma).update(sts, 'utf8').digest('hex');
}
const credencial = (h) => { const m = /^AWS4-HMAC-SHA256 Credential=([A-Z0-9]+)\/(\d{8})\/([a-z0-9-]+)\/([a-z0-9]+)\/aws4_request, SignedHeaders=([a-z0-9;-]+), Signature=([0-9a-f]{64})$/.exec(String(h ?? '')); return m ? { id: m[1], dia: m[2], region: m[3], servicio: m[4], firmados: m[5], firma: m[6] } : null; };
// Stripe también acepta la llave como usuario de Basic (curl -u sk_test_…:); Telnyx y Meta, solo Bearer.
const llaveStripe = (h) => { const b = bearer(h); if (b) return b; const m = /^Basic\s+(\S+)$/i.exec(String(h ?? '')); return m ? Buffer.from(m[1], 'base64').toString('utf8').split(':')[0] || null : null; };

async function iniciar(puertos, host = '127.0.0.1') {
  const buenas = { stripe: new Set(), telnyx: new Set(), meta: new Set(), anthropic: new Set(), cloudflare: new Set() }; // huellas de las llaves que sí sirven
  const ses = new Map(); // huella del ID de la llave de acceso → su llave secreta (para RECALCULAR la firma; solo en la memoria de este proceso)
  const wabas = new Set(); // los ID de cuenta de negocio de Meta que existen
  const registro = []; // { prov, metodo, ruta, huella (de lo que llegó firmado, o null), estado }
  const anota = (prov, req, h, estado) => { registro.push({ prov, metodo: req.method, ruta: req.url.split('?')[0], huella: h ? huella(h) : null, estado }); };

  const endpointsStripe = []; let connectActivo = true;
  const forma = (b) => { const o = {}; for (const [k, v] of new URLSearchParams(b.toString('utf8'))) { const m = /^([a-z_]+)(?:\[([a-z_0-9]*)\])?$/.exec(k); if (!m) continue;
    if (m[2] === undefined) o[m[1]] = v; else if (/^\d+$/.test(m[2])) (o[m[1]] ??= []).push(v); else (o[m[1]] ??= {})[m[2]] = v; } return o; };
  const sinSecreto = (e) => { const { secret: _s, ...r } = e; return r; };
  const stripe = async (req, res) => {
    const u = new URL(req.url, 'http://x'), k = llaveStripe(req.headers.authorization), b = await cuerpoDe(req);
    let est, cuerpo;
    const conLlave = !!k && buenas.stripe.has(huella(k)), we = /^\/v1\/webhook_endpoints(?:\/(we_[A-Za-z0-9]+))?$/.exec(u.pathname);
    if (conLlave && we) {
      const f = forma(b), e = we[1] ? endpointsStripe.find((x) => x.id === we[1]) : null;
      if (we[1] && !e) { est = 404; cuerpo = { error: { type: 'invalid_request_error', code: 'resource_missing', message: `No such webhook endpoint: '${we[1]}'` } }; }
      else if (req.method === 'GET' && !we[1]) { est = 200; cuerpo = { object: 'list', data: endpointsStripe.map(sinSecreto), has_more: false }; }
      else if (req.method === 'GET') { est = 200; cuerpo = sinSecreto(e); }
      else if (req.method === 'POST' && !we[1]) {
        if (!f.url || !Array.isArray(f.enabled_events) || !f.enabled_events.length) { est = 400; cuerpo = { error: { type: 'invalid_request_error', message: 'Missing required param: url / enabled_events.' } }; }
        else { const n = { id: 'we_' + crypto.randomBytes(12).toString('hex'), object: 'webhook_endpoint', url: f.url, enabled_events: f.enabled_events, status: 'enabled', metadata: f.metadata ?? {}, connect: f.connect === 'true', livemode: false,
          secret: 'whsec_' + crypto.randomBytes(24).toString('base64').replace(/[^A-Za-z0-9]/g, 'x') }; endpointsStripe.push(n); est = 200; cuerpo = n; }
      } else if (req.method === 'POST') {
        if (Array.isArray(f.enabled_events)) e.enabled_events = f.enabled_events;
        if (f.disabled !== undefined) e.status = f.disabled === 'true' ? 'disabled' : 'enabled';
        est = 200; cuerpo = sinSecreto(e);
      } else { est = 404; cuerpo = { error: { type: 'invalid_request_error' } }; }
    } else if (conLlave && req.method === 'GET' && u.pathname === '/v1/accounts') {
      if (connectActivo) { est = 200; cuerpo = { object: 'list', data: [], has_more: false }; }
      else { est = 400; cuerpo = { error: { type: 'invalid_request_error', message: 'You can only create new accounts if you\'ve signed up for Connect, which you can learn how to do at https://stripe.com/docs/connect.' } }; }
    } else if (!conLlave && (we || u.pathname === '/v1/accounts')) { est = 401; cuerpo = { error: { type: 'invalid_request_error', message: k ? 'Invalid API Key provided.' : 'You did not provide an API key.' } }; }
    else if (req.method !== 'GET' || u.pathname !== '/v1/balance') { est = 404; cuerpo = { error: { type: 'invalid_request_error', message: `Unrecognized request URL (${req.method}: ${u.pathname}).` } }; }
    else if (!k || !buenas.stripe.has(huella(k))) { est = 401; cuerpo = { error: { type: 'invalid_request_error', message: k ? 'Invalid API Key provided.' : 'You did not provide an API key.' } }; }
    else { est = 200; cuerpo = { object: 'balance', available: [{ amount: 0, currency: 'usd', source_types: { card: 0 } }], livemode: false, pending: [{ amount: 0, currency: 'usd', source_types: { card: 0 } }] }; }
    anota('stripe', req, k, est); fin(res, est, cuerpo);
  };
  const telnyx = (req, res) => {
    const u = new URL(req.url, 'http://x'), k = bearer(req.headers.authorization);
    let est, cuerpo;
    if (req.method !== 'GET' || u.pathname !== '/v2/balance') { est = 404; cuerpo = { errors: [{ code: '10005', title: 'Resource not found', detail: 'The requested resource or URL could not be found.' }] }; }
    else if (!k || !buenas.telnyx.has(huella(k))) { est = 401; cuerpo = { errors: [{ code: '10009', title: 'Authentication failed', detail: 'The required authentication headers were either invalid or not included in the request.' }] }; }
    else { est = 200; cuerpo = { data: { record_type: 'balance', pending: '0.00', balance: '10.00', credit_limit: '0.00', available_credit: '10.00', currency: 'USD' } }; }
    anota('telnyx', req, k, est); fin(res, est, cuerpo);
  };
  const meta = (req, res) => {
    const u = new URL(req.url, 'http://x'), k = bearer(req.headers.authorization), m = /^\/(v\d+\.\d+)\/(\d+)$/.exec(u.pathname);
    let est, cuerpo;
    if (req.method !== 'GET' || !m) { est = 404; cuerpo = { error: { message: 'Unknown path components', type: 'OAuthException', code: 2500, fbtrace_id: 'SIM' } }; }
    else if (!k || !buenas.meta.has(huella(k))) { est = 401; cuerpo = { error: { message: 'Invalid OAuth access token', type: 'OAuthException', code: 190, error_subcode: 463, fbtrace_id: 'SIM' } }; }
    else if (!wabas.has(m[2])) { est = 400; cuerpo = { error: { message: 'Unsupported get request. Object does not exist, cannot be loaded due to missing permissions, or does not support this operation.', type: 'GraphMethodException', code: 100, error_subcode: 33, fbtrace_id: 'SIM' } }; }
    else { est = 200; cuerpo = { id: m[2] }; }
    anota('meta', req, k, est); fin(res, est, cuerpo);
  };
  const sesSim = async (req, res) => {
    const u = new URL(req.url, 'http://x'), cuerpo = await cuerpoDe(req), f = credencial(req.headers.authorization);
    let est, cuerpoR, tipo = null;
    if (req.method !== 'GET' || u.pathname !== '/v2/email/account') { est = 404; tipo = 'NotFoundException'; cuerpoR = { message: 'Resource not found.' }; }
    else if (!f || !ses.has(huella(f.id))) { est = 403; tipo = 'UnrecognizedClientException'; cuerpoR = { message: 'The security token included in the request is invalid.' }; }
    else {
      const fecha = String(req.headers['x-amz-date'] ?? ''), firmados = f.firmados.split(';');
      const valida = f.servicio === 'ses' && /^\d{8}T\d{6}Z$/.test(fecha) && fecha.slice(0, 8) === f.dia && firmados.includes('host') && firmados.includes('x-amz-date') && f.firmados === [...new Set(firmados)].sort().join(';')
        && igual(firmaSigV4(req, u, cuerpo, f, ses.get(huella(f.id))), f.firma);
      if (!valida) { est = 403; tipo = 'SignatureDoesNotMatch'; cuerpoR = { message: 'The request signature we calculated does not match the signature you provided. Check your AWS Secret Access Key and signing method. Consult the service documentation for details.' }; }
      else { est = 200; cuerpoR = { DedicatedIpAutoWarmupEnabled: false, EnforcementStatus: 'HEALTHY', ProductionAccessEnabled: false, SendingEnabled: true,
        SendQuota: { Max24HourSend: 200, MaxSendRate: 1, SentLast24Hours: 0 }, SuppressionAttributes: { SuppressedReasons: ['BOUNCE', 'COMPLAINT'] } }; }
    }
    anota('ses', req, f ? f.id : null, est);
    res.writeHead(est, { 'content-type': 'application/json', ...(tipo ? { 'x-amzn-errortype': tipo } : {}) }); res.end(JSON.stringify(cuerpoR));
  };
  const anthropic = (req, res) => {
    const u = new URL(req.url, 'http://x'), k = String(req.headers['x-api-key'] ?? '') || null;
    let est, cuerpo;
    if (req.method !== 'GET' || u.pathname !== '/v1/models') { est = 404; cuerpo = { type: 'error', error: { type: 'not_found_error', message: 'Not found' } }; }
    else if (!k || !buenas.anthropic.has(huella(k))) { est = 401; cuerpo = { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }; }
    else if (!req.headers['anthropic-version']) { est = 400; cuerpo = { type: 'error', error: { type: 'invalid_request_error', message: 'anthropic-version: header is required' } }; }
    else { est = 200; cuerpo = { data: [{ type: 'model', id: 'modelo-del-simulador', display_name: 'Modelo del simulador', created_at: '2026-01-01T00:00:00Z' }], has_more: false, first_id: 'modelo-del-simulador', last_id: 'modelo-del-simulador' }; }
    anota('anthropic', req, k, est); fin(res, est, cuerpo);
  };
  // s1 · Cloudflare: la purga por URL (POST /client/v4/zones/{zona}/purge_cache con «files»), con la forma de su API v4: { success, errors, messages, result }.
  // Solo la llave que la prueba dio (Bearer) y la zona que dio sirven; más de 100 direcciones, una que no es http(s) o un cuerpo sin «files»: 400. `fallarCf`
  // hace que los próximos n pedidos contesten ese estado (429 = el límite de la cuenta; 500 = una caída). Cada pedido bueno queda en `purgasCf` (las URL:
  // son direcciones públicas, nunca una llave).
  const zonasCf = new Set(), purgasCf = [], fallosCf = [];
  const cfErr = (code, message) => ({ success: false, errors: [{ code, message }], messages: [], result: null });
  const cloudflare = async (req, res) => {
    const u = new URL(req.url, 'http://x'), k = bearer(req.headers.authorization), cuerpo = await cuerpoDe(req), m = /^\/client\/v4\/zones\/([0-9a-f]{32})\/purge_cache$/.exec(u.pathname);
    let est, r;
    if (req.method !== 'POST' || !m) { est = 404; r = cfErr(7003, 'Could not route to ' + u.pathname + ', perhaps your object identifier is invalid?'); }
    else if (!k || !buenas.cloudflare.has(huella(k))) { est = 403; r = cfErr(10000, 'Authentication error'); }
    else if (!zonasCf.has(m[1])) { est = 404; r = cfErr(7003, 'Could not route to /zones/' + m[1] + '/purge_cache, perhaps your object identifier is invalid?'); }
    else if (fallosCf.length) { est = fallosCf.shift(); r = cfErr(est === 429 ? 10429 : 10001, est === 429 ? 'Too many requests' : 'Internal error'); }
    else {
      let j = null; try { j = JSON.parse(cuerpo.toString('utf8')); } catch { /* 400 abajo */ }
      const f = j && Array.isArray(j.files) ? j.files : null;
      if (!f || !f.length || f.length > 100 || f.some((x) => typeof x !== 'string' || !/^https?:\/\/[^/\s]+\/\S*$/.test(x))) { est = 400; r = cfErr(1012, 'Request must contain one of "purge_everything", "files", "tags", "hosts" or "prefixes"; at most 100 files'); }
      else { est = 200; r = { success: true, errors: [], messages: [], result: { id: m[1] } }; purgasCf.push({ zona: m[1], files: f.slice() }); }
    }
    anota('cloudflare', req, k, est); fin(res, est, r);
  };
  // 9dd-1 · DoorDash Drive v2 (la referencia oficial leída el 11 dic: OpenAPI 2.1.59, guías y términos v2). Lo que se imita:
  //   · JWT HS256 en «Authorization: Bearer»: cabecera { alg: HS256, typ: JWT, dd-ver: DD-JWT-V1 }, cuerpo { aud: doordash, iss: developer_id, kid: key_id,
  //     iat, exp }; la firma se RECALCULA con el signing_secret (base64url) que la prueba dio para ESE key_id; exp - iat ≤ 30 min; iat no en el futuro;
  //     vencido u otra cuenta → 401 authentication_error. Se anota la huella del key_id (nunca el JWT ni el secreto).
  //   · POST /drive/v2/quotes: 400 validation_error (sin external_delivery_id con su patrón o sin dropoff_address) · 409 duplicate_delivery_id · 422
  //     invalid_delivery_parameters (reason) · 200 con delivery_status «quote», fee, fee_components (suman fee), tax, currency, horas estimadas. Sin
  //     expires_at (la API no lo da): vale 5 min, con el reloj del simulador (adelantarDd).
  //     Tarifa pública (pricing + términos v2 §2.3.2): $9.75 hasta 5 mi + $0.75 por milla entera de más hasta 15; > 15 → 422 distance_too_long. Con la
  //     propina confirmada en la cuenta (aceptar con descuentoPropina: términos v2 «Tips»), $2.75 menos en cada entrega. La distancia y la cobertura salen
  //     del código postal de entrega (zonaDd; sin dato, 3 mi).
  //   · POST /drive/v2/quotes/{id}/accept: 404 unknown_delivery_id · 409 duplicate_delivery_id (ya aceptada: NO devuelve la misma) · 400 validation_error
  //     (la cotización pasó de 5 min) · 200 «created» con tip, tracking_url y support_reference.
  //   · GET /drive/v2/deliveries/{id}: 404 unknown_delivery_id o la entrega.
  //   · PATCH /drive/v2/deliveries/{id} (tip): 409 update_not_allowed con reason (delivery_picked_up / delivery_completed / delivery_cancelled).
  //   · PUT /drive/v2/deliveries/{id}/cancel: solo en «created» (antes del Dasher); después 409 cancel_not_allowed (cancellation_window_closed /
  //     delivery_picked_up / delivery_completed / delivery_cancelled). Una cotización sin aceptar: 404 unknown_delivery_id (no es una entrega). Lo
  //     que contesta DoorDash de verdad en ese caso está por confirmar (pregunta de la demo); el despacho no depende de ello: la lectura (GET) decide.
  //   · avanzarDd(id, estado): mueve la entrega (incluido el retroceso a «created» si el Dasher se desasigna antes de recoger, como la API).
  //   · avisarDd(url, autorizacion, avisos, { repetir, desordenar }): manda los avisos con el «Authorization» que la prueba da (Basic Auth del portal: no
  //     hay firma del cuerpo), cada uno hasta `repetir` veces y, si se pide, en otro orden.
  //   · fallarDd(n, estado): los próximos n pedidos contestan ese estado (429 / 500) antes de mirar nada más.
  // 9dd-9 · La Reporting API (plan §2.6: POST /dataexchange/v1/reports con DRIVE_INVOICE_TRANSACTIONS, acceso por ticket). Se imita lo que la app necesita:
  //   · POST /dataexchange/v1/reports { report_type, start_date, end_date (AAAA-MM-DD, hasta 62 días) } → 200 { report_id, report_status: IN_PROGRESS };
  //     sin acceso (accesoReportesDd(false)) → 403 forbidden; otro tipo o fechas malas → 400 validation_error.
  //   · GET /dataexchange/v1/reports/{id} → { report_status: SUCCEEDED, report_link } (el enlace no pide JWT, como un enlace firmado).
  //   · GET el enlace → el CSV: una fila «DELIVERY» por entrega entregada o devuelta (drive_fee = la tarifa, dasher_tip = la propina) del día de la entrega
  //     (hora del Este), más las filas que la prueba agrega (filaDd: reembolsos, ajustes, entregas de otro lado) y con los cambios que pide (reporteDd: otra
  //     tarifa). Las columnas son las del CSV de la factura del portal (doordash_id, external_delivery_id, drive_fee, drive_fee_tax, dasher_tip, adjustments…).
  const ddReportes = new Map(), ddFilasExtra = [];
  let ddAccesoReportes = true, ddReporteTarda = 0;
  const diaEste = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  const COLS_DD = ['transaction_id', 'delivery_uuid', 'external_delivery_id', 'external_store_id', 'transaction_type', 'delivery_date', 'currency', 'drive_fee', 'drive_fee_tax', 'dasher_tip', 'refund_amount', 'adjustments'];
  const dolares = (c) => (Number(c || 0) / 100).toFixed(2);
  const csvDd = (desde, hasta) => {
    const filas = [];
    for (const e of ddEntregas.values()) {
      if (e.estado !== 'delivered' && e.estado !== 'returned') continue;
      const dia = e.dia ?? diaEste(e.creada);
      if (dia < desde || dia > hasta) continue;
      const fee = e.reporteFee ?? e.fee;
      filas.push({ transaction_id: `tx-${e.ref}`, delivery_uuid: e.ref, external_delivery_id: e.id, external_store_id: '', transaction_type: 'DELIVERY', delivery_date: dia, currency: 'USD',
        drive_fee: dolares(fee), drive_fee_tax: dolares(e.tax ?? 0), dasher_tip: dolares(e.tip), refund_amount: '0.00', adjustments: '0.00' });
    }
    for (const f of ddFilasExtra) if (f.delivery_date >= desde && f.delivery_date <= hasta) filas.push(f);
    const q = (v) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    return [COLS_DD.join(','), ...filas.map((f) => COLS_DD.map((k) => q(f[k])).join(','))].join('\n') + '\n';
  };
  const ddCuentas = new Map(), ddEntregas = new Map(), ddZonas = new Map(), ddFallos = [];
  let ddReloj = 0;
  const ahoraDd = () => Date.now() + ddReloj;
  const ddErr = (code, message, extra = {}) => ({ code, message, ...extra });
  const ID_DD = /^[a-zA-Z0-9-._~]+$/;
  const jwtDd = (h) => {
    const t = bearer(h), p = t ? t.split('.') : [];
    if (p.length !== 3) return { kid: null, ok: false };
    let cab, cue; try { cab = JSON.parse(Buffer.from(p[0], 'base64url').toString('utf8')); cue = JSON.parse(Buffer.from(p[1], 'base64url').toString('utf8')); } catch { return { kid: null, ok: false }; }
    const kid = typeof cue?.kid === 'string' ? cue.kid : null, c = kid ? ddCuentas.get(huella(kid)) : null, s = Math.floor(Date.now() / 1000);
    if (!c || cab?.alg !== 'HS256' || cab?.typ !== 'JWT' || cab?.['dd-ver'] !== 'DD-JWT-V1' || cue.aud !== 'doordash' || cue.iss !== c.developer) return { kid, ok: false };
    if (!Number.isInteger(cue.iat) || !Number.isInteger(cue.exp) || cue.iat > s + 5 || cue.exp <= s || cue.exp - cue.iat > 1800) return { kid, ok: false };
    const firma = crypto.createHmac('sha256', Buffer.from(c.secreto.replace(/=+$/, ''), 'base64url')).update(`${p[0]}.${p[1]}`).digest('base64url');
    return { kid, ok: igual(firma, p[2]), cuenta: c };
  };
  const vistaDd = (e) => ({ external_delivery_id: e.id, delivery_status: e.estado, currency: 'USD', fee: e.fee, fee_components: [{ type: 'distance_based_fee', amount: e.fee }], tax: 0, tax_components: [],
    order_value: e.order_value, tip: e.tip, pickup_time_estimated: new Date(e.creada + 15 * 60_000).toISOString(), dropoff_time_estimated: new Date(e.creada + 35 * 60_000).toISOString(),
    tracking_url: e.estado === 'quote' ? undefined : `https://doordash.com/drive/portal/track/${e.ref}`, support_reference: e.estado === 'quote' ? undefined : e.soporte,
    dasher_name: e.dasher ?? undefined, pickup_time_actual: e.recogio ?? undefined, cancellation_reason: e.motivo ?? undefined, pickup_address: e.pickup_address, dropoff_address: e.dropoff_address });
  const DESPUES = { picked_up: 1, enroute_to_dropoff: 1, arrived_at_dropoff: 1, enroute_to_return: 1, arrived_at_return: 1 };
  const yaNo = (e) => (e.estado === 'delivered' || e.estado === 'returned' ? 'delivery_completed' : e.estado === 'cancelled' ? 'delivery_cancelled' : DESPUES[e.estado] ? 'delivery_picked_up' : null);
  const doordash = async (req, res) => {
    const u = new URL(req.url, 'http://x'), cuerpo = await cuerpoDe(req), a = jwtDd(req.headers.authorization);
    // 9dd-9 · El enlace del reporte (firmado: no pide JWT) y la Reporting API.
    const archivo = /^\/dataexchange\/v1\/reports\/([a-f0-9]{16})\/file$/.exec(u.pathname);
    if (archivo && req.method === 'GET') {
      const rp = ddReportes.get(archivo[1]); anota('doordash', req, null, rp ? 200 : 404);
      if (!rp) return fin(res, 404, ddErr('not_found', 'Not found'));
      res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8' }); return res.end(csvDd(rp.desde, rp.hasta));
    }
    const rep = /^\/dataexchange\/v1\/reports(?:\/([a-f0-9]{16}))?$/.exec(u.pathname);
    if (rep) {
      let est, r, j = null; try { j = cuerpo.length ? JSON.parse(cuerpo.toString('utf8')) : null; } catch { j = undefined; }
      const fecha = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x));
      if (!a.ok) { est = 401; r = ddErr('authentication_error', 'The JWT is not valid'); }
      else if (ddFallos.length) { est = ddFallos.shift(); r = est === 429 ? ddErr('too_many_requests', 'Too many requests') : ddErr('service_fault', 'Internal error'); }
      else if (!ddAccesoReportes) { est = 403; r = ddErr('forbidden', 'This account does not have access to the Reporting API'); }
      else if (!rep[1] && req.method === 'POST') {
        if (!j || !['DRIVE_INVOICE_TRANSACTIONS', 'DRIVE_OPS_DELIVERIES', 'DRIVE_SALES'].includes(j.report_type) || !fecha(j.start_date) || !fecha(j.end_date) || j.end_date < j.start_date
          || (Date.parse(j.end_date) - Date.parse(j.start_date)) / 864e5 > 62) { est = 400; r = ddErr('validation_error', 'Validation failed', { field_errors: [{ field: 'report_type', error: 'is not valid' }] }); }
        else { const id = crypto.randomBytes(8).toString('hex'); ddReportes.set(id, { desde: j.start_date, hasta: j.end_date, tipo: j.report_type, faltan: ddReporteTarda }); est = 200; r = { report_id: id, report_status: 'IN_PROGRESS' }; }
      } else if (rep[1] && req.method === 'GET') {
        const rp = ddReportes.get(rep[1]);
        if (!rp) { est = 404; r = ddErr('not_found', 'Report not found'); }
        else if (rp.faltan > 0) { rp.faltan--; est = 200; r = { report_id: rep[1], report_status: 'IN_PROGRESS' }; }
        else { est = 200; r = { report_id: rep[1], report_status: 'SUCCEEDED', report_link: `http://${req.headers.host}/dataexchange/v1/reports/${rep[1]}/file` }; }
      } else { est = 404; r = ddErr('not_found', 'Not found'); }
      anota('doordash', req, a.kid, est); return fin(res, est, r);
    }
    const q = /^\/drive\/v2\/quotes(?:\/([^/]+)\/accept)?$/.exec(u.pathname), d = /^\/drive\/v2\/deliveries\/([^/]+?)(\/cancel)?$/.exec(u.pathname);
    let est, r;
    let j = null; if (cuerpo.length) { try { j = JSON.parse(cuerpo.toString('utf8')); } catch { j = undefined; } }
    if (!a.ok) { est = 401; r = ddErr('authentication_error', 'The [iss] claim in the JWT is not valid or the signature does not match'); }
    else if (ddFallos.length) { est = ddFallos.shift(); r = est === 429 ? ddErr('too_many_requests', 'Too many requests') : ddErr('service_fault', 'Internal error'); }
    else if (j === undefined) { est = 400; r = ddErr('validation_error', 'The request body is not valid JSON', { field_errors: [] }); }
    else if (q && !q[1] && req.method === 'POST') {
      const id = j?.external_delivery_id, zip = j?.dropoff_address_components?.zip_code, z = ddZonas.get(String(zip ?? '')) ?? { millas: 3, cobertura: true };
      if (typeof id !== 'string' || !ID_DD.test(id) || typeof j?.dropoff_address !== 'string' || !j.dropoff_address) { est = 400; r = ddErr('validation_error', 'Validation failed', { field_errors: [{ field: typeof id === 'string' && ID_DD.test(id) ? 'dropoff_address' : 'external_delivery_id', error: 'is required' }] }); }
      else if (ddEntregas.has(id)) { est = 409; r = ddErr('duplicate_delivery_id', 'A delivery with this external_delivery_id already exists'); }
      else if (!z.cobertura) { est = 422; r = ddErr('invalid_delivery_parameters', 'Dropoff address is not in coverage', { reason: 'delivery_address_not_in_coverage' }); }
      else if (z.millas > 15) { est = 422; r = ddErr('invalid_delivery_parameters', 'Distance between pickup and dropoff is too long', { reason: 'distance_too_long' }); }
      else {
        const fee = 975 + 75 * Math.max(0, Math.ceil(z.millas - 5)) - (a.cuenta.descuentoPropina ? 275 : 0);
        const e = { id, estado: 'quote', fee, tip: Number.isInteger(j.tip) ? j.tip : 0, order_value: Number.isInteger(j.order_value) ? j.order_value : 0, creada: ahoraDd(), cotizada: ahoraDd(),
          ref: crypto.randomBytes(8).toString('hex'), soporte: String(100000000 + ddEntregas.size), pickup_address: String(j.pickup_address ?? ''), dropoff_address: j.dropoff_address, cuerpo: j };
        ddEntregas.set(id, e); est = 200; r = vistaDd(e);
      }
    } else if (q && q[1] && req.method === 'POST') {
      const e = ddEntregas.get(q[1]);
      if (!e) { est = 404; r = ddErr('unknown_delivery_id', 'Delivery not found'); }
      else if (e.estado !== 'quote') { est = 409; r = ddErr('duplicate_delivery_id', 'This quote was already accepted'); }
      else if (ahoraDd() - e.cotizada > 5 * 60_000) { est = 400; r = ddErr('validation_error', 'The quote has expired; request a new one', { field_errors: [] }); }
      else { if (Number.isInteger(j?.tip) && j.tip >= 0) e.tip = j.tip; e.estado = 'created'; est = 200; r = vistaDd(e); }
    } else if (d && !d[2] && (req.method === 'GET' || req.method === 'PATCH')) {
      const e = ddEntregas.get(d[1]);
      if (!e) { est = 404; r = ddErr('unknown_delivery_id', 'Delivery not found'); }
      else if (req.method === 'GET') { est = 200; r = vistaDd(e); }
      else if (yaNo(e)) { est = 409; r = ddErr('update_not_allowed', 'This delivery can no longer be updated', { reason: yaNo(e) }); }
      else { if (Number.isInteger(j?.tip) && j.tip >= 0) e.tip = j.tip; est = 200; r = vistaDd(e); }
    } else if (d && d[2] && req.method === 'PUT') {
      const e = ddEntregas.get(d[1]);
      if (!e || e.estado === 'quote') { est = 404; r = ddErr('unknown_delivery_id', 'Delivery not found'); }
      else if (e.estado !== 'created') { est = 409; r = ddErr('cancel_not_allowed', 'Deliveries can\'t be cancelled after a Dasher is assigned', { reason: yaNo(e) ?? 'cancellation_window_closed' }); }
      else { e.estado = 'cancelled'; e.motivo = 'cancelled_by_creator'; est = 200; r = vistaDd(e); }
    } else { est = 404; r = ddErr('not_found', 'Not found'); }
    anota('doordash', req, a.kid, est); fin(res, est, r);
  };
  const ESTADOS_DD = ['created', 'confirmed', 'enroute_to_pickup', 'arrived_at_pickup', 'picked_up', 'enroute_to_dropoff', 'arrived_at_dropoff', 'delivered', 'enroute_to_return', 'arrived_at_return', 'returned', 'cancelled'];
  // AO 5b · Las fuentes de noticias de mentira y su DNS (solo lo que la prueba dio; lo demás, 404).
  const dnsTabla = new Map(), fuentes = new Map();
  const rss = (req, res) => {
    const u = new URL(req.url, 'http://x');
    const d = /^\/__dns\/([^/]+)$/.exec(u.pathname);
    if (d) { const ips = dnsTabla.get(decodeURIComponent(d[1]).toLowerCase()); anota('rss', req, null, ips ? 200 : 404); return ips ? fin(res, 200, { direcciones: ips }) : fin(res, 404, { error: 'NXDOMAIN' }); }
    const f = /^\/fuente\/([^/]+)(\/.*)?$/.exec(u.pathname);
    const x = f ? fuentes.get(`${f[1].toLowerCase()}${f[2] || '/'}${u.search}`) : null;
    if (!x) { anota('rss', req, null, 404); res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('no'); }
    x.llamadas++;
    const est = x.estado ?? 200; anota('rss', req, null, est);
    if (x.ubicacion) { res.writeHead(est, { location: x.ubicacion }); return res.end(); }
    if (x.bytes) { res.writeHead(est, { 'content-type': x.tipo ?? 'application/rss+xml' }); const trozo = Buffer.alloc(64 * 1024, 0x20); let n = 0;
      const sigue = () => { while (n < x.bytes) { n += trozo.length; if (!res.write(trozo)) return res.once('drain', sigue); } res.end(); }; res.on('error', () => {}); return sigue(); }
    const cuerpo = Buffer.from(String(x.cuerpo ?? ''), 'utf8');
    if (x.gzip) { res.writeHead(est, { 'content-type': x.tipo ?? 'application/rss+xml', 'content-encoding': 'gzip' }); return res.end(require('zlib').gzipSync(cuerpo)); }
    res.writeHead(est, { 'content-type': x.tipo ?? 'application/rss+xml; charset=utf-8', ...(x.reintentar !== undefined ? { 'retry-after': String(x.reintentar) } : {}) }); res.end(cuerpo);
  };
  const servidores = Object.entries({ stripe, telnyx, meta, ses: sesSim, anthropic, cloudflare, doordash, rss }).filter(([p]) => puertos[p] !== undefined).map(([p, f]) => [p, http.createServer(f)]);
  await Promise.all(servidores.map(([p, s]) => new Promise((ok, mal) => { s.once('error', mal); s.listen(puertos[p], host, ok); })));
  return {
    /* Esta llave sirve (prov: stripe | telnyx | meta | ses | anthropic | cloudflare). Para Cloudflare, `extra.zona` es la zona que existe. Para Meta, `extra.waba` es el ID de la cuenta de negocio que existe. Para SES, `valor`
       es el ID de la llave de acceso y `extra.secreto` su llave secreta: la firma se recalcula con ella (sin secreto, el ID no se acepta). */
    aceptar(prov, valor, extra = {}) {
      if (prov === 'ses') { if (!extra.secreto) throw new Error('SES: aceptar(ID, { secreto })'); ses.set(huella(valor), String(extra.secreto)); return; }
      if (prov === 'doordash') { if (!extra.secreto || !extra.developer) throw new Error('DoorDash: aceptar(key_id, { secreto, developer, descuentoPropina })'); ddCuentas.set(huella(valor), { secreto: String(extra.secreto), developer: String(extra.developer), descuentoPropina: !!extra.descuentoPropina }); return; }
      buenas[prov].add(huella(valor)); if (prov === 'meta' && extra.waba) wabas.add(String(extra.waba)); if (prov === 'cloudflare' && extra.zona) zonasCf.add(String(extra.zona));
    },
    retirar(prov, valor) { if (prov === 'ses') ses.delete(huella(valor)); else if (prov === 'doordash') ddCuentas.delete(huella(valor)); else buenas[prov].delete(huella(valor)); },
    /* 9dd-1 · DoorDash Drive: la zona de un código postal ({ millas, cobertura }), el reloj (adelantar ms: vence cotizaciones), mover una entrega, los
       fallos de los próximos pedidos, las entregas (para mirar lo que llegó: el cuerpo tal como lo mandó la app) y los avisos al webhook. */
    zonaDd(zip, z) { ddZonas.set(String(zip), { millas: Number(z.millas ?? 3), cobertura: z.cobertura !== false }); },
    adelantarDd(ms) { ddReloj += ms; },
    avanzarDd(id, estado, extra = {}) {
      const e = ddEntregas.get(id); if (!e || !ESTADOS_DD.includes(estado)) throw new Error(`DoorDash: no puedo mover ${id} a ${estado}`);
      e.estado = estado; if (estado !== 'created' && estado !== 'cancelled' && !e.dasher) e.dasher = extra.dasher ?? 'Ana R.'; if (estado === 'created') e.dasher = null;
      if (extra.recogio) e.recogio = extra.recogio; if (estado === 'cancelled') e.motivo = extra.motivo ?? 'cancelled_by_creator'; return vistaDd(e);
    },
    /* 9dd-9 · La Reporting API: con o sin acceso (por ticket); una entrega que existe allá sin pasar por cotizar (la semana simulada: { fee, tip, estado, dia });
       otra tarifa en el reporte para una entrega (reporteDd(id, { fee })); y filas sueltas (reembolsos, ajustes, entregas que aquí no están). */
    accesoReportesDd(v) { ddAccesoReportes = !!v; },
    // Un reporte nuevo tarda n lecturas en estar listo (IN_PROGRESS): para probar que se retoma el mismo report_id en la vuelta siguiente.
    reportesTardanDd(n) { ddReporteTarda = Math.max(0, n | 0); },
    entregaDd(id, x = {}) { const e = { id, estado: x.estado ?? 'delivered', fee: x.fee ?? 975, tax: x.tax ?? 0, tip: x.tip ?? 0, order_value: 0, creada: ahoraDd(), cotizada: ahoraDd(), dia: x.dia,
      ref: crypto.randomBytes(8).toString('hex'), soporte: String(100000000 + ddEntregas.size), pickup_address: '', dropoff_address: '' }; ddEntregas.set(id, e); return e; },
    reporteDd(id, x) { const e = ddEntregas.get(id); if (!e) throw new Error(`DoorDash: no hay ${id}`); if (x.fee !== undefined) e.reporteFee = x.fee; if (x.dia !== undefined) e.dia = x.dia; },
    filaDd(f) { const id = crypto.randomBytes(8).toString('hex'); ddFilasExtra.push({ transaction_id: `tx-${id}`, delivery_uuid: f.delivery_uuid ?? id, external_delivery_id: f.external_delivery_id, external_store_id: '',
      transaction_type: f.transaction_type ?? 'DELIVERY', delivery_date: f.delivery_date, currency: 'USD', drive_fee: dolares(f.fee), drive_fee_tax: dolares(f.tax), dasher_tip: dolares(f.tip),
      refund_amount: dolares(f.refund), adjustments: dolares(f.adjustment) }); },
    csvDd,
    entregasDd: ddEntregas, fallarDd(n, estado) { for (let i = 0; i < n; i++) ddFallos.push(estado); }, sinFallosDd() { ddFallos.length = 0; },
    async avisarDd(url, autorizacion, avisos, o = {}) {
      const envios = avisos.flatMap((x) => Array.from({ length: Math.max(1, o.repetir ?? 1) }, () => x));
      if (o.desordenar) envios.reverse();
      const out = [];
      for (const x of envios) {
        const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(autorizacion ? { authorization: autorizacion } : {}) }, body: JSON.stringify(x) }).catch(() => null);
        out.push(r ? r.status : 0);
      }
      return out;
    },
    /* AO 5b · RSS: `dns(servidor, [direcciones])` es lo que contesta su DNS; `fuente(servidor, ruta, { estado, tipo, cuerpo, ubicacion, gzip, bytes, reintentar })`
       lo que contesta esa ruta (devuelve la fila: `llamadas` cuenta cuántas veces se pidió; se puede cambiar después, p. ej. x.estado = 200). */
    dns(h, ips) { dnsTabla.set(String(h).toLowerCase(), ips.map(String)); },
    fuente(h, ruta, r) { const x = { ...r, llamadas: 0 }; fuentes.set(`${String(h).toLowerCase()}${ruta}`, x); return x; },
    /* s1 · Cloudflare: las purgas que llegaron bien ({ zona, files }) y los próximos `n` pedidos que contestan `estado` (429, 500…). */
    /* whconn · Stripe: los endpoints del webhook que se crearon (con su secret: la prueba firma avisos con él) y si Connect está activado. */
    endpointsStripe, connectStripe(v) { connectActivo = !!v; },
    purgasCf, fallarCf(n, estado) { for (let i = 0; i < n; i++) fallosCf.push(estado); }, sinFallosCf() { fallosCf.length = 0; },
    registro,
    /* Las llamadas de un proveedor, de la más vieja a la más nueva; con `h` (huella sha256 hex), solo las firmadas con esa llave (en SES, la huella del ID que
       llegó en la credencial: el secreto nunca viaja). */
    llamadas(prov, h) { return registro.filter((x) => x.prov === prov && (h === undefined || x.huella === h)); },
    huella,
    cerrar() { return Promise.all(servidores.map(([, s]) => new Promise((ok) => { s.close(ok); s.closeAllConnections?.(); }))); },
  };
}

module.exports = { iniciar, huella };
