// 25 dic · Un servicio que solo hacía quien salió del equipo deja de ofrecerse: el panel lo dice en Hoy, en Servicios y en Citas, y su enlace abre ese servicio para marcar a otra persona. Por la
// pantalla, en teléfono y computadora, ES y EN: 1. Belleza, donde solo queda la dueña. 2. con otra persona en el equipo. 3. a quién se le dice. 4. Profesionales. Vale dos veces seguidas.
// Uso: node pruebas/e2e/equipo-servicio-sin-quien.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, B } = X;
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  try {
    const Dora = await X.persona(br, 'Dora'), Leo = await X.persona(br, 'Leo'), Paz = await X.persona(br, 'Paz'), p = Dora.p;
    for (const u of [Dora, Leo, Paz]) u.p.on('pageerror', (e) => errores.push(e.message));
    const texto = async (q) => (await q.innerText('body')).replace(/\s+/g, ' ');
    const abre = async (q, n, r) => { await q.goto(`${B}/panel/${n}/${r}`); await q.waitForLoadState('networkidle').catch(() => undefined); return texto(q); };
    const foto = async (q, k) => { if (FOTOS) { await q.waitForTimeout(400); await q.screenshot({ path: `${FOTOS}/${k}.png` }); } };
    const marcar = (q) => q.getByRole('button', { name: 'Marcar', exact: true }).filter({ visible: true }).first();
    const hasta = async (f) => { for (let i = 0; i < 40; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 500)); } return false; };
    const nombre = (id, es, en) => sql(`update items set name = '{"es":"${es}","en":"${en}"}' where id = ${id}`), marcas = (id) => sql(`select string_agg(m.display_name, ',' order by m.display_name) from staff_services s join business_members m on m.id = s.member_id where s.item_id = ${id}`).trim();
    const sale = async (u, n) => X.accion(u.p, X.idDe('equipoSalir', 'acciones-equipo'), [n]);
    const AVISO = /Nadie que reciba citas hace «Trenzas»: no sale en tu página\. Marca a otra persona\./;

    console.log('1 · Belleza: Leo, quien hacía las trenzas, sale y solo queda la dueña');
    const N = X.negocio('NEG-BELL', 'sinquien', Dora), sec = X.primero(sql(`insert into item_sections (business_id, module, name, sort) values ('${N.id}', 'svc', '{"es":"Cabello","en":"Hair"}', 0) returning id`));
    sql(`insert into business_stats_cache (business_id) values ('${N.id}') on conflict do nothing`); const trenzas = X.servicio(N.id, null, 6000), corte = X.servicio(N.id, null, 3000); nombre(trenzas, 'Trenzas', 'Braids'); nombre(corte, 'Corte', 'Haircut'); sql(`update items set section_id = ${sec} where id in (${trenzas}, ${corte})`);
    const leo = X.miembro(N.id, 'Leo Cruz', { uid: Leo.id, acc: 'ord' }); X.hace(trenzas, leo);
    const ficha = async () => { await p.goto(`${B}/n/${N.id}?tab=svc`); await p.getByText('Corte', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error('la ficha no lista «Corte»: ' + (await texto(p)).slice(0, 600)); }); return texto(p); };
    ok(/Trenzas/.test(await ficha()), 'antes, la página ofrece las trenzas'); ok(!/Nadie que reciba citas/.test(await abre(p, N.id, 'hoy')), 'y el panel no avisa de nada');
    await Leo.p.goto(`${B}/panel/${N.id}/hoy`); let r = await sale(Leo, N.id); ok(r?.ok === true && sql(`select status from business_members where id = '${leo}'`).trim() === 'removed', 'Leo salió', r);
    ok(!/Trenzas/.test(await ficha()), 'la página ya no las ofrece');
    for (const s of ['hoy', 'vendes/servicios', 'vendes/citas']) { const t = await abre(p, N.id, s); ok(AVISO.test(t) && !/Corte»/.test(t), `${s}: lo dice, y solo de ese`, t.slice(0, 500)); await foto(p, 'tel-' + s.replace('/', '-')); }
    const pc = await p.context().newPage(); await pc.setViewportSize({ width: 1360, height: 900 }); ok(AVISO.test(await abre(pc, N.id, 'hoy')), 'también en computadora'); await foto(pc, 'pc-hoy');
    await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); ok(/No one who takes bookings does «Braids»: it does not show on your page\. Pick someone else\./.test(await abre(pc, N.id, 'hoy')), 'y en inglés'); await p.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]); await pc.close();
    await abre(p, N.id, 'hoy'); await marcar(p).click(); await p.waitForURL(new RegExp(`svc(:|%3A)${trenzas}`), { timeout: 20000 }); await p.getByText('QUIÉN LO HACE').filter({ visible: true }).first().waitFor({ timeout: 20000 });
    ok(true, 'el enlace abre ese servicio, con «Quién lo hace» aunque solo quede ella'); const yo = p.getByRole('button', { name: /Dora · tú/ }).filter({ visible: true }).first(); await yo.scrollIntoViewIfNeeded(); await foto(p, 'tel-quien-lo-hace');
    await yo.click(); await p.getByRole('button', { name: 'Guardar', exact: true }).filter({ visible: true }).last().click();
    ok(await hasta(() => marcas(trenzas) === 'Dora Peña'), 'se marca, guarda y queda ella', marcas(trenzas));
    ok(/Trenzas/.test(await ficha()), 'la página las vuelve a ofrecer'); ok(!/Nadie que reciba citas/.test(await abre(p, N.id, 'hoy')), 'y el aviso se va');

    console.log('2 · Con más gente: la lista cuenta solo a quien sigue');
    const eva = X.miembro(N.id, 'Eva Sola'); sql(`delete from staff_services where item_id = ${trenzas}`); X.hace(trenzas, leo);
    let t = await abre(p, N.id, 'vendes/servicios'); ok(AVISO.test(t) && /LO HACEN 0 DE 2/.test(t), 'lo hacen 0 de 2, y lo dice', t.slice(0, 700));
    X.hace(trenzas, eva); t = await abre(p, N.id, 'vendes/servicios'); ok(!AVISO.test(t) && /LO HACEN 1 DE 2/.test(t), 'con Eva marcada, 1 de 2 y sin aviso', t.slice(0, 700));
    sql(`update business_members set takes_bookings = false where id = '${eva}'`); ok(AVISO.test(await abre(p, N.id, 'hoy')), 'si Eva deja de recibir citas, vuelve a avisar');
    sql(`update business_members set takes_bookings = false where id = '${N.dueno}'`); t = await abre(p, N.id, 'hoy'); ok(!AVISO.test(t) && /Nadie de tu equipo recibe citas/.test(t), 'sin nadie que reciba, un solo aviso: el del equipo', t.slice(0, 500)); sql(`update business_members set takes_bookings = true where id = '${N.dueno}'`);

    console.log('3 · A quién se le dice');
    X.miembro(N.id, 'Paz Ruiz', { uid: Paz.id, acc: 'ord', recibe: false }); t = await abre(Paz.p, N.id, 'hoy'); ok(/HOY/.test(t) && !/Nadie que reciba citas/.test(t), 'a quien no puede cambiar los servicios, no', t.slice(0, 400));

    console.log('4 · Profesionales: también en Hoy, y en Citas una sola vez');
    const Q = X.negocio('NEG-PRO', 'sinquienp', Dora), s = X.servicio(Q.id, 'fijo', 5000), l2 = X.miembro(Q.id, 'Leo Cruz', { uid: Leo.id, acc: 'ord' }); X.hace(s, l2); nombre(s, 'Traducción', 'Translation');
    ok(!/Nadie que reciba citas/.test(await abre(p, Q.id, 'hoy')), 'con Leo no avisa'); await Leo.p.goto(`${B}/panel/${Q.id}/hoy`); r = await sale(Leo, Q.id); ok(r?.ok === true, 'Leo salió', r);
    t = await abre(p, Q.id, 'hoy'); ok(/Nadie que reciba citas hace «Traducción»: tu página dice «Llama»/.test(t), 'Hoy lo dice', t.slice(0, 500));
    t = await abre(p, Q.id, 'vendes/citas'); ok(/Nadie puede tomar: Traducción/.test(t) && !/Nadie que reciba citas/.test(t), 'Citas, una sola vez', t.slice(0, 500)); await marcar(p).click(); await p.waitForURL(new RegExp(`svc(:|%3A)${s}`), { timeout: 20000 }); ok(true, 'y su enlace abre ese servicio');
    ok(!errores.length, 'sin errores en la pantalla', errores.slice(0, 3));
  } catch (e) { malas++; console.log('  ✗', String(e?.stack ?? e).slice(0, 900)); }
  finally { X.limpiar(); await br.close(); }
  console.log(malas ? `${malas} en rojo` : 'equipo-servicio-sin-quien: todo en verde'); process.exit(malas ? 1 : 0);
})();
