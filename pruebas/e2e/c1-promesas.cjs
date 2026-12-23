// C-1 · Textos que prometían de más, en el navegador (teléfono 390 y computadora 1360):
// A · quien trabaja desde casa no lee que su calle sale en su página (un local con puerta sigue igual) · con «Más cerca» se dice que los Pro salen primero.
// B · el mapa conserva país y tipo de lugar de Comida, y «volver a la lista» también.
// C · un negocio sin pedidos en la app dice «pide llamando»: sin botón de pedir ni costo de envío.
// D · con una sola foto y una sola reseña, en singular.
// E · Mi cuenta › Pedidos: el rótulo de cómo se paga ocupa dos líneas como mucho y deja sitio a la izquierda.
// F · en español se dice «Recoger», no «Pickup» (el inglés sigue «Pickup»).
// Datos propios (vale dos veces seguidas); al terminar suspende sus negocios. Uso: node pruebas/e2e/c1-promesas.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre, medios, entrarComo } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.OUT, B = ENT.B, RUN = crypto.randomBytes(3).toString('hex');
const DOM = `c1pd-${RUN}`, MEX = `c1pm-${RUN}`, MERC = `c1pk-${RUN}`;
const ok = (c, m, x) => { if (!c) throw new Error('ASSERT ' + m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
/* Una operación ya en su estado, sin los disparadores (la base no deja nacer cancelada o cobrada). */
async function operacion(user, o, k) {
  const c = await db.connect();
  try {
    await c.query('begin'); await c.query(`set local session_replication_role = replica`);
    const total = 1000 + k * 101;
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
        values ($1, $2, 'hzl', $3, $4, $5, $6, 'pickup', now(), '{}'::jsonb, $7, $7, $8, gen_random_uuid(), true) returning id::text`,
      [`${o.kind === 'market_order' ? 'M-' : ''}71${String(Date.now()).slice(-7)}${k}`, o.kind, o.biz, user, o.st, o.stage ?? null, total, o.pm])).rows[0].id;
    if (o.cobro) await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, amount_cents, held_cents, refunded_cents, status, simulated) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $4, 0, $5, true)`, [id, user, o.biz, total, o.cobro]);
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
const foto = async (p, n) => { await dormir(700); await p.screenshot({ path: OUT + `c1-${n}.png`, fullPage: false }); };

/* Publica tu negocio (comida) hasta «dónde y cuándo», y ahí elige «Cocino en mi casa» o «Tengo local». */
async function hastaDonde(p, casa) {
  const tel = telLibre();
  await p.goto(B + '/publica'); await p.getByText('Publica tu negocio en 5 minutos').waitFor();
  await p.getByPlaceholder('(570) 555-0134').fill(tel);
  await p.getByText('Enviarme el código').click();
  const cod = await p.locator('[data-modo-pruebas] b').textContent({ timeout: 10000 });
  await p.getByPlaceholder('······').fill(cod.trim());
  await p.getByText('Verificar').click();
  await p.getByText('¿Cómo te llamas?').waitFor();
  await p.getByPlaceholder('Rafael').fill('Carla'); await p.getByPlaceholder('Núñez').fill('C1p');
  await p.getByText('Seguir', { exact: true }).last().click();
  await p.getByText('¿Qué tipo de negocio tienes?').waitFor();
  await p.getByText('Comida', { exact: true }).first().click(); await p.locator('text=/¿QUÉ HACES/').waitFor();
  await p.getByText('Dominicana', { exact: true }).first().click();
  await p.getByPlaceholder(/^Ej\.:/).first().fill(`Cocina c1 ${RUN}`); await dormir(600);
  await p.getByText('Seguir', { exact: true }).last().click();
  await p.locator('[data-screen-label^="ONB-NEG-C1"]').first().waitFor({ timeout: 20000 }); await dormir(400);
  for (let i = 0; i < 6 && (await p.locator('text=RESPONDE LO QUE FALTA').count()); i++) {
    const grupos = p.locator('[data-screen-label^="ONB-NEG-C1"] > div'); const n = await grupos.count();
    for (let g = 0; g < n; g++) {
      const opc = grupos.nth(g).locator('div[role=button], span[style*="border-radius: 999px"], div[style*="cursor: pointer"]').first(); if (await opc.count()) await opc.click().catch(() => {});
    }
  }
  await p.getByText('Seguir', { exact: true }).last().click();
  await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 });
  await p.locator('button, span, div').filter({ hasText: /^Seguir · / }).last().click();
  await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 }); await dormir(500);
  await p.getByText(casa ? 'Cocino en mi casa' : 'Tengo local', { exact: true }).first().click(); await dormir(400);
}

(async () => {
  let b; const err = [];
  try {
    const tel = `+1${telLibre()}`;
    const cli = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Rosa', 'C1p', 'hzl', 'es', true) returning id::text`, [tel])).id;
    // Dos negocios de comida sin pedidos en la app (no tienen el módulo «pedidos»), con las etiquetas delivery y pickup.
    for (const [id, sub, nombre] of [[DOM, 'NEG-FOOD-10', `Casa Dominicana ${RUN}`], [MEX, 'NEG-FOOD-09', `Casa Mexicana ${RUN}`]]) {
      await db.query(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, modules_on, filter_values, geo, address, phone, category_attrs)
        values ($1, 'hzl', 'NEG-FOOD', $2, $3, 'active', '{menu}', '{delivery,pickup}', st_geogfromtext('POINT(-75.9746 40.9584)'), '10 W Broad St', '+15705550100', $4)`,
        [id, `{${sub}}`, nombre, JSON.stringify({ tarjeta: { fee: { es: 'Delivery $3', en: 'Delivery $3' } } })]);
      for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]') on conflict do nothing`, [id, d]);
    }
    await db.query(`insert into media (owner_kind, owner_id, url) values ('business', $1, '/paginas/food-portada.49e82d6f.webp')`, [DOM]);
    await db.query(`insert into reviews (business_id, city_id, user_id, src, stars, body, lang) values ($1, 'hzl', $2, 'vis', 5, 'Muy buena la comida de la casa.', 'es')`, [DOM, cli]);
    await db.query(`insert into business_stats_cache (business_id, plan, review_count, rating_avg, photo_count) values ($1, 'pro', 1, 5, 1) on conflict (business_id) do update set plan = 'pro', review_count = 1, rating_avg = 5, photo_count = 1`, [DOM]);

    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'free') on conflict (business_id) do update set plan = 'free'`, [MEX]);

    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, filter_values, geo, address, phone) values ($1, 'hzl', 'NEG-MERC', $2, 'active', '{shop}', '{pickup}', st_geogfromtext('POINT(-75.9746 40.9584)'), '12 W Broad St', '+15705550101')`, [MERC, `Mercado c1 ${RUN}`]);
    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'free') on conflict (business_id) do update set plan = 'free'`, [MERC]);
    let k = 0;
    for (const o of [{ kind: 'market_order', biz: MERC, st: 'pending', pm: 'local' }, { kind: 'order', biz: DOM, st: 'cancelled', pm: 'app', cobro: 'held' }, { kind: 'order', biz: DOM, st: 'confirmed', stage: 'accepted', pm: 'app', cobro: 'captured' }]) await operacion(cli, o, ++k);

    console.log('A0 · «Tómale foto a tu menú» ya no existe');
    ok(!['datos.ts', 'cadenas.ts'].some((f) => fs.readFileSync(`${__dirname}/../../apps/web/lib/onb/${f}`, 'utf8').includes('Tómale foto a tu menú')), 'ni en los datos del alta ni en su catálogo de textos');

    b = await chromium.launch();
    const nuevo = async (movil) => {
      const cx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
      await medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', (e) => err.push(e.message)); return p;
    };

    for (const [movil, n] of [[true, '390'], [false, '1360']]) {
      console.log(`A1 · ${n} · la dirección de quien cocina en casa`);
      let p = await nuevo(movil); await hastaDonde(p, true);
      let t = await texto(p);
      ok(t.includes('TU DIRECCIÓN · NO SALE EN TU PÁGINA') && t.includes('En tu página no sale tu calle; en el mapa, una zona aproximada.'), `${n}: dice que su calle no sale`, t.slice(0, 600));
      await p.locator('text=TU DIRECCIÓN · NO SALE EN TU PÁGINA').first().scrollIntoViewIfNeeded(); await foto(p, `a-casa-${n}`);
      await p.context().close();
      p = await nuevo(movil); await hastaDonde(p, false); t = await texto(p);
      ok(t.includes('TU DIRECCIÓN') && !t.includes('NO SALE EN TU PÁGINA') && !t.includes('no sale tu calle'), `${n}: un local con puerta no lee ese aviso`);
      await p.context().close();

      console.log(`A2 · ${n} · «Más cerca»`);
      p = await nuevo(movil);
      await p.goto(B + '/c/comida'); await p.locator('[data-resultados]').first().waitFor();
      ok((await p.locator('[data-pro-primero]').count()) === 0, `${n}: en Relevancia no hay nota`);
      await p.goto(B + '/c/comida?orden=near'); await p.locator('[data-pro-primero]').first().waitFor();
      ok((await p.locator('[data-pro-primero]').first().innerText()).includes('Los Pro salen primero.'), `${n}: con «Más cerca» dice «Los Pro salen primero.»`);
      await foto(p, `a-cerca-${n}`);

      console.log(`B · ${n} · el mapa conserva país y tipo de lugar`);
      await p.goto(B + '/c/comida?pais=Dominicana&f=lugar-restaurante,open'); await p.locator('[data-resultados]').first().waitFor();
      const href = await p.locator('a[href^="/mapa?"]').first().getAttribute('href');
      const u = new URL(href, B);
      ok(u.searchParams.get('pais') === 'Dominicana' && u.searchParams.get('f') === 'lugar-restaurante,open', `${n}: el enlace al mapa lleva lo marcado`, href);
      await p.goto(B + href); await p.getByText(`Casa Dominicana ${RUN}`).first().waitFor();
      ok(!(await texto(p)).includes(`Casa Mexicana ${RUN}`), `${n}: en el mapa no sale el de otro país`);
      await foto(p, `b-mapa-${n}`);
      // Abierto de frente (sin historial), «Volver» arma la dirección de la lista.
      const sola = await p.context().newPage(); await sola.goto(B + href); await sola.getByText(`Casa Dominicana ${RUN}`).first().waitFor(); await dormir(600);
      await sola.evaluate(() => Object.defineProperty(window.history, 'length', { value: 1, configurable: true }));
      await sola.getByRole('button', { name: 'Volver' }).first().click(); await sola.waitForURL(/\/c\/comida\?/);
      const v = new URL(sola.url());
      ok(v.searchParams.get('pais') === 'Dominicana' && v.searchParams.get('f') === 'lugar-restaurante,open', `${n}: volver a la lista lo conserva`, sola.url());
      await sola.close();
      await p.goto(B + '/mapa?cat=comida&ctx=1&pais=' + encodeURIComponent("Dominicana,x' or '1'='1")); await p.getByText(`Casa Dominicana ${RUN}`).first().waitFor();
      ok(!(await texto(p)).includes(`Casa Mexicana ${RUN}`), `${n}: un país que no está en la lista se ignora`);

      console.log(`C y D · ${n} · fichas sin pedidos en la app (Pro con una foto y una reseña, y gratis)`);
      for (const [id, nombre, plan] of [[DOM, `Casa Dominicana ${RUN}`, 'pro'], [MEX, `Casa Mexicana ${RUN}`, 'gratis']]) {
        await p.goto(B + '/n/' + id); await p.locator(`text=${nombre} >> visible=true`).first().waitFor(); await dormir(800);
        t = await texto(p);
        ok(t.includes('Delivery o recoger: pide llamando. Pagas en el local.'), `${n} ${plan}: cómo se pide`, t.slice(0, 900));
        ok((await p.getByRole('button', { name: /^(Pedir|Ordenar)\b/ }).count()) === 0 && !/ENVÍO \$3|Delivery o pickup/i.test(t), `${n} ${plan}: sin botón de pedir ni costo de envío`);
        await foto(p, `c-ficha-${plan}-${n}`);
        if (id !== DOM) continue;
        ok(/(^|[^\d])1 RESEÑA(?!S)/i.test(t) && !/(^|[^\d])1 (RESEÑAS|FOTOS)/i.test(t) && !/Ver las 1\b/.test(t), `${n}: «1 reseña», nunca «1 reseñas» ni «Ver las 1»`, t.match(/.{30}(1 RESEÑA|Ver las 1).{20}/i)?.[0]);
        if (!movil) ok((await p.getByRole('button', { name: 'Ver la foto' }).count()) > 0, `${n}: «Ver la foto»`);
      }
      await p.context().close();
    }
    for (const [movil, n] of [[true, '390'], [false, '1360']]) {
      const p = await nuevo(movil); await entrarComo(p, tel.slice(2));
      for (const [lang, largos, corto] of [['es', ['ESTIMADO · EN EL LOCAL', 'RETENIDO · SIN SOLTAR TODAVÍA'], 'PAGADO'], ['en', ['ESTIMATE · IN STORE', 'HELD · NOT RELEASED YET'], 'PAID']]) {
        console.log(`E · ${n} · ${lang} · el rótulo de cómo se paga`);
        await p.context().addCookies([{ name: 'tl_lang', value: lang, url: B }]);
        await p.goto(B + '/cuenta/pedidos'); await p.locator('[data-como-se-pago]').first().waitFor(); await dormir(500);
        const r = await p.locator('[data-como-se-pago]').evaluateAll((els) => els.map((e) => {
          const col = e.parentElement, fila = col.parentElement;
          return { t: e.textContent, alto: e.getBoundingClientRect().height, ancho: col.getBoundingClientRect().width, fila: fila.getBoundingClientRect().width };
        }));
        ok([...largos, corto].every((t) => r.some((x) => x.t === t)), `${n} ${lang}: salen los largos y el corto`, r.map((x) => x.t));
        ok(r.every((x) => x.alto <= 27 && x.ancho <= 109), `${n} ${lang}: dos líneas como mucho y columna de 108 px`, r);
        await foto(p, `e-pedidos-${lang}-${n}`);
      }
      await p.context().close();

      console.log(`F · ${n} · «Recoger», no «Pickup»`);
      const q = await nuevo(movil);
      for (const [ruta, marca, nombre] of [['/n/' + MERC, `Mercado c1 ${RUN}`, 'mercado'], ['/c/comida', 'Comida y Bebidas', 'categoria']]) {
        await q.goto(B + ruta); await q.locator(`text=${marca} >> visible=true`).first().waitFor(); await dormir(800);
        const t = await texto(q);
        ok(/recoger/i.test(t) && !/pickup/i.test(t), `${n}: ${ruta} dice «Recoger» y no «Pickup»`, t.match(/.{40}pickup.{30}/i)?.[0] ?? t.slice(0, 500));
        await foto(q, `f-${nombre}-${n}`);
      }
      await q.context().close();
    }
    ok(err.length === 0, 'sin errores de la página', err.slice(0, 3));
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    if (b) await b.close();
    try {
      await db.query(`update businesses set status = 'suspended' where id = any($1::text[])`, [[DOM, MEX, MERC]]);
      await db.query(`update users set phone = '+1999' || lpad(floor(random() * 10000000)::int::text, 7, '0') where last_name = 'C1p' and is_test and phone like '+1570555%'`);
    } catch (e) { console.log(e.message); }
    await db.end().catch(() => undefined);
  }
})();
