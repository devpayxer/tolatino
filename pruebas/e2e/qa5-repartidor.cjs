// QA5 · La app del Repartidor (pruebas exploratorias → arreglos). Cada comprobación falla sin su arreglo:
//  A (pantallas puras: cuenta-bloques, alta-bloques, turno-bloques, cargadas tal cual):
//   1. Quien guardó su vehículo pero aún no sube el primer papel (indep_status «none») tiene en Cuenta la fila «Termina tu alta» (antes no había cómo volver a «Tu alta»).
//      Un repartidor fijo (con equipo) o con el interruptor apagado no la ve.
//   2. «Estamos revisando tus papeles… no hace falta que hagas nada» solo si de verdad no falta nada de su parte; con papeles aprobados y sin cuenta de pagos o sin
//      verificación, dice «Te faltan pasos de tu parte».
//   3. Un documento «aprobado» con la fecha ya pasada se ve VENCIDO y la persona en pausa puede subir el vigente.
//   4. En pausa, la fuente «To'Latino» del turno dice que está en pausa por los documentos, no «siguen en revisión».
//   5. Un repartidor FIJO (sin libro) con entregas de su negocio no ve «Todavía no hay viajes» (los viajes son los tramos; contradecía «2 entregas esta semana»).
//  B (servido): la lista de Repartidores del Super Admin nombra «To'Latino» como equipo de un independiente (antes: «Sin equipo activo»); C: el detalle del
//     pedido en el panel del negocio no dice «Sin repartidores en la app» con un repartidor asignado y en camino.
// Uso: node pruebas/correr.mjs --servir qa5-repartidor   (la parte B necesita el servidor; con QA5_SIN_PANTALLAS=1 solo la A).
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const E2 = (a) => a;
const texto = (bl) => JSON.stringify(bl);
const stubsComunes = { '@/lib/dinero-comun': { usd: (c) => `$${(c / 100).toFixed(2)}` }, react: { createElement: () => null } };

function parteA() {
  console.log('A. Las pantallas');
  const CU = cargar('apps/web/app/repartidor/cuenta-bloques.ts', stubsComunes);
  const AL = cargar('apps/web/app/repartidor/alta-bloques.ts', stubsComunes);
  const TU = cargar('apps/web/app/repartidor/turno-bloques.ts', stubsComunes);
  const papeles = (docs, bgc, falta = null) => ({ estado: 'review', falta, documentos: docs, antecedentes: bgc });
  const doc = (tipo, estado, dias) => ({ id: tipo, tipo, nombre: { es: tipo, en: tipo }, estado, vence: '2027-01-01', dias, rechazo: null });
  const cuenta = (o) => ({ nombre: 'Rafa', tel: '', equipos: [], terminos: [], perfil: { estado: 'none', vehiculo: 'moto', nombre: 'Rafa' }, papeles: papeles([], null), pagos: null, calif: null, altaOn: true, ...o });
  const filasDe = (bl) => bl.flatMap((b) => (b.type === 'rows' ? b.items : []));
  const llama = (d) => { const o = { v: null }; const bl = CU.bloquesCuenta({ E2, es: true, d, verTrabajo: () => {}, verDocs: () => { o.v = 'docs'; }, verCobros: () => {} }); return { bl, o }; };

  console.log('1 · «Termina tu alta» en Cuenta');
  const r = llama(cuenta({}));
  const f = filasDe(r.bl).find((x) => x.key === 'docs');
  ok(!!f && /Termina tu alta/.test(f.t), 'perfil con alta empezada (estado none): la fila «Termina tu alta»');
  if (f) f.onClick();
  ok(r.o.v === 'docs', 'y lleva a los papeles');
  ok(!filasDe(llama(cuenta({ altaOn: false })).bl).some((x) => x.key === 'docs'), 'con el interruptor de la ciudad apagado, no sale');
  ok(!filasDe(llama(cuenta({ equipos: [{ id: '1', negocio: { id: 'n', nombre: 'N' }, vehiculo: 'moto', enLinea: false }] })).bl).some((x) => x.key === 'docs'), 'un repartidor fijo (con equipo) sin alta, no la ve');
  const enTramite = filasDe(llama(cuenta({ perfil: { estado: 'applying', vehiculo: 'moto', nombre: 'R' } })).bl);
  ok(enTramite.filter((x) => x.key === 'docs').length === 1 && !enTramite.some((x) => /Termina tu alta/.test(x.t || '')), 'ya en trámite: la fila «Documentos» de siempre (una sola)');

  console.log('2 · «Estamos revisando» no manda a esperar lo que solo ella puede hacer');
  const aprobados = [doc('license', 'approved', 300), doc('insurance', 'approved', 300), doc('registration', 'approved', 300)];
  const banco = { cuenta: { estado: 'enabled', pagos: true, banco: '6789' } };
  const alta = (estado, p, pagos) => texto(AL.bloquesAlta({ E2, es: true, d: { estado, papeles: p, pagos }, ir: () => {} }));
  let t = alta('review', papeles(aprobados, null), banco);
  ok(/Te faltan pasos de tu parte/.test(t) && !/no hace falta que hagas nada/.test(t), 'aprobados + banco, sin verificación: «Te faltan pasos de tu parte»');
  t = alta('review', papeles(aprobados, { estado: 'clear' }), null);
  ok(/Te faltan pasos de tu parte/.test(t) && /cuenta de pagos/.test(t), 'aprobados + verificación, sin banco: dice que falta la cuenta de pagos');
  t = alta('review', papeles([doc('license', 'pending', 300), doc('insurance', 'approved', 300), doc('registration', 'approved', 300)], { estado: 'clear' }), banco);
  ok(/Estamos revisando tus papeles/.test(t) && /no hace falta que hagas nada/.test(t), 'con un papel en revisión y todo lo demás hecho: «Estamos revisando» y a esperar');
  t = alta('review', papeles([doc('license', 'pending', 300)], { estado: 'invited' }), null);
  ok(/Estamos revisando tus papeles/.test(t) && /avanzar con los pasos que faltan/.test(t) && !/no hace falta que hagas nada/.test(t), 'con un papel en revisión y pasos por hacer: puede avanzar');

  console.log('3 · Aprobado pero vencido');
  const venc = [doc('license', 'approved', 300), doc('insurance', 'approved', -1), doc('registration', 'approved', 300)];
  const bl = AL.bloquesAlta({ E2, es: true, d: { estado: 'paused', papeles: papeles(venc, { estado: 'clear' }, { es: 'Tu seguro no está al día', en: 'x', codigo: 'papeles:insurance' }), pagos: banco }, ir: () => {} });
  const seg = filasDe(bl).find((x) => x.key === 'insurance');
  ok(seg && /VENCIDO/.test(seg.tag) && !/APROBADO/.test(seg.tag), 'el seguro con fecha pasada dice VENCIDO, no APROBADO');
  ok(/Subir el documento vigente/.test(texto(bl)), 'y en pausa se ofrece «Subir el documento vigente»');

  console.log('5 · Ganancias de un fijo');
  const gan = (viajes, negocios) => texto(CU.bloquesGanancias({ E2, es: true, g: { conLibro: false, saldo: null, entregasFijo: { hoy: 0, semana: 2, propinasHoy: 0, propinasSemana: 0, conAcuerdo: false, acordadoHoy: 0, acordadoSemana: 0, sinAcuerdoHoy: 0, sinAcuerdoSemana: 0 },
    enCamino: [], fallido: null, negocios, viajes, viajesTotal: viajes.length, movs: { filas: [], siguiente: null }, hoy: {}, semana: {}, dias: [], totalDias: 0 }, cobro: null, pend: false, cobrar() {}, verMovs() {}, verViajes() {}, irCobros() {} }));
  const neg = [{ id: 'n', nombre: 'Sabor', entregas: 2, propinas: 0, acordadoCents: null, periodo: null }];
  ok(!/Todavía no hay viajes/.test(gan([], neg)), 'fijo con 2 entregas del negocio: sin «Todavía no hay viajes»');
  ok(/Todavía no hay viajes/.test(gan([], [])), 'sin ninguna entrega: el vacío de siempre');

  console.log('4 · La fuente To’Latino en pausa');
  const turno = (estado) => ({ perfil: true, enLinea: false, suspendido: false, fuentes: [{ id: '1', kind: 'independent', nombre: null, receiving: false, puede: false, estado }] });
  const tt = (estado) => texto(TU.bloquesTurno({ E2, t: turno(estado), nombre: 'R', pend: false, hoy: { entregas: 0, propinas: 0 }, sinUbic: null, conectar() {}, desconectar() {}, fuente() {}, ocupadas: {}, unirme() {} }));
  ok(/En pausa: revisa tus documentos/.test(tt('paused')) && !/siguen en revisión/.test(tt('paused')), 'en pausa: «En pausa: revisa tus documentos en Perfil»');
  ok(/siguen en revisión/.test(tt('review')), 'en revisión: lo de siempre');
}

async function parteB() {
  console.log('\nB. Super Admin: la lista de Repartidores');
  const { chromium } = require('playwright');
  const { prepararGuardado } = require('../lib/envios-prueba.cjs');
  const X = await prepararGuardado();
  let br = null;
  try {
    await X.publicar();
    const sql = (q) => require('child_process').execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    br = await chromium.launch();
    const ctx = await br.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-US' }), pg = await ctx.newPage();
    sql('truncate otp_codes');
    await pg.goto(ENT.B + '/entrar');
    const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
    await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
    await pg.goto(ENT.B + '/admin/repartidores?q=In%C3%A9s'); await pg.waitForTimeout(2500);
    const txt = (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
    const i = txt.indexOf('Inés');
    ok(i >= 0, 'la lista trae a Inés (independiente)');
    const fila = txt.slice(i, i + 160);
    ok(/To.Latino/.test(fila) && !/Sin equipo activo/.test(fila), `su fila dice «To’Latino» y no «Sin equipo activo» (${fila.slice(0, 90)})`);
  } finally { if (br) await br.close(); await X.cerrar(); }
}

async function parteC() {
  console.log('\nC. Panel del negocio: el pedido con repartidor asignado');
  const { chromium } = require('playwright');
  const sql = (q) => require('child_process').execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
  const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
  // El pedido en camino con repartidor lo crea la prueba (no depende de la semilla ni de lo que otras pruebas hayan entregado o soltado antes);
  // al final lo deja como lo encontró: su pedido se va.
  const CK = 'c0e1c6b0-0a05-4000-8000-0000000000c5';
  const DRV = sql(`select d.id || '|' || d.user_id from delivery_drivers d where d.business_id = 'sabor-dominicano' and d.status = 'active' order by d.id limit 1`).split('|');
  const CLI = sql(`select id from users where phone = '+15705550210'`) || sql(`select id from users where phone <> '' order by created_at, id limit 1`);
  // Nada se borra (estados): si una corrida anterior dejó su pedido, se reutiliza; al terminar queda cancelado.
  const PREV = sql(`select id || '|' || number from operations where client_key = '${CK}'`).split('|');
  const NUM = PREV[1] || sql(`select nextval('operations_order_seq')::text`);
  let OPID = '';
  if (DRV[0] && PREV[0]) { sql(`update operations set status = 'confirmed', stage = 'on_the_way', driver_id = ${DRV[0]} where id = ${PREV[0]}`); OPID = PREV[0]; }
  else if (DRV[0]) OPID = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, answered_at, confirmed_at, ready_at, client_key, driver_id, is_test, details)
    values ('${NUM}', 'order', 'hzl', 'sabor-dominicano', '${CLI}', 'confirmed', 'on_the_way', 'delivery', 'entrega', 900, 54, 1254, now() - interval '35 minutes', now() - interval '33 minutes', now() - interval '33 minutes', now() - interval '15 minutes', '${CK}', ${DRV[0]}, true, '{"to":{"street":"701 N Wyoming St","zip":"18201"}}'::jsonb) returning id`).split('\n')[0];
  if (OPID && sql(`select count(*) from delivery_tracks where operation_id = ${OPID}`) === '0') {
    sql(`insert into delivery_tracks (operation_id, city_id, business_id, rider_user_id, driver_id, started_step, sharing_from, customer_from, is_test) values (${OPID}, 'hzl', 'sabor-dominicano', '${DRV[1]}', ${DRV[0]}, 'recogi', now() - interval '8 minutes', now() - interval '8 minutes', true)`);
  }
  const op = OPID ? NUM : '';
  ok(!!op, `la prueba prepara un pedido de Sabor Dominicano en camino con repartidor (${op || 'ninguno'})`);
  // La fila «REPARTIDOR» solo sale si el negocio entrega con su equipo (delivery_settings.who): otra prueba pudo dejarlo con app externa (la nocturna del
  // 22 dic, 50953547010). Se pone aquí y se devuelve como estaba.
  const QUIEN = sql(`select who from delivery_settings where business_id = 'sabor-dominicano'`);
  if (QUIEN && QUIEN !== 'team') sql(`update delivery_settings set who = 'team' where business_id = 'sabor-dominicano'`);
  const limpiar = () => { if (OPID) sql(`update operations set status = 'cancelled' where id = ${OPID}`); if (QUIEN && QUIEN !== 'team') sql(`update delivery_settings set who = '${QUIEN}' where business_id = 'sabor-dominicano'`); };
  if (!op) return;
  try { await panelC(op); } finally { limpiar(); }
}

async function panelC(op) {
  const { chromium } = require('playwright');
  const sql = (q) => require('child_process').execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
  const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
  const dueno = sql(`select right(u.phone, 10) from businesses b join users u on u.id = b.owner_user_id where b.id = 'sabor-dominicano'`);
  const br = await chromium.launch();
  try {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-US' }), pg = await ctx.newPage();
    sql('delete from otp_codes');
    await pg.goto(ENT.B + '/entrar');
    const ac = await api(pg, '/api/cuenta/codigo', { telefono: dueno });
    await api(pg, '/api/cuenta/verificar', { telefono: dueno, codigo: ac.codigoPrueba });
    // 11 dic · Hoy va por pestañas: el pedido en camino está en «En camino» (con el buscador por su número, aunque haya más de 20).
    await pg.goto(ENT.B + `/panel/sabor-dominicano/hoy?h=camino&q=${op}`);
    await pg.getByText(`Pedido #${op}`).first().click({ timeout: 30000 });
    // «REPARTIDOR» también sale en la lista de Hoy: se espera el estado del repartidor DENTRO del detalle, no la palabra en cualquier parte.
    const det = pg.locator('[data-screen-label="Panel v2 · detalle"], [role="dialog"]');
    await pg.getByText('Va en camino', { exact: false }).last().waitFor({ timeout: 30000 }).catch(() => {});
    const t = (await pg.locator('body').innerText()).replace(/\s+/g, ' '), bien = /REPARTIDOR/.test(t) && /Va en camino/.test(t);
    ok(bien, 'el detalle muestra al repartidor «Va en camino»');
    if (!bien) console.log('  · en el detalle: ' + (await det.first().innerText().catch(() => t)).replace(/\s+/g, ' ').slice(0, 700));
    ok(!/Sin repartidores en la app/.test(t), 'y no dice «Sin repartidores en la app»');
  } finally { await br.close(); }
}

(async () => {
  const t0 = Date.now();
  try { parteA(); if (!process.env.QA5_SIN_PANTALLAS) { await parteB(); await parteC(); } }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${fallas ? '✗' : '✓'} qa5-repartidor: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
