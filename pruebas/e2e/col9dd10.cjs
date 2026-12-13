// 9dd-10 · La cola «Por firmar» del Super Admin (Colas), vista como persona, en teléfono 390×844 y escritorio 1440×900 (x2):
// la liberación a dos firmas de una entrega de DoorDash que espera su segunda firma. Datos propios de ESTA corrida (usuarios, negocio, pedido y
// entrega con su primera firma), sin tocar los de la semilla. Lo que se mira: la fila «Por firmar» en Colas, el caso con su nota, la fila de quién
// firmó y quién falta, el botón «Firmar y liberar» SOLO para la persona nombrada (nunca para quien pidió la firma ni para otra), el mismo
// caso en inglés, y que al caducar la firma el caso ya no ofrece firmar. Firmar de verdad (DoorDash, dinero, doble firma) lo prueban dlv9dd3 y adm9dd8.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto'), fs = require('fs');
const { entrarComo, telLibre, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, CAP = process.env.PRUEBAS_CAPTURAS || ENT.S + '/cap/', RUN = crypto.randomBytes(3).toString('hex');
fs.mkdirSync(CAP, { recursive: true });
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const hay = async (p, re, veces = 80) => { for (let i = 0; i < veces; i++) { if (await vis(p.getByText(re))) return true; await dormir(250); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const btn = (p, t) => p.locator('button, [role="button"]', { hasText: t });
const VISTAS = [['tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }]];

(async () => {
  const t0 = Date.now();
  const tA = telLibre(), tB = telLibre(), tC = telLibre(), tCli = telLibre();
  const user = (tel, nom) => sql(`insert into users (phone, first_name, last_name) values ('+1${tel}', '${nom}', 'Dd10 ${RUN}') returning id`).split('\n')[0];
  const A = user(tA, 'Pidio'), Bn = user(tB, 'Nombrada'), C = user(tC, 'Otra'), CLI = user(tCli, 'Clienta');
  for (const u of [A, Bn, C]) sql(`insert into staff_members (user_id, role, cities) values ('${u}', 'finanzas', array['hzl']::text[]) on conflict (user_id) do update set status = 'active', role = 'finanzas', cities = excluded.cities`);
  // Todo el equipo entra con segundo factor: el de ficción de las pruebas lo da por staff_mfa_pruebas (sin esto /admin manda a /admin/dos-pasos).
  sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${tA}', 'col9dd10 · propia'), ('+1${tB}', 'col9dd10 · propia'), ('+1${tC}', 'col9dd10 · propia') on conflict do nothing`);
  const NEG = `d10-${RUN}`, NUM = String(1e11 + crypto.randomInt(0, 8e11));
  sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address) values ('${NEG}', 'hzl', 'NEG-FOOD', 'Fonda Dd10 ${RUN}', 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201')`);
  // El pedido y su entrega (sin el disparador de «pedido con entrega»: es un fixture) en soporte desde hace 1 hora, con la primera firma de A nombrando a Nombrada.
  const ent = sql(`begin; set local session_replication_role = replica;
    insert into operations (number, kind, city_id, business_id, user_id, status, pay_mode, client_key, is_test, service_fee_cents, small_order_fee_cents) values ('${NUM}', 'order', 'hzl', '${NEG}', '${CLI}', 'confirmed', 'app', gen_random_uuid(), true, 0, 0);
    insert into drive_deliveries (operation_id, city_id, business_id, attempt, external_delivery_id, status, dispatch_reason, support_at, support_reason) select id, 'hzl', '${NEG}', 1, 'tl-d10-${RUN}-1', 'created', 'a_mano', now() - interval '1 hour', 'cancel_not_allowed' from operations where number = '${NUM}' returning id; commit;`).split('\n').find((l) => /^\d+$/.test(l));
  ok(/^\d+$/.test(ent), `la entrega de la prueba (${ent}) está en soporte`);
  const firma = (extra = '') => sql(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', '${A}', 'drive.soltar_soporte_firma', 'drive_delivery', '${ent}', 'hzl',
      jsonb_build_object('segunda', '${Bn}'), 'Dasher sin respuesta y DoorDash ya no la tiene') returning id`);
  firma();
  const qid = sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('firmar', 'drive_delivery', '${ent}', '${NEG}', 'hzl') returning id`).split('\n')[0];
  const br = await chromium.launch(); const errs = [];
  try {
    for (const [v, o] of VISTAS) {
      // Nombrada (la segunda firma): ve el caso y el botón.
      let ctx = await br.newContext(o); let p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
      await entrarComo(p, tB);
      await p.goto(B + '/admin/colas');
      ok(await hay(p, /Por firmar/), `${v} · la cola «Por firmar» sale en Colas`);
      ok(await hay(p, new RegExp('Fonda Dd10 ' + RUN)), `${v} · la fila del caso lleva el negocio`);
      await p.screenshot({ path: `${CAP}/col9dd10-${v}-lista.png`, fullPage: false });
      await p.goto(B + '/admin/colas?caso=' + qid);
      ok(await hay(p, /Firmar y liberar/), `${v} · la persona nombrada ve «Firmar y liberar»`);
      let t = await texto(p);
      ok(/Pidio/.test(t) && /Nombrada/.test(t) && /Dasher sin respuesta/.test(t), `${v} · el caso dice quién firmó, quién falta y el motivo`);
      ok(!/Tú firmaste/.test(t), `${v} · a la persona nombrada no se le dice que ya firmó`);
      await sleepShot(p, `${v}-nombrada`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${v} · sin scroll de lado`);
      // En inglés.
      await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      await p.goto(B + '/admin/colas?caso=' + qid);
      ok(await hay(p, /Sign and release/), `${v} · en inglés: «Sign and release»`);
      t = await texto(p); ok(/To sign/.test(t), `${v} · en inglés: «To sign»`);
      await sleepShot(p, `${v}-nombrada-en`);
      await ctx.close();
      // Quien pidió la firma: ve el caso, no puede firmar.
      ctx = await br.newContext(o); p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
      await entrarComo(p, tA); await p.goto(B + '/admin/colas?caso=' + qid);
      ok(await hay(p, /Tú firmaste/), `${v} · quien pidió la firma lee que falta la otra persona`);
      ok(!(await vis(btn(p, /Firmar y liberar/))), `${v} · quien pidió la firma NO tiene «Firmar y liberar»`);
      await sleepShot(p, `${v}-solicitante`);
      await ctx.close();
      // Otra persona del equipo: no es la nombrada, no firma.
      ctx = await br.newContext(o); p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
      await entrarComo(p, tC); await p.goto(B + '/admin/colas?caso=' + qid);
      await hay(p, /Pidio/);
      ok(!(await vis(btn(p, /Firmar y liberar/))), `${v} · otra persona del equipo (no la nombrada) NO tiene «Firmar y liberar»`);
      await ctx.close();
    }
    // La firma caduca: el caso ya no ofrece firmar.
    sql(`begin; set local session_replication_role = replica; update audit_entries set at = now() - interval '30 hours' where action = 'drive.soltar_soporte_firma' and target_id = '${ent}'; commit;`);
    const ctx = await br.newContext(VISTAS[1][1]); const p = await ctx.newPage();
    await entrarComo(p, tB); await p.goto(B + '/admin/colas?caso=' + qid);
    ok(await hay(p, /Esa firma ya no vale/), 'con la firma caducada el caso lo dice («Esa firma ya no vale»)');
    ok(!(await vis(btn(p, /Firmar y liberar/))), 'con la firma caducada (30 h) ya no se ofrece «Firmar y liberar»');
    await ctx.close();
    ok(!errs.length, `sin errores en las páginas (${errs.join(' | ').slice(0, 300) || 'ninguno'})`);
  } finally {
    sql(`update queue_items set status = 'decided', decision = 'caducada', decided_at = now() where id = ${qid} and status = 'open'`);
    sql(`delete from staff_mfa_pruebas where phone in ('+1${tA}', '+1${tB}', '+1${tC}')`);
    await br.close();
  }
  console.log(`OK col9dd10 · ${n} comprobaciones (${Math.round((Date.now() - t0) / 1000)} s)`);
  async function sleepShot(p, nom) { await dormir(500); await p.screenshot({ path: `${CAP}/col9dd10-${nom}.png`, fullPage: true }); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
