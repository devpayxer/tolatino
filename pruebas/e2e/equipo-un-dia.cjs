// Equipo E-5 (docs/diseno/plan/carril-equipo.md) · Un día de cada empleado, en teléfono y en computadora, con su sesión real y lo que de verdad se sirve:
//   entra a lo suyo, en su barra sale lo suyo y nada que no pueda abrir, ningún camino que se le enseña termina en «Sin acceso», «Ver Pro» solo a quien lleva Cobros y plan,
//   en computadora también se llega a «Lo que te avisamos» y «Salir de este equipo», «Sin acceso» siempre deja una salida, y se dice quién cerró por hoy.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/equipo-un-dia.cjs
const { hidratado } = require('../lib/hidratado.cjs'); // un clic antes de que React conecte la página se pierde
const ENT = require('../lib/entorno.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { chromium } = require('playwright');
const P = panelAcciones(), { q1 } = P, B = ENT.B;
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x).slice(0, 600))); };
const BOT = 'button, a, [role="button"], [role="link"]';
const TODO = ['Hoy', 'Clientes', 'Mensajes', 'Lo que vendes', 'Entrega', 'Cobros', 'Eventos', 'Tu página'];
(async () => {
  const negs = []; let br;
  try {
    const dueno = await P.persona('dueno');
    const salon = (await P.negocio('NEG-BELL', dueno, 'Salón Un Día')).id, fonda = (await P.negocio('NEG-FOOD', dueno, 'Fonda Un Día')).id; negs.push(salon, fonda);
    await q1(`update businesses set modules_on = '{servicios,citas}' where id = $1 returning id`, [salon]); await q1(`update businesses set modules_on = '{menu,pedidos,eventos}' where id = $1 returning id`, [fonda]);
    // [puesto, negocio, partes, a dónde entra, lo que sale en la barra del teléfono]
    const DIA = [
      ['Recepción', salon, ['ord', 'msg'], '/hoy', ['Hoy', 'Clientes', 'Mensajes', 'Más']],
      ['Profesional', salon, ['ord'], '/hoy', ['Hoy', 'Clientes', 'Más']],
      ['Encargado', salon, ['ord', 'msg', 'cat', 'page', 'evt'], '', ['Tu página', 'Hoy', 'Clientes', 'Mensajes', 'Más']],
      ['Cajero', fonda, ['ord', 'dlv'], '/hoy', ['Hoy', 'Clientes', 'Más']],
      ['Portero', fonda, ['evt'], '/eventos', ['Eventos', 'Más']],
      ['Solo entrega', fonda, ['dlv'], '/entrega', ['Entrega', 'Más']],
      ['Solo lo que vendes', fonda, ['cat'], '/vendes', ['Lo que vendes', 'Más']],
      ['Solo cobros', salon, ['pay'], '/cobros', ['Cobros', 'Más']],
      ['Sin panel', salon, [], '/mas', ['Más']],
    ];
    br = await chromium.launch();
    const gente = {};
    for (const [puesto, neg, partes, entra, barra] of DIA) {
      const uid = await P.persona(puesto.replace(/\W/g, '').toLowerCase()); gente[puesto] = uid; await P.equipoCon(neg, uid, partes, puesto);
      const token = await P.sesion(uid);
      for (const [ap, vp] of [['teléfono', { width: 390, height: 844 }], ['computadora', { width: 1280, height: 900 }]]) {
        const tel = ap === 'teléfono', cx = await br.newContext({ viewport: vp, isMobile: tel, hasTouch: tel }); await cx.addCookies([{ name: 'tl_s', value: token, url: B }]);
        const p = await cx.newPage(), errores = []; p.on('pageerror', (e) => errores.push(e.message));
        const abre = async (r) => { await p.goto(`${B}/panel/${neg}${r}`, { waitUntil: 'load' }); await p.getByText('Más', { exact: true }).or(p.getByText('Tus avisos y más', { exact: true })).or(p.getByText('Sin acceso a esta área')).first().waitFor({ timeout: 30000 }); };
        const texto = () => p.evaluate(() => document.body.innerText), ruta = () => new URL(p.url()).pathname.replace(`/panel/${neg}`, '');
        await abre(''); const t0 = await texto(); let r = ruta();
        ok(r === entra && !/Sin acceso/.test(t0), `${puesto} · ${ap}: entra a lo suyo (${entra || '/'})`, r);
        const vistas = await p.evaluate(({ L, S }) => [...document.querySelectorAll(S)].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.innerText.trim().split(' · ')[0]).filter((x) => L.includes(x)), { L: [...TODO, 'Más'], S: BOT });
        if (tel) ok([...new Set(vistas)].join() === barra.join(), `${puesto} · ${ap}: su barra`, vistas);
        // Todo lo que se le enseña se abre: cada pestaña o renglón, sin «Sin acceso»
        const caminos = [...new Set(vistas)].filter((x) => x !== 'Más'); let malos = [];
        for (const l of caminos) { await abre(''); await p.locator(BOT).filter({ hasText: new RegExp(`^\\s*${l}( · \\d+)?\\s*$`) }).first().click(); await p.waitForTimeout(700); if (/Sin acceso/.test(await texto())) malos.push(l); if (!partes.includes('pay') && await p.getByText('Ver Pro', { exact: true }).count()) malos.push(`${l}: Ver Pro`); }
        ok(!malos.length, `${puesto} · ${ap}: nada de lo que ve lo deja en «Sin acceso» ni le ofrece un Pro que no puede abrir (${caminos.length} caminos)`, malos);
        // A los avisos y a salir se llega sin escribir la dirección, también en computadora
        await abre(''); await (await hidratado(p.locator(BOT).filter({ hasText: tel ? /^\s*Más\s*$/ : /^\s*Tus avisos y más\s*$/ }).first())).click(); await p.getByText('Salir de este equipo', { exact: true }).waitFor({ timeout: 15000 }).catch(() => undefined);
        // Y los renglones de «Más» que llevan a otra parte del panel
        const enMas = async () => { await abre('/mas'); await p.getByText('Salir de este equipo', { exact: true }).waitFor({ timeout: 15000 }); };
        const dentro = await p.evaluate((L) => { const y = document.querySelector('h1'), T = [...document.querySelectorAll('span, div')].filter((e) => !e.children.length && e.getBoundingClientRect().width > 0 && y && e.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_PRECEDING && !e.closest('[role="link"]')).map((e) => e.innerText.trim()); return L.filter((x) => T.includes(x)); }, ['Lo que vendes', 'Entrega', 'Envíos', 'Cobros y plan', 'Equipo']); const malos2 = [];
        const m = await texto(); for (const l of dentro) { await enMas(); await p.getByText(l, { exact: true }).last().click(); await p.waitForTimeout(700); if (/Sin acceso/.test(await texto())) malos2.push(l); }
        ok(!malos2.length, `${puesto} · ${ap}: los renglones de «Más» también se abren (${dentro.join(', ') || 'ninguno'})`, malos2);
        ok(/Salir de este equipo/.test(m) && (partes.some((x) => ['ord', 'msg', 'evt', 'cat', 'page'].includes(x)) ? /LO QUE TE AVISAMOS/i.test(m) : true), `${puesto} · ${ap}: llega a sus avisos y a «Salir de este equipo»`);
        ok(!errores.length && (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, `${puesto} · ${ap}: sin errores y sin salirse de la pantalla`, errores);
        await cx.close();
      }
    }
    // «Sin acceso» deja una salida
    const mira = async (uid, r) => { const t = await P.sesion(uid), cx = await br.newContext({ viewport: { width: 390, height: 844 } }); await cx.addCookies([{ name: 'tl_s', value: t, url: B }]); const p = await cx.newPage(); await p.goto(`${B}/panel/${r}`, { waitUntil: 'load' }); return { p, cx }; };
    let z = await mira(gente.Profesional, `${salon}/cobros`); await z.p.getByText('Sin acceso a esta área').waitFor();
    ok(/Sigues en el equipo/.test(await z.p.evaluate(() => document.body.innerText)), 'sin una parte, le dice que sigue en el equipo'); await z.p.getByText('Ir a lo que puedes hacer').click(); await z.p.waitForURL(/\/hoy$/); ok(true, 'y lo lleva a lo suyo'); await z.cx.close();
    z = await mira(await P.persona('vecina'), `${salon}/hoy`); const tv = await z.p.evaluate(() => document.body.innerText);
    ok(/solo para su equipo/.test(tv) && !/Un Día/.test(tv) && !/Ir a lo que puedes hacer/.test(tv), 'a quien no es del equipo no se le dice ni el nombre del negocio', tv); await z.p.getByText('Mi cuenta', { exact: true }).click(); await z.p.waitForURL(/\/cuenta/); ok(true, 'y sale a su cuenta'); await z.cx.close();
    // Quién cerró por hoy
    await P.sesion(gente['Recepción']); let r = await P.acciones.cerrarPorHoy(salon, true); ok(r.ok, 'Recepción cierra por hoy', r);
    const nombre = (await q1(`select first_name as n from users where id = $1`, [gente['Recepción']])).n;
    z = await mira(gente.Profesional, `${salon}/hoy`); ok((await z.p.evaluate(() => document.body.innerText)).includes(`${nombre} cerró por hoy`), 'a los demás se les dice quién cerró'); await z.cx.close();
    z = await mira(gente['Recepción'], `${salon}/hoy`); ok(/Cerraste por hoy/.test(await z.p.evaluate(() => document.body.innerText)), 'y a quien cerró, «Cerraste»'); await z.cx.close();
    await P.sesion(dueno); await P.acciones.cerrarPorHoy(salon, false);
    // Una invitación vencida se ve vencida
    await q1(`insert into business_members (business_id, kind, display_name, phone, status, invite_code, invited_at, invite_expires_at) values ($1, 'staff', 'Nadia Tarde', '+15705550188', 'invited', $2, now() - interval '9 days', now() - interval '2 days') returning id`, [salon, 'v' + Date.now().toString(36)]);
    z = await mira(dueno, `${salon}/pagina/equipo`); ok(/VENCIDA/.test(await z.p.evaluate(() => document.body.innerText)), 'la invitación vencida lo dice'); await z.cx.close();
  } finally {
    for (const n of negs) await q1(`update businesses set status = 'closed' where id = $1 returning id`, [n]).catch(() => undefined);
    await br?.close().catch(() => undefined); await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ equipo-un-dia: ${malas} fallo(s)` : 'OK equipo-un-dia');
  process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
