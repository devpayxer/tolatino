// 9 dic (encargo whconn) · Las DOS firmas de los avisos de Stripe y «Conectar los avisos de Stripe» (guardián webhookConnectConSuSecreto).
//   A. La ruta REAL del webhook (transpilada, en este proceso; la base de pruebas): un aviso de la plataforma con su secreto pasa; uno de Connect con el
//      suyo pasa; los cruzados (plataforma con `account`, Connect sin `account` o con una cuenta que no es acct_…) → 400 y anotados UNA vez (Stripe
//      reintenta); cada secreto solo aplica SUS tipos (payment_intent.succeeded con la de Connect y account acct_x → 400, anotado, no se aplica);
//      las dos firmas iguales → decide la forma; una v1 multibyte → 400 (no 500); un secreto viejo → 400 sin anotar; uno de hace 6 min → 400.
//   B. Con el servidor de pruebas (su firma de la plataforma viene del ENTORNO: servir.sh) y el simulador de Stripe: Salud dice que falta la firma de
//      Connect; pegar en Connect la misma firma que la de la plataforma → 409 sin gastar el código; «Conectar» (código al teléfono) → «No se conectó
//      nada: … viene del entorno», ni un endpoint creado ni apagado, Stripe sin llamar y el código sin gastar.
//   C. conectarAvisos REAL en este proceso: sin TOLATINO_URL → no registra; una firma del entorno → no toca Stripe; sin ellas crea los dos endpoints
//      con la lista exacta y guarda sus secretos en el llavero (nunca el texto en la base ni la auditoría); guardarTexto no deja la misma en las dos;
//      el SERVIDOR acepta el aviso de Connect con la firma guardada y rechaza payment_intent.succeeded con ella.
//   D. Probar y Salud en el servidor; capturas teléfono 390 y escritorio 1440 (ES; una en EN).
//   E. Reusar (y a la vez), actualizar, rotar desde cero (2 creados, no 4), la firma que pasa al entorno con endpoints vivos → no apaga ninguno,
//      Connect no activado, una llave real en el sandbox, producción sin https.
// Uso: node pruebas/correr.mjs --servir stripe9conn
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs'); const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL'); process.exit(1); }
const B = ENT.B, OUT = ENT.S + '/cap/', CAP = process.env.STRIPE9CONN_CAP || OUT;
fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const RUN = crypto.randomBytes(4).toString('hex'), T0 = sql(`select now()::text`);
const sha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const al = (k) => crypto.randomBytes(k).toString('base64').replace(/[^A-Za-z0-9]/g, '').padEnd(k, 'x').slice(0, k);
const whsec = () => 'whsec_' + al(32);
const VIVA = () => ['sk', 'live', al(40)].join('_'); // una llave REAL de mentira (forma, no valor)
const firmar = (cuerpo, sec, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${crypto.createHmac('sha256', sec).update(`${t}.${cuerpo}`).digest('hex')}`;
// La lista exacta de cada endpoint, del código (no escrita aquí).
const EVF = fs.readFileSync(ENT.RAIZ + '/apps/web/lib/stripe-eventos.ts', 'utf8');
const conj = (nm) => [...((new RegExp(`export const ${nm}: ReadonlySet<string> = new Set\\(\\[([^\\]]*)\\]\\)`).exec(EVF) ?? [])[1] ?? '').matchAll(/"([a-z_.]+)"/g)].map((m) => m[1]).sort();
const DC = conj('DE_CONNECT'), DP = conj('DE_PLATAFORMA');
const KINDS = "('stripe_secret_key','stripe_webhook_secret','stripe_webhook_secret_connect')";
const limpiar = () => sql(`set session_replication_role = replica; delete from store_secret_reads where secret_id in (select id from store_secrets where kind in ${KINDS}); delete from store_secrets where kind in ${KINDS}; delete from store_secret_checks where kind in ${KINDS}; select pg_notify('tl_config', 'prueba stripe9conn')`);
const SIMPROV = require('../../scripts/proveedores-sim/sim.cjs');

// ── Los módulos reales, en este proceso ──
const D = cargar('apps/web/lib/db.ts');
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, after) values ('staff', $1, $2, $3, $4, $5)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, JSON.stringify(a.after ?? null)]);
const EV = cargar('apps/web/lib/stripe-eventos.ts', { '@/lib/correo/recibos': { reciboPedido: async () => undefined }, '@/lib/pedido-sin-cobro': { decirSinCobro: async () => true }, '@/lib/db': D, '@/lib/disputas': {}, '@/lib/cobros': {}, '@/lib/dinero-alertas': {}, '@/lib/avisos': {} });
const SEC = {}; // los secretos que «tiene» el servidor de este proceso (el doble del lector)
const ENVK = new Set(); // los tipos que, para este proceso, vienen del ENTORNO del servidor (revisión: «Conectar» no los toca)
const LL = { llave: async (k) => SEC[k] ?? null, llaveYa: (k) => SEC[k] ?? null, olvidarLlaves() {}, origenes: async () => [...ENVK].map((tipo) => ({ tipo, origen: 'entorno', sombra: false })) };
const stripeLib = cargar('apps/web/lib/pagos/stripe.ts', { '../llaves-proveedores': LL });
class Resp { constructor(b, i) { this.body = b; this.status = i?.status ?? 200; } static json(j) { const r = new Resp(JSON.stringify(j)); r.j = j; return r; } }
const WH = cargar('apps/web/app/api/stripe/webhook/route.ts', { 'next/server': { NextResponse: Resp }, '@/lib/pagos/stripe': stripeLib, '@/lib/stripe-eventos': EV, '@/lib/llaves-proveedores': LL });
const local = async (ev, sec, t, cab) => { const c = JSON.stringify(ev); const r = await WH.POST(new Request('http://localhost/api/stripe/webhook', { method: 'POST', body: c, headers: { 'stripe-signature': cab ?? firmar(c, sec, t) } })); return r.status; };
const http = async (ev, sec) => { const c = JSON.stringify(ev); return (await fetch(B + '/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': firmar(c, sec) }, body: c })).status; };
const evPlat = (k) => ({ id: `evt_fake_s9c_p${k}_${RUN}`, type: 'payment_intent.canceled', created: Math.floor(Date.now() / 1000), data: { object: { id: `pi_fake_s9c_${k}_${RUN}`, object: 'payment_intent' } } });
const evConn = (k, account = `acct_fakeS9c${RUN}`) => ({ id: `evt_fake_s9c_c${k}_${RUN}`, type: 'account.updated', created: Math.floor(Date.now() / 1000), ...(account === null ? {} : { account }),
  data: { object: { id: `acct_fakeS9c${RUN}x`, object: 'account', charges_enabled: false, payouts_enabled: false, requirements: { currently_due: [] } } } });
const anotados = (id) => sql(`select count(*) from audit_entries where target_kind = 'stripe_event' and target_id = '${id}' and action = 'stripe.webhook.rechazado'`);
const enEventos = (id) => sql(`select count(*) from stripe_events where id = '${id}'`);

const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const enFila = (p, nombre, accion) => p.locator('div').filter({ has: p.getByText(nombre, { exact: true }) }).filter({ has: p.getByText(accion, { exact: true }) }).last().getByText(accion, { exact: true });
const ADM = '5705550199';
const NOM_CONN = 'Stripe · firma de los avisos de las cuentas conectadas (Connect)';

(async () => {
  limpiar();
  process.on('exit', () => { try { limpiar(); } catch { /* sin base */ } });
  const P1 = whsec(), C1 = whsec(), VIEJO = whsec();

  console.log('A · La ruta: cada firma con su forma');
  SEC.STRIPE_WEBHOOK_SECRET = P1; SEC.STRIPE_WEBHOOK_SECRET_CONNECT = C1;
  ok(await local(evPlat(1), P1) === 200 && enEventos(evPlat(1).id) === '1', 'aviso de la plataforma (sin account) con su secreto → 200 y anotado en stripe_events');
  ok(await local(evConn(1), C1) === 200 && enEventos(evConn(1).id) === '1', 'aviso de Connect (con account acct_…) con su secreto → 200');
  ok(await local(evPlat(1), P1) === 200, 'el mismo aviso otra vez → 200 (repetido: misma idempotencia de siempre)');
  const cruz1 = { ...evPlat(2), account: `acct_fakeS9c${RUN}` };
  ok(await local(cruz1, P1) === 400 && anotados(cruz1.id) === '1' && enEventos(cruz1.id) === '0', 'firma de la plataforma CON account → 400, anotado y sin aplicar');
  ok(await local(cruz1, P1) === 400 && anotados(cruz1.id) === '1', 'Stripe lo reintenta → 400 y sigue anotado UNA vez');
  const cruz2 = evConn(2, null);
  ok(await local(cruz2, C1) === 400 && anotados(cruz2.id) === '1' && enEventos(cruz2.id) === '0', 'firma de Connect SIN account → 400 y anotado');
  const cruz3 = evConn(3, 'cuenta_rara');
  ok(await local(cruz3, C1) === 400 && anotados(cruz3.id) === '1', 'firma de Connect con una cuenta que no es acct_… → 400');
  const det = JSON.parse(sql(`select after::text from audit_entries where target_id = '${cruz1.id}' and action = 'stripe.webhook.rechazado'`));
  ok(det.firma === 'plataforma' && det.tipo === 'payment_intent.canceled' && det.cuenta === `acct_fakeS9c${RUN}` && sql(`select actor_kind from audit_entries where target_id = '${cruz1.id}'`) === 'system', 'la auditoría dice qué firma, qué tipo y qué cuenta (como sistema)');
  ok(await local(evPlat(3), VIEJO) === 400 && anotados(evPlat(3).id) === '0', 'firma con un secreto viejo (rotado) → 400, sin anotar (no es de Stripe)');
  ok(await local(evConn(4), C1, Math.floor(Date.now() / 1000) - 360) === 400, 'firma de hace 6 minutos → 400 (la misma tolerancia de siempre)');
  delete SEC.STRIPE_WEBHOOK_SECRET_CONNECT;
  ok(await local(evConn(5), C1) === 400 && enEventos(evConn(5).id) === '0', 'sin el secreto de Connect, sus avisos no pasan la firma');
  ok(await local(evPlat(4), P1) === 200, '… y los de la plataforma siguen entrando');
  SEC.STRIPE_WEBHOOK_SECRET_CONNECT = C1;
  // Revisión (Sonnet) · Cada secreto solo aplica los tipos de SU endpoint.
  const tx1 = { id: `evt_fake_s9c_t1_${RUN}`, type: 'payment_intent.succeeded', account: 'acct_x', created: Math.floor(Date.now() / 1000), data: { object: { id: `pi_fake_s9c_t1_${RUN}`, object: 'payment_intent' } } };
  ok(await local(tx1, C1) === 400 && anotados(tx1.id) === '1' && enEventos(tx1.id) === '0', 'payment_intent.succeeded firmado con el secreto de Connect (y account acct_x) → 400, anotado, no se aplica');
  ok(await local(tx1, C1) === 400 && anotados(tx1.id) === '1', '… y su reintento: sigue anotado UNA vez');
  const tx2 = evConn(30, null);
  ok(await local(tx2, P1) === 400 && anotados(tx2.id) === '1' && enEventos(tx2.id) === '0', 'account.updated firmado con el secreto de la plataforma (sin account) → 400, anotado, no se aplica');
  const tx3 = { ...evPlat(31), type: 'customer.created' };
  ok(await local(tx3, P1) === 400 && anotados(tx3.id) === '1' && enEventos(tx3.id) === '0', 'un tipo que no es de ningún endpoint (customer.created) → 400 y anotado');
  const tx4 = { ...evConn(32), type: 'payout.paid', data: { object: { id: `po_fake_s9c_${RUN}`, object: 'payout', status: 'paid' } } };
  const st4 = await local(tx4, C1); // aplicarlo usa módulos que aquí son dobles vacíos: lo que se mira es que PASE la firma (no 400, sin rechazo anotado)
  ok(st4 !== 400 && anotados(tx4.id) === '0' && enEventos(tx4.id) === '1', `payout.paid firmado con el secreto de Connect → pasa la firma y llega a procesarse (${st4})`);
  const det2 = JSON.parse(sql(`select after::text from audit_entries where target_id = '${tx1.id}' and action = 'stripe.webhook.rechazado'`));
  ok(det2.firma === 'connect' && det2.tipo === 'payment_intent.succeeded', 'la auditoría del rechazo por tipo dice qué firma y qué tipo');
  // Las dos firmas iguales (el entorno podría traerlas así): decide la forma, y después el tipo.
  SEC.STRIPE_WEBHOOK_SECRET_CONNECT = P1;
  ok(await local(evPlat(5), P1) === 200 && enEventos(evPlat(5).id) === '1', 'las dos firmas iguales: un aviso SIN account cuenta como de la plataforma → entra');
  ok(await local(evConn(6), P1) === 200 && enEventos(evConn(6).id) === '1', '… uno CON account cuenta como de Connect → entra');
  const tx5 = { ...evPlat(33), account: `acct_fakeS9c${RUN}` };
  ok(await local(tx5, P1) === 400 && anotados(tx5.id) === '1' && enEventos(tx5.id) === '0', '… un tipo de la plataforma CON account (cuenta como de Connect) → 400 y anotado');
  SEC.STRIPE_WEBHOOK_SECRET_CONNECT = C1;
  // Una firma v1 con letras de varios bytes (64 letras, 128 bytes): 400, no 500.
  const t9 = Math.floor(Date.now() / 1000);
  ok(await local(evPlat(34), P1, t9, `t=${t9},v1=${'é'.repeat(64)}`) === 400, 'una firma v1 con letras de varios bytes → 400 (antes: 500)');

  console.log('B · El servidor: Salud y «Conectar» con la firma de la plataforma en el ENTORNO (servir.sh)');
  const SIM = await SIMPROV.iniciar({ stripe: ENT.P.provStripe });
  const SK = 'sk_test_' + al(40); SIM.aceptar('stripe', SK);
  const br = await chromium.launch(), errs = [];
  const pagina = async (k, w, lang = 'es-US') => { const cx = await br.newContext({ viewport: { width: w, height: w > 500 ? 900 : 844 }, deviceScaleFactor: w > 500 ? 1 : 2, locale: lang });
    const p = await cx.newPage(); p.on('pageerror', (e) => errs.push(`${k}: ${e.message}`)); return p; };
  const pa = await pagina('esc', 1440); await entrar(pa, ADM);
  await pa.goto(B + '/admin/sistema/salud'); await pa.getByText('PROVEEDORES · SUS LLAVES (SIN VALORES)').waitFor({ timeout: 30000 });
  ok((await texto(pa)).includes('falta la firma de las cuentas conectadas: sus avisos se rechazan'), 'Salud: falta la firma de las cuentas conectadas y lo dice');
  ok(await http(evConn(10), whsec()) === 400, 'el servidor sin la firma de Connect: un aviso de Connect → 400');
  // La llave secreta (de prueba) en el llavero, por la ruta de siempre (código al teléfono).
  const codigo = async (p) => { sql(`delete from otp_codes where purpose in ('login', 'llavero')`); return (await p.evaluate(async () => (await fetch('/api/admin/llavero/codigo', { method: 'POST' })).json())).codigoPrueba; };
  const pegar = (p, tipo, c, v) => p.evaluate(async ([t, c, v]) => { const f = new FormData(); f.set('tipo', t); f.set('codigo', c); f.set('motivo', 'stripe9conn'); f.set('valor', v); const r = await fetch('/api/admin/llavero', { method: 'POST', body: f }); return { st: r.status, ...(await r.json()) }; }, [tipo, c, v]);
  const rsk = await pegar(pa, 'stripe_secret_key', await codigo(pa), SK);
  ok(rsk.ok, 'la llave secreta de prueba queda en el llavero');
  const sinGastar = () => sql(`select count(*) from otp_codes where purpose = 'llavero' and used_at is null and expires_at > now()`);
  // Revisión 3 · Pegar en la fila de Connect el MISMO secreto que la plataforma (aquí, la del entorno): no se guarda, y el código no se gasta.
  const rIg = await pegar(pa, 'stripe_webhook_secret_connect', await codigo(pa), ENT.sec('STRIPE_WEBHOOK_SECRET'));
  ok(rIg.st === 409 && /tienen que ser distintas/.test(rIg.msg) && /must differ/.test(rIg.en) && sinGastar() === '1' && sql(`select count(*) from store_secrets where kind = 'stripe_webhook_secret_connect'`) === '0',
    'pegar en Connect la misma firma que la de la plataforma → 409 «tienen que ser distintas», nada guardado y el código sin gastar');
  // Con un código malo: lo que se sabe sin Stripe (aquí, la firma del entorno) va ANTES del código → 409, sin intento gastado, y Stripe sin tocar.
  const sinCod = await pa.evaluate(async () => (await fetch('/api/admin/llavero/stripe-avisos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ codigo: '000000' }) })).status);
  ok(sinCod === 409 && SIM.endpointsStripe.length === 0 && sql(`select coalesce(max(attempts), 0) from otp_codes where purpose = 'llavero' and used_at is null`) === '0', '«Conectar» con un código malo y la firma en el entorno → 409 antes de mirar el código (ni un intento gastado) y Stripe sin tocar');
  await pa.goto(B + '/admin/sistema/integraciones?tab=proveedores'); await pa.getByText(/STRIPE · COBROS CON TARJETA · \d DE 4/).waitFor({ timeout: 30000 });
  ok((await texto(pa)).includes(NOM_CONN), 'la fila nueva de la firma de Connect está en Proveedores');
  await pa.screenshot({ path: CAP + 's9c-proveedores-1440.png', fullPage: true });
  await pa.getByText('Conectar los avisos de Stripe', { exact: true }).first().click();
  await pa.getByText('Mandar el código', { exact: true }).waitFor({ timeout: 20000 });
  sql(`delete from otp_codes where purpose in ('login', 'llavero')`);
  await pa.getByText('Mandar el código', { exact: true }).click(); const m = await pa.getByText(/MODO PRUEBAS · tu código es \d{6}/).textContent();
  await pa.getByRole('textbox', { name: 'CÓDIGO DE 6 NÚMEROS' }).fill(/(\d{6})/.exec(m)[1]);
  await pa.screenshot({ path: CAP + 's9c-conectar-1440.png', fullPage: true });
  const llamadasAntes = SIM.llamadas('stripe').length;
  await pa.getByRole('button', { name: 'Conectar', exact: true }).click();
  await pa.getByText(/No se conectó nada/).waitFor({ timeout: 30000 });
  const msgEnv = await texto(pa);
  // Revisión 1 y 4 · La firma de la plataforma viene del entorno (servir.sh): ni crea ni apaga nada, lo dice, y el código NO se gasta.
  ok(msgEnv.includes('la firma de los avisos de la plataforma viene del entorno del servidor') && msgEnv.includes('déjala como está'), '«Conectar» con la firma de la plataforma en el entorno: lo dice (se quita de ahí o se deja)');
  ok(SIM.endpointsStripe.length === 0 && SIM.llamadas('stripe').length === llamadasAntes, '… y no crea ni apaga ningún endpoint en Stripe (ni lo llama)');
  ok(sinGastar() === '1', '… y el código del teléfono sigue sin gastar (se mira antes)');
  ok(sql(`select count(*) from store_secrets where kind in ('stripe_webhook_secret','stripe_webhook_secret_connect')`) === '0', '… y el llavero no cambia');
  await pa.screenshot({ path: CAP + 's9c-conectar-entorno-1440.png', fullPage: true });

  console.log('C · conectarAvisos real (en este proceso): sin TOLATINO_URL, una firma del entorno, crear, y el servidor con la firma guardada');
  process.env.TOLATINO_ENTORNO = 'pruebas'; process.env.STRIPE_API_BASE = `http://127.0.0.1:${ENT.P.provStripe}`;
  SEC.STRIPE_SECRET_KEY = SK; delete SEC.STRIPE_WEBHOOK_SECRET; delete SEC.STRIPE_WEBHOOK_SECRET_CONNECT;
  const LLV = cargar('apps/web/lib/tiendas/llavero.ts', { '../admin': { auditar }, '../db': D });
  const mkAV = (entorno) => cargar('apps/web/lib/pagos/stripe-avisos.ts', { '../admin': { auditar }, '../db': D, '../entorno': { ENTORNO: entorno }, '../llaves-proveedores': LL,
    '../stripe-eventos': EV, '../tiendas/llavero': LLV, './stripe': stripeLib });
  const AV = mkAV('pruebas'), ACT = sql(`select id from users where phone like '%${ADM}' order by id limit 1`);
  const tolUrl = process.env.TOLATINO_URL; delete process.env.TOLATINO_URL;
  let antes = SIM.llamadas('stripe').length;
  const r0 = await AV.conectarAvisos(ACT);
  ok(!r0.ok && r0.error === 'sin_servidor' && SIM.llamadas('stripe').length === antes, 'sin TOLATINO_URL explícita (un servidor local con sk_test_) → no registra nada a nombre del sandbox');
  process.env.TOLATINO_URL = 'https://pruebas.tolatino.com';
  ENVK.add('stripe_webhook_secret_connect');
  const rE = await AV.conectarAvisos(ACT);
  ok(!rE.ok && rE.error === 'firma_del_entorno' && rE.detalle === 'stripe_webhook_secret_connect' && SIM.llamadas('stripe').length === antes && SIM.endpointsStripe.length === 0, 'con la firma de Connect en el entorno → firma_del_entorno, Stripe sin tocar');
  ENVK.clear();
  const r1c = await AV.conectarAvisos(ACT);
  ok(r1c.ok && r1c.pasos.every((p) => p.accion === 'creado') && r1c.connect === 'activado', 'sin firmas en el entorno: crea los dos endpoints y dice que Connect está activado');
  const E = SIM.endpointsStripe;
  const ep = E.find((x) => x.connect === false), ec = E.find((x) => x.connect === true);
  ok(E.length === 2 && ep && ec && ep.url === ec.url && ep.url === 'https://pruebas.tolatino.com/api/stripe/webhook', `dos endpoints, la misma dirección (${ep?.url})`);
  ok(JSON.stringify([...ep.enabled_events].sort()) === JSON.stringify(DP) && JSON.stringify([...ec.enabled_events].sort()) === JSON.stringify(DC), 'con la lista EXACTA de cada uno (DE_PLATAFORMA / DE_CONNECT del código)');
  ok(ep.metadata.tolatino === 'stripe_webhook_secret' && ec.metadata.tolatino === 'stripe_webhook_secret_connect', 'cada uno marcado con su tipo del llavero');
  const fila = (k) => sql(`select fingerprint || '|' || (meta->>'endpoint') || '|' || version from store_secrets where kind = '${k}' and retired_at is null`).split('|');
  ok(fila('stripe_webhook_secret')[0] === sha(ep.secret) && fila('stripe_webhook_secret')[1] === ep.id, 'la firma de la plataforma en el llavero: la huella del secreto que dio Stripe y su endpoint');
  ok(fila('stripe_webhook_secret_connect')[0] === sha(ec.secret) && fila('stripe_webhook_secret_connect')[1] === ec.id, 'la de Connect, igual');
  ok(sql(`select position(convert_to('${ec.secret}', 'UTF8') in blob_enc) from store_secrets where kind = 'stripe_webhook_secret_connect'`) === '0', 'en la base, el sobre cifrado (nunca el texto)');
  ok(sql(`select count(*) from audit_entries where at >= '${T0}' and (coalesce(after::text, '') || coalesce(reason, '')) like '%${ec.secret.slice(6, 26)}%'`) === '0' && !JSON.stringify(r1c).includes(ec.secret.slice(6, 26)), 'ningún secreto en la auditoría ni en lo que devuelve');
  ok(sql(`select count(*) from audit_entries where at >= '${T0}' and action = 'llavero.stripe_avisos'`) === '1', 'la conexión queda en la auditoría (quién, qué hizo)');
  // Revisión 3 · guardar en Connect el secreto VIVO de la plataforma (del llavero): no se deja.
  let rep = null; try { await D.tx((t) => LLV.guardarTexto(t, { tipo: 'stripe_webhook_secret_connect', valor: ep.secret, meta: {}, actor: ACT, motivo: 'stripe9conn igual' })); } catch (e) { rep = e; }
  ok(rep && rep.name === 'FirmaRepetida' && fila('stripe_webhook_secret_connect')[0] === sha(ec.secret), 'guardarTexto: la firma de Connect igual a la de la plataforma (llavero) → no se guarda');
  // El servidor relee el llavero por NOTIFY: el aviso de Connect con SU secreto entra.
  sql(`select pg_notify('tl_config', 'stripe9conn')`);
  let st = 0; for (let i = 0; i < 20 && st !== 200; i++) { st = await http(evConn(11), ec.secret); if (st !== 200) await dormir(500); }
  ok(st === 200, 'el servidor: el aviso de Connect firmado con el secreto que guardó «Conectar» → 200');
  ok(await http({ ...evPlat(11), account: `acct_fakeS9c${RUN}` }, ENT.sec('STRIPE_WEBHOOK_SECRET')) === 400, 'en el servidor, un aviso de la plataforma con account → 400');
  ok(await http({ ...evConn(12), type: 'payment_intent.succeeded', account: 'acct_x' }, ec.secret) === 400, 'en el servidor, payment_intent.succeeded con la firma de Connect → 400');

  console.log('D · Lo que se ve: Probar, Salud, teléfono y EN');
  await pa.goto(B + '/admin/sistema/integraciones?tab=proveedores'); await pa.getByText(/STRIPE · COBROS CON TARJETA · \d DE 4/).waitFor({ timeout: 30000 });
  await enFila(pa, NOM_CONN, 'Probar').click();
  await pa.getByText('La llave sirve: el proveedor contestó.').waitFor({ timeout: 20000 });
  ok(sql(`select ok::text || '|' || result from store_secret_checks where kind = 'stripe_webhook_secret_connect' order by id desc limit 1`) === 'true|sirve', '«Probar» de la firma de Connect: su endpoint existe, encendido, con sus eventos');
  await enFila(pa, 'Stripe · firma de los avisos de la plataforma (webhook)', 'Probar').click();
  await dormir(1500);
  await pa.screenshot({ path: CAP + 's9c-proveedores-despues-1440.png', fullPage: true });
  await pa.goto(B + '/admin/sistema/salud'); await pa.getByText('PROVEEDORES · SUS LLAVES (SIN VALORES)').waitFor({ timeout: 30000 });
  let T = await texto(pa);
  ok(!T.includes('falta la firma de las cuentas conectadas') && T.includes('los dos endpoints de los avisos, comprobados'), 'Salud: ya no falta la de Connect y los dos endpoints están comprobados');
  ok(T.includes('avisos con la firma cruzada en 7 días'), 'Salud cuenta los avisos con la firma cruzada');
  await pa.screenshot({ path: CAP + 's9c-salud-1440.png', fullPage: true });
  const pt = await pagina('tel', 390); await entrar(pt, ADM);
  await pt.goto(B + '/admin/sistema/integraciones?tab=proveedores'); await pt.getByText(/STRIPE · COBROS CON TARJETA · \d DE 4/).waitFor({ timeout: 30000 });
  ok(await pt.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'teléfono: sin scroll horizontal en Proveedores');
  await pt.screenshot({ path: CAP + 's9c-proveedores-390.png', fullPage: true });
  await pt.getByText('Conectar los avisos de Stripe', { exact: true }).first().click(); await pt.getByText('Mandar el código', { exact: true }).waitFor({ timeout: 20000 });
  sql(`delete from otp_codes where purpose in ('login', 'llavero')`);
  await pt.getByText('Mandar el código', { exact: true }).click(); const mt = await pt.getByText(/MODO PRUEBAS · tu código es \d{6}/).textContent();
  await pt.getByRole('textbox', { name: 'CÓDIGO DE 6 NÚMEROS' }).fill(/(\d{6})/.exec(mt)[1]);
  ok(await pt.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'teléfono: sin scroll horizontal en Conectar');
  await pt.screenshot({ path: CAP + 's9c-conectar-390.png', fullPage: true });
  await pt.getByRole('button', { name: 'Conectar', exact: true }).click(); await pt.getByText(/No se conectó nada/).waitFor({ timeout: 30000 });
  ok(await pt.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'teléfono: el «no» de la firma del entorno, sin scroll horizontal');
  await pt.screenshot({ path: CAP + 's9c-conectar-entorno-390.png', fullPage: true });
  await pt.goto(B + '/admin/sistema/salud'); await pt.getByText('PROVEEDORES · SUS LLAVES (SIN VALORES)').waitFor({ timeout: 30000 });
  await pt.screenshot({ path: CAP + 's9c-salud-390.png', fullPage: true });
  const pe = await pagina('en', 1440, 'en-US'); await entrar(pe, ADM);
  await pe.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
  await pe.goto(B + '/admin/sistema/integraciones?tab=proveedores'); await pe.waitForLoadState('networkidle');
  await pe.screenshot({ path: CAP + 's9c-proveedores-en-1440.png', fullPage: true });

  console.log('E · conectarAvisos: reusar, a la vez, actualizar, rotar, otra llave, Connect apagado');
  const enc = () => E.filter((x) => x.status === 'enabled');
  const [r1, r2] = await Promise.all([AV.conectarAvisos(ACT), AV.conectarAvisos(ACT)]);
  ok(r1.ok && r2.ok && [...r1.pasos, ...r2.pasos].every((p) => p.accion === 'reusado') && E.length === 2 && r1.apagados + r2.apagados === 0, 'otra vez (y dos a la vez): reusa los dos, ni uno de más');
  ec.enabled_events = ['account.updated']; ec.status = 'disabled';
  ok((await AV.probarAvisos('stripe_webhook_secret_connect')).resultado === 'endpoint_apagado', '«Probar» con el endpoint apagado → endpoint_apagado');
  const r3 = await AV.conectarAvisos(ACT);
  ok(r3.ok && r3.pasos.find((p) => p.tipo === 'stripe_webhook_secret_connect').accion === 'actualizado' && ec.status === 'enabled' && JSON.stringify([...ec.enabled_events].sort()) === JSON.stringify(DC), 'un endpoint con otros eventos y apagado → actualizado y encendido (mismo secreto)');
  // Desde cero (sin sus llaves en el llavero), dos toques a la vez: 2 nuevos (no 4) y los viejos apagados (su secreto ya no está).
  sql(`set session_replication_role = replica; delete from store_secrets where kind in ('stripe_webhook_secret','stripe_webhook_secret_connect')`);
  const viejoConn = ec.secret;
  const [r4, r5] = await Promise.all([AV.conectarAvisos(ACT), AV.conectarAvisos(ACT)]);
  const creados = [...(r4.pasos ?? []), ...(r5.pasos ?? [])].filter((p) => p.accion === 'creado').length;
  ok(r4.ok && r5.ok && creados === 2 && E.length === 4 && enc().length === 2 && r4.apagados + r5.apagados === 2, `desde cero y a la vez: ${creados} creados, ${E.length - enc().length} viejos apagados, 2 encendidos`);
  const ec2 = enc().find((x) => x.connect === true);
  ok(fila('stripe_webhook_secret_connect')[0] === sha(ec2.secret) && fila('stripe_webhook_secret_connect')[1] === ec2.id, 'el llavero tiene el secreto del endpoint nuevo');
  sql(`select pg_notify('tl_config', 'stripe9conn')`);
  st = 0; for (let i = 0; i < 20 && st !== 200; i++) { st = await http(evConn(20), ec2.secret); if (st !== 200) await dormir(500); }
  ok(st === 200, 'el servidor usa el secreto nuevo de Connect');
  ok(await http(evConn(21), viejoConn) === 400, 'el secreto viejo (de un endpoint apagado, ya no en el llavero) → 400 en el servidor');
  // Con endpoints vivos: si la firma pasa al entorno, «Conectar» no apaga NADA (mataría el webhook que hoy verifica).
  ENVK.add('stripe_webhook_secret'); antes = SIM.llamadas('stripe').length;
  const rE2 = await AV.conectarAvisos(ACT);
  ok(!rE2.ok && rE2.error === 'firma_del_entorno' && enc().length === 2 && SIM.llamadas('stripe').length === antes, 'con endpoints vivos y la firma de la plataforma en el entorno: no apaga ninguno');
  ENVK.clear();
  SIM.connectStripe(false);
  const r6 = await AV.conectarAvisos(ACT);
  ok(r6.ok && r6.connect === 'no_activado', 'Connect sin activar: «Conectar» lo dice (no_activado)');
  ok((await AV.probarAvisos('stripe_webhook_secret_connect')).resultado === 'connect_no_activado' && (await AV.probarAvisos('stripe_webhook_secret')).ok, '«Probar»: la de Connect dice que Connect no está activado; la de la plataforma sirve');
  SIM.connectStripe(true);
  antes = SIM.llamadas('stripe').length;
  SEC['STRIPE_SECRET_KEY'] = VIVA();
  const r7 = await AV.conectarAvisos(ACT);
  ok(!r7.ok && r7.error === 'llave_de_otro_entorno' && SIM.llamadas('stripe').length === antes, 'una llave REAL en el sandbox → no toca Stripe');
  SEC.STRIPE_SECRET_KEY = SK;
  const AVP = mkAV('produccion'); SEC['STRIPE_SECRET_KEY'] = VIVA();
  process.env.TOLATINO_URL = 'http://ejemplo.local';
  ok((await AVP.conectarAvisos(ACT)).error === 'sin_servidor', 'en producción sin una dirección https propia → no conecta');
  if (tolUrl === undefined) delete process.env.TOLATINO_URL; else process.env.TOLATINO_URL = tolUrl;
  ok(!errs.length, `sin errores en las páginas${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await br.close(); await SIM.cerrar(); await D.db().end?.();
  console.log(`\n${n} comprobaciones · stripe9conn`);
  process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
