// 24 dic · Equipo (14 y 17): /panel abre el último negocio que la persona usó (y nunca uno que ya no abre), y el Super Admin › Negocio › Equipo dice quién entra al panel.
//   Datos propios (vale dos veces seguidas). Uso: PRUEBAS_CAPTURAS=dir node pruebas/e2e/ultimo-negocio.cjs
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const N = require('../lib/negocio-nuevo.cjs');
const P = panelAcciones(), { q1 } = P, B = ENT.B, CAP = process.env.PRUEBAS_CAPTURAS || '';
if (CAP) fs.mkdirSync(CAP, { recursive: true });
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
(async () => {
  const ids = []; let br;
  try {
    const u = {}; for (const k of ['ana', 'beto', 'caro']) u[k] = await P.persona(k);
    const neg = async (de, n) => { const id = (await P.negocio('NEG-BELL', u[de], n)).id; await q1(`update businesses set owner_user_id = $2 where id = $1 returning id`, [id, u[de]]); ids.push(id); return id; };
    const uno = await neg('ana', 'Salón Uno Ana'), dos = await neg('ana', 'Salón Dos Ana'), de = await neg('beto', 'Salón de Beto');
    const m = await P.equipoCon(de, u.ana, ['msg'], 'Ana Ruiz'); await P.equipoCon(de, u.caro, [], 'Caro Sin Panel');
    const tk = {}; for (const k of ['ana', 'caro']) tk[k] = await P.sesion(u[k]);
    const ir = async (k, r) => { const x = await fetch(B + r, { headers: { cookie: `tl_s=${tk[k]}` }, redirect: 'manual' }); const t = await x.text(); return x.headers.get('location') ?? (/NEXT_REDIRECT;\w+;([^;]+);/.exec(t) ?? [])[1] ?? x.status; };
    const visto = async (n) => (await q1(`select panel_visto_at::text as v from business_members where business_id = $1 and user_id = $2`, [n, u.ana])).v;
    const abierto = (k, n, h = {}) => fetch(`${B}/api/panel/abierto`, { method: 'POST', headers: { cookie: `tl_s=${tk[k]}`, 'content-type': 'application/json', origin: B, ...h }, body: JSON.stringify({ negocio: n }) }).then((x) => x.status);
    const abre = async (n) => { const a = await visto(n); await abierto('ana', n); for (let i = 0; i < 40; i++) { if ((await visto(n)) !== a) return true; await new Promise((z) => setTimeout(z, 100)); } return false; };
    const entra = async () => String(await ir('ana', '/panel')).replace(/^https?:\/\/[^/]+/, '');

    ok((await entra()) === `/panel/${uno}`, 'la primera vez abre el suyo, no donde es del equipo', await entra());
    ok((await abre(dos)) && (await entra()) === `/panel/${dos}`, 'abre el segundo: la próxima vez vuelve ahí', await entra());
    ok((await abre(de)) && (await entra()) === `/panel/${de}`, 'usa el de Beto, donde es del equipo: vuelve ahí', await entra());
    ok((await abre(uno)) && (await entra()) === `/panel/${uno}`, 'vuelve al primero en menos de un minuto: también cuenta', await entra());
    ok(!(await abre(uno)), 'seguir en el mismo no escribe en cada pantalla');
    await abre(de); await q1(`update business_members set panel_off_at = now(), panel_off_by = $2::uuid, panel_off_reason = 'Prueba' where id = $1::uuid returning id`, [m, u.beto]);
    ok((await entra()) === `/panel/${uno}`, 'le quitan el acceso a ese: abre el anterior', await entra()); const antes = await visto(de); ok((await abierto('ana', de)) === 204 && (await visto(de)) === antes, 'y sin acceso no apunta nada'); ok((await abierto('caro', uno)) === 204 && (await abierto('ana', dos, { origin: 'https://otro.example' })) === 204 && (await entra()) === `/panel/${uno}`, 'ni quien no es de ese negocio, ni desde otra página');
    await q1(`update business_members set panel_off_at = null, panel_off_by = null, panel_off_reason = null, panel_access = '{}' where id = $1::uuid returning id`, [m]); await abre(de); ok((await entra()) === `/panel/${uno}`, 'si ya no abre nada en el último, va a uno donde sí', await entra());
    await q1(`update business_members set panel_access = '{msg}', panel_off_at = now(), panel_off_by = $2::uuid, panel_off_reason = 'Prueba' where id = $1::uuid returning id`, [m, u.beto]);
    ok(String(await ir('caro', '/panel')).endsWith(`/panel/${de}`), 'quien está en un solo equipo entra a ese');
    // el Super Admin
    br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }), ad = await ctx.newPage(); await N.entrarComo(ad, '5705550199');
    await ad.goto(`${B}/admin/negocios/${de}?tab=equipo`); await ad.getByText('CUENTAS CON ACCESO AL PANEL').first().waitFor({ timeout: 20000 });
    const lista = async () => (await ad.innerText('body')).replace(/\s+/g, ' ').split('CUENTAS CON ACCESO AL PANEL')[1].split('MÓDULO')[0]; let t = await lista();
    ok(/Ana Ruiz/.test(t) && /Mensajes · entró por última vez el/.test(t) && /SIN ACCESO/.test(t), 'el 360° dice quién entra, con qué partes y cuándo entró; con el acceso quitado, también lo dice', t); ok(!/Caro/.test(t), 'quien no abre el panel no sale ahí');
    await q1(`update business_members set panel_off_at = null, panel_off_by = null, panel_off_reason = null where id = $1::uuid returning id`, [m]); await ad.reload(); await ad.getByText('CUENTAS CON ACCESO AL PANEL').first().waitFor({ timeout: 20000 }); t = await lista(); ok(!/SIN ACCESO/.test(t) && /EQUIPO/.test(t), 'devuelto el acceso, sale como equipo', t);
    if (CAP) { await ad.screenshot({ path: path.join(CAP, 'ultimo-admin-escritorio.png') }); await ad.setViewportSize({ width: 393, height: 852 }); await ad.waitForTimeout(500); await ad.screenshot({ path: path.join(CAP, 'ultimo-admin-telefono.png'), fullPage: true }); }
    // en el navegador: abrir el panel lo apunta solo, y la vista de solo lectura del equipo no apunta a nadie
    const an = await (await br.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 })).newPage(); await an.context().addCookies([{ name: 'tl_s', value: tk.ana, url: B }]); const llega = async (n) => { for (let i = 0; i < 80; i++) { if ((await entra()) === `/panel/${n}`) return true; await new Promise((z) => setTimeout(z, 100)); } return false; };
    await an.goto(`${B}/panel/${dos}`); ok(await llega(dos), 'abrirlo en el navegador lo apunta solo'); await an.goto(`${B}/panel/${de}/mensajes`); ok(await llega(de), 'y donde es del equipo, también');
    const v0 = (await q1(`select count(*)::int as n from business_members where business_id = $1 and panel_visto_at is not null`, [uno])).n; await ad.goto(`${B}/panel/${dos}?equipo=1`); await ad.waitForTimeout(1500); ok((await entra()) === `/panel/${de}` && (await q1(`select count(*)::int as n from business_members where business_id = $1 and panel_visto_at is not null`, [uno])).n === v0, 'el Super Admin mirando un panel no lo cambia');
    if (CAP) { await an.getByText('Salón de Beto').first().click(); await an.getByText('Tus negocios').first().waitFor(); await an.waitForTimeout(500); await an.screenshot({ path: path.join(CAP, 'ultimo-cambiar-telefono.png') }); }
  } finally {
    await br?.close().catch(() => undefined);
    for (const id of ids) await q1(`update businesses set status = 'closed' where id = $1 returning id`, [id]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ ultimo-negocio: ${malas} fallas` : '✓ ultimo-negocio'); process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
