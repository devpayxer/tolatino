// 24 dic (ADM-50, VII) · Tras un «no» del banco, el siguiente intento estrena llave; un doble toque o un corte de red es el mismo intento y nunca retiene dos veces.
//   1 · La regla (lib/pagos/intento-tarjeta.ts, dentro de retener y retenerPlataforma) con un Stripe de mentira que recuerda sus llaves, como el de verdad.
//   2 · Lo mismo con el simulador del sandbox: sin respuesta y otra tarjeta → se pregunta, se suelta lo retenido y se retiene una sola vez.
//   3 · En pantalla: patrocinio de un negocio (teléfono) y de un evento (computadora): la 0002 sale rechazada, se cambia a la 4242 sin salir y se cobra una vez.
// Uso: node pruebas/e2e/intento-nuevo.cjs   Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), crypto = require('crypto'), path = require('path');
const { chromium } = require('playwright'), { cargar } = require('../lib/ts-servidor.cjs');
const { entrarComo, medios, negocioSinDueno, sql, tarjeta, telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, CAP = process.env.PRUEBAS_CAPTURAS || '';
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const D = cargar('apps/web/lib/db.ts'), U = sql(`select id from users order by created_at, id limit 1`), uno = () => crypto.randomUUID();
// Soltar por la regla de cobros (soltarSuelta), con la pasarela que se prueba; el acceso, como lo declara el sistema.
const LUEGO = (P) => { const suelta = async (pi) => ({ e: (await P().liberar(pi)).ok ? 'liberada' : 'retenida' }); return { '../acceso-db': { qAcceso: async (_a, q, v) => D.db().query(q, v) },
  '../cobros': { soltarSuelta: suelta, soltarVerificacion: async (pi) => { const r = await suelta(pi); if (r.e === 'liberada') await D.db().query(`update payment_actions set status = 'soltada' where pi = $1 and status in ('pendiente', 'verificada')`, [pi]); return r; } } }; };
class ErrorStripe extends Error { constructor(tipo, codigo, rechazo, m, estado) { super(codigo ?? tipo); Object.assign(this, { tipo, codigo, rechazo, estado, intento: null }); } }

/* Un Stripe que guarda la respuesta de cada Idempotency-Key. `banco`: qué contesta la siguiente llave nueva. */
function stripeFalso() {
  const F = { llaves: new Map(), pis: new Map(), banco: 'si', corta: false, enviadas: 0 };
  F.stripe = async (met, ruta, p, o = {}) => {
    if (met === 'GET' && ruta.endsWith('/search')) { const ref = /:'([^']+)'/.exec(p.query)[1]; return { data: [...F.pis.values()].filter((x) => x.metadata.tl_intencion === ref), has_more: false }; }
    const id = ruta.split('/')[3];
    if (met === 'GET') return F.pis.get(id);
    if (ruta.endsWith('/cancel')) { F.pis.get(id).status = 'canceled'; return F.pis.get(id); }
    F.enviadas++;
    const cuerpo = JSON.stringify(p), ya = F.llaves.get(o.idem);
    if (ya && ya.cuerpo !== cuerpo) throw new ErrorStripe('idempotency_error', null, null, '', 400);
    if (!ya) {
      if (F.banco === 'no') F.llaves.set(o.idem, { cuerpo, error: ['card_error', 'card_declined', 'insufficient_funds', '', 402] });
      else if (F.banco === 'cae') F.llaves.set(o.idem, { cuerpo, error: ['api_error', null, null, '', 500] });
      else { const pi = { id: 'pi_' + crypto.randomBytes(8).toString('hex'), status: 'requires_capture', amount: p.amount, metadata: p.metadata, payment_method: { card: { brand: 'visa', last4: '4242' } } }; F.pis.set(pi.id, pi); F.llaves.set(o.idem, { cuerpo, pi: { ...pi } }); }
    }
    if (F.corta) throw new ErrorStripe('red', null, null, '', 0);
    const r = F.llaves.get(o.idem); if (r.error) throw new ErrorStripe(...r.error); return r.pi;
  };
  F.retenidos = () => [...F.pis.values()].filter((x) => x.status === 'requires_capture').length;
  F.P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, '../llaves-proveedores': { llaveYa: () => 'sk_test_x', llave: async () => 'sk_test_x' },
    './stripe': { ErrorStripe, stripe: F.stripe, stripeArchivo: async () => { throw new Error('no'); } }, '../tiendas/revision': { pagoBloqueado: async () => null }, ...LUEGO(() => F.P) }).pasarela;
  return F;
}
async function regla() {
  console.log('1 · La regla, con las llaves de Stripe');
  const mk = () => { const F = stripeFalso(), clave = uno(), pago = (pm, mas = {}) => F.P.retener({ centavos: 1500, comision: 120, destino: 'acct_1PruebaADM50', pm, idem: `cita-${clave}-${pm.slice(-24)}`, meta: { appointment: 'C-1' }, usuario: { id: U }, ...mas }); return { F, clave, pago }; };
  const A = `pm_${crypto.randomBytes(10).toString('hex')}`, Z = `pm_${crypto.randomBytes(10).toString('hex')}`;
  { const { F, pago } = mk(); F.banco = 'no'; const r = await pago(A); ok(!r.ok && r.codigo === 'insufficient_funds', 'el banco dice que no'); F.banco = 'si';
    const s = await pago(A); ok(s.ok && F.retenidos() === 1, 'la MISMA tarjeta, ya con fondos, vuelve a preguntar al banco y pasa');
    const t = await pago(A); ok(t.ok && t.pi === s.pi && F.retenidos() === 1, 'tocar otra vez es el mismo intento: el mismo cobro'); }
  { const { F, pago } = mk(); F.banco = 'no'; await pago(A); F.banco = 'si'; const s = await pago(Z); ok(s.ok && F.retenidos() === 1, 'otra tarjeta tras el «no» pasa a la primera'); }
  { const { F, pago } = mk(), r = await Promise.all([pago(A), pago(A), pago(A)]); ok(r.every((x) => x.ok && x.pi === r[0].pi) && F.retenidos() === 1, 'tres toques a la vez: una sola retención'); }
  { const { F, pago } = mk(); F.corta = true; const r = await pago(A); F.corta = false; const s = await pago(A); ok(!r.ok && !r.definitivo && s.ok && F.retenidos() === 1, 'se cortó la red y salió: reintentar encuentra la misma, no retiene otra'); }
  { const { F, pago } = mk(); F.corta = true; await pago(A, { meta: { appointment: 'C-1' } }); F.corta = false; const s = await pago(A, { meta: { appointment: 'C-2' } }); ok(s.ok && F.retenidos() === 1, 'y aunque el número de la orden sea otro en el segundo toque'); }
  { const { F, pago } = mk(); F.corta = true; await pago(A); F.corta = false; const s = await pago(A, { centavos: 1800 }); ok(s.ok && F.retenidos() === 1 && F.pis.get(s.pi).amount === 1800, 'sin respuesta y cambió el total: se suelta lo de antes y queda una, por el total nuevo'); }
  { const { F, pago } = mk(); F.corta = true; await pago(A); F.corta = false; const r = await pago(A, { comision: 90 }), s = await pago(A, { comision: 90 }); ok(!r.ok && s.ok && F.retenidos() === 1, 'si la llave ya no sirve, el siguiente toque pregunta primero y queda una'); }
  { const { F, pago, clave } = mk(); F.corta = true; await pago(A); sql(`update card_attempts set created_at = now() - interval '24 hours', sent_at = now() - interval '24 hours' where base_idem like 'cita-${clave}-%'`); F.llaves.clear(); F.corta = false; const s = await pago(A); ok(s.ok && F.retenidos() === 1, 'al día siguiente Stripe ya olvidó la llave: se pregunta antes y no queda otra retenida'); }
  { const { F, pago, clave } = mk(); F.corta = true; await pago(A); F.corta = false; const s = await pago(Z); ok(s.ok && F.retenidos() === 1, 'sin respuesta y otra tarjeta: se pregunta, se suelta la primera y queda una');
    ok(sql(`select string_agg(status, ',' order by id) from card_attempts where grp = 'cita-${clave}-*'`) === 'soltado,retenido', 'y queda anotado qué pasó con cada intento'); }
  { const { F, pago } = mk(); F.corta = true; const st = F.stripe; await pago(A); F.corta = false; F.pis.clear(); const r = await pago(Z); ok(!r.ok && r.codigo === 'sin_respuesta' && F.retenidos() === 0 && st, 'si todavía no se sabe, se pide esperar y no se cobra con la otra'); }
  { const { pago, F } = mk(), s = await pago(A); F.pis.get(s.pi).status = 'canceled'; const t = await pago(A); ok(t.ok && t.pi !== s.pi && F.retenidos() === 1, 'lo que se soltó no se da por retenido: es otro intento'); }
  { const { pago, F } = mk(), s = await pago(A), t = await pago(A, { centavos: 9900 }); ok(s.ok && t.ok && t.pi !== s.pi && F.retenidos() === 1 && F.pis.get(t.pi).amount === 9900, 'retenido sin compra y cambió el total: se suelta y queda una, por el nuevo'); }
  { const { pago, F } = mk(), s = await pago(A), pi = s.pi; // la compra es suya: antes tomaba el último pago de la base, y en una recién sembrada no hay ninguno
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, stripe_payment_intent, amount_cents, held_cents, status, held_at, simulated) select o.id, '${U}', o.business_id, o.city_id, 'full', '${pi}', 1500, 1500, 'held', now(), true from operations o where o.business_id is not null and not exists (select 1 from payments p where p.operation_id = o.id) order by o.id limit 1`);
    ok(sql(`select count(*) from payments where stripe_payment_intent = '${pi}'`) === '1', 'hay una compra guardada con esa retención');
    const t = await pago(A, { centavos: 9900 }); ok(!t.ok && F.pis.get(pi).status === 'requires_capture', 'lo que respalda una compra guardada nunca se suelta'); sql(`delete from payments where stripe_payment_intent = '${pi}'`); }
  { const { pago, F } = mk(); F.banco = 'cae'; const r = await pago(A); F.banco = 'si'; const s = await pago(A); ok(!r.ok && !r.definitivo && !s.ok, 'Stripe se cayó: no se sabe, se pide esperar'); 
    sql(`update card_attempts set sent_at = now() - interval '3 minutes' where status = 'revisar' and pm = '${A}'`); const t = await pago(A); ok(t.ok && F.retenidos() === 1, 'y a los dos minutos la misma tarjeta pasa, sin quedarse con esa llave caída'); }
  { const { pago, F, clave } = mk(); await pago(A, { fuera: true }); ok(sql(`select count(*) from card_attempts where grp = 'cita-${clave}-*'`) === '0' && F.llaves.has(`ret-cita-${clave}-${A.slice(-24)}`), 'lo que se cobra sin la persona delante conserva sus llaves'); }
}
async function simulador() {
  console.log('2 · El simulador');
  const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('no'); } }, '../tiendas/revision': { pagoBloqueado: async () => null }, ...LUEGO(() => P) }).pasarela;
  const clave = uno(), pago = (l4) => { const pm = `pm_sim_visa_${l4}`; return P.retenerPlataforma({ centavos: 1500, pm, idem: `pat-negocio-x-${clave}-pm${pm}`, grupo: 'patrocinio-negocio', meta: { kind: 'x' }, usuario: { id: U } }); };
  const a = await pago('0408'), b = await pago('4242');
  ok(!a.ok && b.ok && sql(`select (select status from sim_intents where id = 'pi_sim_pat-negocio-x-${clave}-pmpm_sim_visa_0408') || ',' || (select status from sim_intents where id = '${b.pi}')`) === 'canceled,requires_capture', 'salió sin contestar, se cambió de tarjeta: la primera se soltó y queda una');
  const v = await pago('3184'), w = await pago('3184'); ok(v.ok && v.estado === 'accion' && w.pi === v.pi, 'mientras el banco pide confirmar, es el mismo intento');
  const c2 = uno(), otra = () => P.retenerPlataforma({ centavos: 1500, pm: 'pm_sim_visa_3184', idem: `pat-negocio-x-${c2}-pmpm_sim_visa_3184`, grupo: 'patrocinio-negocio', meta: { kind: 'x' }, usuario: { id: U } });
  const g = await otra(); await P.simBanco(g.pi, false); const h = await otra(); ok(h.ok && h.estado === 'accion' && h.pi !== g.pi, 'si el banco no aceptó la verificación, el siguiente toque abre otra');
  const c3 = uno(), monto = (c) => P.retenerPlataforma({ centavos: c, pm: 'pm_sim_visa_3184', idem: `pat-negocio-x-${c3}-pmpm_sim_visa_3184`, grupo: 'patrocinio-negocio', meta: { kind: 'x' }, usuario: { id: U } });
  const k = await monto(1500); await P.simBanco(k.pi, true); const l = await monto(2500); ok(l.estado === 'accion' && l.pi !== k.pi && sql(`select status from sim_intents where id = '${k.pi}'`) === 'canceled', 'confirmado por un monto y cambió el total: no sirve para el nuevo');
  await P.simBanco(v.pi, true); const z = await pago('3184'); ok(z.ok && z.estado === 'retenido' && z.pi === v.pi, 'confirmado, queda retenido ESE cobro');
}
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 60; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + (await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(-500)); };
const cambia = async (p, l4) => { await clic(p.getByRole('button', { name: 'Cambiar', exact: true })); const h = p.locator('[data-screen-label="Método de pago"]'); await clic(h.getByText(new RegExp(l4))); await clic(h.getByText(/^Usar /)); await h.first().waitFor({ state: 'detached', timeout: 8000 }); };
async function recorrido(b, que, movil) {
  const tel = telLibre(), c = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 }, deviceScaleFactor: CAP ? 2 : 1 });
  await medios(c); const p = await c.newPage(); await entrarComo(p, tel, { nombre: 'Dos', apellido: 'Tarjetas' });
  const u = sql(`select id from users where phone = '+1${tel}'`); tarjeta(tel, '4242', { predeterminada: false }); tarjeta(tel, '0002');
  const N = negocioSinDueno('boxeo-el-campeon', `Dos ${que}`).id;
  sql(`update businesses set owner_user_id = '${u}' where id = '${N}'`); sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access) values ('${N}', '${u}', 'owner', 'Dueña', '{all}')`);
  let ev = null;
  if (que === 'evento') { ev = eventoDe(N); await p.goto(`${B}/panel/${N}/eventos?det=evt:pat:${ev}`); }
  else { sql(`update sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now(), auto_renew = false where city_id = 'hzl' and category_id = 'NEG-DEPORTE' and status = 'activo'`); await p.goto(`${B}/panel/${N}/cobros/patrocinio`); }
  await clic(p.getByRole('button', { name: /^Continuar · / })); await clic(p.getByRole('button', { name: /^Pagar \$/ }));
  await p.getByText(/Tu banco la rechazó/).first().waitFor({ timeout: 15000 }); ok(true, `${que}: la 0002 sale rechazada`);
  if (CAP) await p.screenshot({ path: path.join(CAP, `${que}-1-rechazada.png`) });
  await cambia(p, '4242'); await clic(p.getByRole('button', { name: /^Pagar \$/ }));
  await p.getByText(/Ya sale|Listo\./).first().waitFor({ timeout: 15000 }); if (CAP) await p.screenshot({ path: path.join(CAP, `${que}-2-pagada.png`) });
  const r = sql(`select count(*) || '|' || max(card_last4) from sponsorship_payments where business_id = '${N}' and kind = '${que}'`); ok(r === '1|4242', `${que}: sin salir de la pantalla, la 4242 se cobra, una sola vez (${r})`);
  await c.close();
}
function eventoDe(N) { // un evento publicado de este negocio (las fechas las arma la base)
  sql(`update businesses set modules_on = array(select distinct x from unnest(modules_on || array['eventos']) x), modules_off = modules_off - 'eventos' where id = '${N}'`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${N}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  const tk = JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 50, off: false }]), quien = `(select id from users where phone = '+15705550199')`;
  const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, kind, span_days)
    values ('', 'hzl', '${N}', 'noche', '{"es":"Dos tarjetas","en":"Two cards"}', (now() at time zone 'America/New_York')::date + 30, 1200, 1380, 'tickets', 'live', now(), now(), ${quien}, 0, ${quien}, 21, '${tk}'::jsonb, 'single', 1) returning id`).split('\n')[0];
  sql(`select evt_sincronizar_fechas(${id})`); return id;
}
(async () => {
  let b; try { await regla(); await simulador(); console.log('3 · En pantalla'); b = await chromium.launch(); await recorrido(b, 'negocio', true); await recorrido(b, 'evento', false); console.log(`\nintento-nuevo: ${n} comprobaciones`); await b.close(); process.exit(0); }
  catch (e) { console.log('✗', String(e.message).slice(0, 900)); if (b) await b.close(); process.exit(1); }
})();
