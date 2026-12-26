// 24 dic (alta, IX) · Un borrador de antes, con respuestas que faltan o que la pregunta ya no ofrece, no se queda atascado al tocar «Publicar».
//   1 · Hogar con una zona que ya no existe, sin garantía y sin punto base: el aviso dice qué falta, lleva a ese paso, ahí «Seguir» está apagado hasta contestar,
//       y al contestar se llega otra vez a la foto; el paso siguiente que falta también se nombra.
//   2 · Comida sin nada contestado: publica después de contestar.
//   3 · Los nombres de lo que falta, por paso, en los dos idiomas.
// Uso: node pruebas/e2e/alta-falta.cjs
const ENT = require('../lib/entorno.cjs'), { chromium } = require('playwright'), N = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const B = ENT.B, sql = N.sql; let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const paso = (p, s) => p.locator(`[data-screen-label^="ONB-NEG-${s}"]`).first().waitFor({ timeout: 20000 });
const boton = (p, t) => p.locator('button, [role=button]').filter({ hasText: t }).filter({ visible: true }).last();
async function conBorrador(br, extra) {
  const ctx = await br.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }); await N.medios(ctx); const p = await ctx.newPage(), tel = N.telLibre();
  await N.entrarComo(p, tel, { nombre: 'Lucía', apellido: 'Prueba' }); const uid = sql(`select id from users where phone = '+1${tel}'`);
  const foto = sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', '${uid}', '/alta-falta-' || gen_random_uuid() || '.jpg', '${uid}', 'visible') returning id`).split('\n')[0];
  const d = { v: 2, last: 'H1', reach: 6, started: true, t0: Date.now(), sel: {}, cust: [{ n: 'Lo mío', p: 20, u: 'fijo', dur: 0 }], via: 'list', op: null, addr: '', ref: '', zone: 10, join: null, joinName: '', days: null, tpl: null, cita: false,
    cover: foto, gallery: [], promo: '', promoOk: false, own: {}, ...extra, name: `${extra.name} ${tel.slice(-4)}` };
  sql(`insert into onboarding_drafts (user_id, step, answers) values ('${uid}', 'F1', '${JSON.stringify(d).replace(/'/g, "''")}'::jsonb)`);
  await p.goto(B + '/publica?paso=F1'); await paso(p, 'F1'); await p.waitForTimeout(800); return { ctx, p, uid };
}
(async () => {
  const br = await chromium.launch();
  try {
    console.log('1 · Hogar, con una zona que ya no se ofrece');
    const h = await conBorrador(br, { cat: 'NEG-HOGAR', subs: ['Plomería'], name: 'Falta Hogar', op: 'casa', own: { zone: 17, h24: false, has: [], gar: null } });
    await boton(h.p, /^Publicar/).click(); await paso(h.p, 'C1');
    const t = await h.p.getByText(/^Falta contestar:/).first().innerText(); ok(/MILLAS DESDE/.test(t) && /GARANTÍA DE TU MANO DE OBRA/.test(t), `dice las dos preguntas (${t})`);
    ok(await h.p.locator('[data-falta]').count() === 2 && await boton(h.p, /^Seguir$/).evaluate((x) => x.closest('[aria-disabled=true], [disabled]') !== null || getComputedStyle(x).pointerEvents === 'none'), 'las marca en el paso, y «Seguir» espera');
    await h.p.locator('[data-q="zone"]').getByText('20 mi', { exact: true }).click(); await h.p.locator('[data-q="gar"]').getByText('3 meses', { exact: true }).click();
    await boton(h.p, /^Seguir$/).click(); await paso(h.p, 'D1'); await h.p.waitForTimeout(1500); /* el borrador se guarda solo, con pausa */ await h.p.goto(B + '/publica?paso=F1'); await paso(h.p, 'F1'); await h.p.waitForTimeout(900);
    await boton(h.p, /^Publicar/).click(); await paso(h.p, 'E1'); ok(await h.p.getByText(/^Falta tu punto base/).first().waitFor().then(() => true), 'contestadas, lo siguiente que falta es su punto base, y lo dice');
    // HGR-53 · Con una dirección que no se encuentra no se promete publicar: se dice que hace falta y «Seguir» espera.
    await h.p.getByPlaceholder('312 N Wyoming St').fill('9999 Calle Que No Existe'); const np = h.p.locator('[data-nota=sin-punto]'); await np.waitFor({ timeout: 8000 });
    const nt = await np.innerText(); ok(/no puedes publicar/.test(nt) && !/publicas igual/.test(nt), `dice la verdad (${nt})`);
    await h.p.getByText('FALTA UNA DIRECCIÓN QUE SE ENCUENTRE').first().waitFor();
    ok(await boton(h.p, /^Seguir$/).evaluate((x) => x.closest('[aria-disabled=true], [disabled]') !== null || getComputedStyle(x).pointerEvents === 'none'), 'y «Seguir» espera');
    ok(!sql(`select id from businesses where owner_user_id = '${h.uid}'`), 'mientras tanto no se publicó nada');
    console.log('2 · Comida, sin nada contestado');
    const c = await conBorrador(br, { cat: 'NEG-FOOD', subs: ['Comida casera'], name: 'Falta Comida', op: 'local', addr: '412 N Wyoming St' });
    await boton(c.p, /^Publicar/).click(); await paso(c.p, 'C1'); ok(await c.p.getByText('Falta contestar: «¿Cómo te compran?».', { exact: true }).first().waitFor().then(() => true), 'nombra la pregunta del paso, no «elige una o varias»');
    await c.p.locator('[data-q="how"] >> text="Comer aquí"').click(); for (const s of ['D1', 'E1', 'F1']) { await boton(c.p, /^Seguir/).click(); await paso(c.p, s); await c.p.waitForTimeout(300); }
    await boton(c.p, /^Publicar/).click(); await c.p.getByText('PUBLICADA', { exact: true }).first().waitFor({ timeout: 20000 }); ok(!!sql(`select id from businesses where owner_user_id = '${c.uid}'`), 'contestada, publica');
    console.log('3 · Por paso, en los dos idiomas');
    const L = cargarApp('apps/web/app/(app)/publica/logica.ts', {}), base = { cat: 'NEG-FOOD', subs: ['Comida casera'], name: 'X y Z', own: { how: ['aqui'] }, cust: [], sel: {}, addr: '', op: 'local', days: null, cover: null };
    for (const [s, d, es, en] of [['B1', { cat: null }, 'Elige tu categoría.', 'Pick your category.'], ['B1', { subs: [] }, 'Elige qué haces.', 'Pick what you do.'], ['B1', { name: '' }, 'Falta el nombre de tu negocio.', 'Your business name is missing.'],
      ['C1', { own: {} }, 'Falta contestar: «¿Cómo te compran?».', 'Still to answer: “How do people buy from you?”.'], ['E1', {}, 'Falta tu dirección.', 'Your address is missing.'],
      ['E1', { op: 'home', addr: '412 N Wyoming St' }, 'Falta aceptar «Cumplo las leyes de comida de mi estado».', 'You still need to accept “I comply with my state’s food laws”.'],
      ['E1', { addr: '412 N Wyoming St', days: Array(7).fill({ on: false, a: 9, b: 18 }) }, 'Marca al menos un día en tu horario.', 'Turn on at least one day in your hours.'], ['F1', {}, 'Falta tu foto.', 'Your photo is missing.']]) {
      const r = L.falta(s, { ...base, ...d }); ok(r?.es === es && r?.en === en, `${s}: ${es}`); }
    ok(L.falta('B1', base) === null, 'y nada cuando no falta nada');
    console.log(`\n${n} comprobaciones en verde`);
  } finally { await br.close(); }
})().then(() => process.exit(0)).catch((e) => { console.error('✗ ' + (e.stack || e.message).slice(0, 700)); process.exit(1); });
