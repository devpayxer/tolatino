// 24 dic (VIII · 1147) · «Cambiar banco» de la cuenta de cobro: solo el dueño, lo decide el servidor, con un código a su teléfono y aviso por la campana y el correo.
//   1 · el dueño, en el teléfono: pide el código, uno equivocado no abre nada, el bueno abre una vez; quedan la auditoría, el aviso y el correo;
//   2 · quien maneja Cobros, en computadora y en inglés: ve la cuenta y el botón apagado; y si manda la acción con SU sesión, el servidor dice que no;
//   3 · una cuenta a medias (Stripe pide un dato, o la está revisando) siempre se puede terminar;
//   4 · «Conectar» tampoco abre una cuenta que ya recibe.
// Uso: node pruebas/e2e/cambiar-banco.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const N = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, sql = N.sql, CAP = process.env.PRUEBAS_CAPTURAS || '';
if (CAP) fs.mkdirSync(CAP, { recursive: true });
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓ ' + m); };
const hex = () => crypto.randomBytes(5).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const crudo = async (fn) => { const k = await db.connect(); try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
const viva = async (b) => (await q1(`select stripe_account_id as a from stripe_accounts where business_id = $1`, [b]))?.a ?? null;
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const errores = [];
const pagina = async (br, tel) => { const x = await br.newContext(tel ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: CAP ? 2 : 1 });
  await N.medios(x); const p = await x.newPage(); p.on('pageerror', (e) => errores.push(e.message.slice(0, 160))); return p; };
const foto = async (p, k) => { if (CAP) { await p.waitForTimeout(600); await p.screenshot({ path: path.join(CAP, `${k}.png`), fullPage: true }); } };
const conectar = async (p, id) => { await p.goto(`${B}/panel/${id}/cobros`); await clic(p.getByRole('button', { name: 'Conectar con Stripe' })); await p.getByText('Tu cuenta de cobros', { exact: true }).first().waitFor({ timeout: 20000 }); };


(async () => {
  const br = await chromium.launch();
  try {
    const A = await N.publicarBarberia(br, { nombre: 'Ana', apellido: 'Banco' }), id = A.id;
    const pa = await pagina(br, true); await N.entrarComo(pa, A.tel); await conectar(pa, id);
    await db.query(`update users set email = $2, email_verified = true where phone = $1`, [`+1${A.tel}`, `ana-${hex()}@ejemplo.test`]);
    const uA = (await q1(`select id::text as u from users where phone = $1`, [`+1${A.tel}`])).u;
    const abiertos = async () => (await q1(`select count(*)::int as n from audit_entries where action = 'cobros.cambiar_banco' and target_id = $1`, [id])).n;
    const codigos = async (tel) => (await q1(`select count(*)::int as n from otp_codes where phone = $1 and purpose = 'bank_change'`, [`+1${tel}`])).n;
    const boton = (p, t) => p.getByRole('button', { name: t, exact: true });

    console.log('1 · El dueño');
    await db.query(`update otp_codes set created_at = created_at - interval '5 minutes' where phone = $1`, [`+1${A.tel}`]); // el del inicio de sesión: entre códigos hay una espera
    await clic(boton(pa, 'Cambiar banco')); await pa.getByText(/Sandbox: el código es \d{6}/).first().waitFor({ timeout: 15000 });
    const cod = /el código es (\d{6})/.exec(await pa.locator('body').innerText())[1]; await foto(pa, 'banco-1-codigo');
    ok((await codigos(A.tel)) === 1 && (await abiertos()) === 0, 'el código sale a su teléfono y todavía no se abrió nada');
    const campo = async () => vis(pa.getByPlaceholder('482913'));
    await (await campo()).fill(cod === '111111' ? '222222' : '111111'); await clic(boton(pa, 'Seguir a Stripe'));
    await pa.getByText('Ese código no es. Revísalo.').first().waitFor({ timeout: 15000 });
    ok((await abiertos()) === 0, 'con un código que no es, no se abre');
    await (await campo()).fill(cod); await clic(boton(pa, 'Seguir a Stripe'));
    await pa.getByText(/Código confirmado/).first().waitFor({ timeout: 15000 });
    ok((await abiertos()) === 1, 'con el suyo sí, y queda en la auditoría');
    const av = await q(`select 1 from notifications where user_id = $1::uuid and tpl = 'biz_banco_abierto'`, [uA]), co = await q1(`select subject, status from email_outbox where user_id = $1::uuid and tpl = 'bank_change'`, [uA]);
    ok(av.length === 1 && /cambio de tu banco/.test(co?.subject ?? ''), 'le avisamos en la campana y por correo');
    ok((await q1(`select used_at is not null as u from otp_codes where phone = $1 and purpose = 'bank_change' order by created_at desc limit 1`, [`+1${A.tel}`])).u, 'y el código ya no sirve otra vez');

    console.log('2 · Quien maneja Cobros');
    const telM = N.telLibre(), pm = await pagina(br, false); await N.entrarComo(pm, telM, { nombre: 'Mara', apellido: 'Caja' });
    const uM = (await q1(`select id::text as u from users where phone = $1`, [`+1${telM}`])).u;
    await db.query(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'staff', 'Mara', 'active', '{pay}')`, [id, uM]);
    await pm.goto(`${B}/panel/${id}/cobros`); await pm.getByText('Tu cuenta de cobros', { exact: true }).first().waitFor({ timeout: 15000 });
    const bm = await vis(boton(pm, 'Cambiar banco'));
    ok(!!bm && (await bm.isDisabled().catch(() => false) || (await bm.getAttribute('aria-disabled')) === 'true') && /Solo el dueño puede cambiar el banco/.test(await pm.locator('body').innerText()), 've la cuenta, el botón apagado y por qué');
    await pm.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await pm.reload(); await pm.getByText('Only the owner can change the bank', { exact: false }).first().waitFor({ timeout: 15000 }); await foto(pm, 'banco-2-miembro-en');
    // La pantalla del dueño, ya abierta, con la sesión de Mara: lo decide el servidor.
    await db.query(`update otp_codes set created_at = created_at - interval '5 minutes' where phone = $1`, [`+1${A.tel}`]);
    await pa.goto(`${B}/panel/${id}/cobros`); await vis(boton(pa, 'Cambiar banco'));
    const suyas = (await pa.context().cookies()).filter((c) => c.name !== 'tl_lang'), deMara = (await pm.context().cookies()).filter((c) => c.name !== 'tl_lang');
    await pa.context().clearCookies(); await pa.context().addCookies(deMara);
    await clic(boton(pa, 'Cambiar banco')); await pa.getByText('Solo el dueño puede conectar la cuenta o cambiar el banco.', { exact: true }).first().waitFor({ timeout: 15000 });
    ok((await codigos(telM)) === 0 && (await codigos(A.tel)) === 1 && (await abiertos()) === 1, 'el servidor le dice que no: ni código ni Stripe');
    await pa.context().clearCookies(); await pa.context().addCookies(suyas);

    console.log('3 · Una cuenta a medias');
    const pone = async (set) => { await crudo((k) => k.query(`update stripe_accounts set ${set} where business_id = $1`, [id])); await pa.goto(`${B}/panel/${id}/cobros`); };
    const foto0 = await q1(`select charges_enabled as c, payouts_enabled as p, bank_last4 as b, status as s, requirements::text as r from stripe_accounts where business_id = $1`, [id]);
    await pone(`charges_enabled = false, payouts_enabled = false, bank_last4 = null, status = 'restricted', requirements = '["individual.id_number"]'`);
    await clic(pa.getByText('Completar en Stripe', { exact: true })); await pa.waitForURL((u) => !/\/cobros$/.test(u.href), { timeout: 15000 });
    ok((await codigos(A.tel)) === 1, 'si Stripe le pide un dato y todavía no hay banco, se termina sin código');
    await pone(`charges_enabled = false, payouts_enabled = false, bank_last4 = '6789', status = 'pending', requirements = '[]'`);
    await clic(boton(pa, 'Seguir en Stripe')); await pa.getByText(/Sandbox: el código es \d{6}/).first().waitFor({ timeout: 15000 }); await foto(pa, 'banco-3-en-revision');
    ok((await codigos(A.tel)) === 2, 'con el banco ya puesto y Stripe revisando, el dueño sigue con su código');
    await crudo((k) => k.query(`update stripe_accounts set charges_enabled = $2, payouts_enabled = $3, bank_last4 = $4, status = $5, requirements = $6::jsonb where business_id = $1`, [id, foto0.c, foto0.p, foto0.b, foto0.s, foto0.r]));

    console.log('4 · Las acciones, sin pantalla');
    process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
    const P = require('../lib/panel-acciones.cjs').panelAcciones(), K = P.accion('app/panel/acciones-cobros');
    await P.sesion(uM); const m1 = await K.cobrosBancoCodigo(id), m2 = await K.cobrosStripe(id, cod), m3 = await K.cobrosConectar(id);
    ok(!m1.ok && !m2.ok && /Solo el dueño/.test(m1.mensaje.es + m2.mensaje.es), 'quien maneja Cobros no pide el código ni abre Stripe');
    ok(!m3.ok && /Solo el dueño/.test(m3.mensaje.es), 'ni la conecta'); // JT: la cuenta la conecta solo el dueño
    await P.sesion(uA); const m6 = await K.cobrosConectar(id); ok(!m6.ok && /Cambiar banco/.test(m6.mensaje.es), '«Conectar» no abre una cuenta que ya recibe');
    const m4 = await K.cobrosStripe(id, ''), m5 = await K.cobrosStripe(id, cod);
    ok(!m4.ok && !m5.ok && (await abiertos()) === 1, 'ni el dueño entra sin código, o con uno ya usado');
    await P.cerrarSesiones(); await P.db.end().catch(() => undefined);
    ok(errores.length === 0, 'sin errores en las pantallas' + errores.join(' · '));
    console.log(`\n${n} comprobaciones en verde`);
  } finally { await br.close(); await db.end().catch(() => undefined); }
})().then(() => process.exit(0)).catch((e) => { console.error('✗ ' + (e.stack || e.message).slice(0, 900)); process.exit(1); });
