// 2 ene · «Hidratado» quiere decir que la página entera ya está montada, no que React haya empezado. Se abre el hueco a propósito, sin reloj: se retiene UNA pieza de las que
//   llegan aparte y los botones ya llevan la marca de React con la raíz a medias. Mientras dure, pruebas/lib/hidratado.cjs tiene que decir que no (y a su hora: si la página no monta
//   nunca, falla, no se cuelga); al soltarla, que sí, y navegar en ese momento abre. Con el ayudante de antes (solo la marca) sale roja.
const ENT = require('../lib/entorno.cjs');
const PW = require('playwright'); const { execSync } = require('child_process');
const { hidratado } = require('../lib/hidratado.cjs');
const B = ENT.B, FL = 'cliente.limpio', sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
// Señala el primer botón ya marcado por React y dice si la raíz terminó de montar.
const mira = () => { const b = [...document.querySelectorAll('button')].find((e) => e.offsetParent && Object.keys(e).some((y) => y.startsWith('__reactProps'))); if (b) b.setAttribute('data-marcado', ''); const k = Object.keys(document).find((y) => y.startsWith('__reactContainer')); return { marca: !!b, montada: !!k && document[k].stateNode.current.memoizedState.isDehydrated === false }; };
(async () => {
  const antes = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = '${FL}'`).split('|'), br = await PW[process.env.MOTOR || 'chromium'].launch();
  try {
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = '${FL}'`);
    for (const w of [390, 1440]) {
      const c = await br.newContext({ viewport: { width: w, height: 844 }, locale: 'es-US' });
      // La página con una pieza retenida. No todas abren el hueco (sin las del arranque no hay ni marca): se busca una que sí.
      const con = async (pieza) => {
        const p = await c.newPage(); let suelta; const puerta = new Promise((r) => { suelta = r; });
        await p.route((u) => u.pathname === pieza, async (r) => { await puerta; await r.continue().catch(() => {}); });
        await p.goto(B + '/negocios', { waitUntil: 'commit' });
        let e = { marca: false }; for (const t0 = Date.now(); !e.marca && Date.now() - t0 < 8000;) { await p.waitForTimeout(50); e = await p.evaluate(mira); }
        if (e.marca) { await p.waitForTimeout(500); e = await p.evaluate(mira); }
        return { p, suelta, hueco: e.marca && !e.montada };
      };
      const q = await c.newPage(), html = await (await q.goto(B + '/negocios')).text(); await q.close();
      const piezas = [...new Set([...html.matchAll(/<link[^>]*rel="preload"[^>]*as="script"[^>]*>/g)].map((m) => /href="([^"?]+)/.exec(m[0])?.[1]).filter(Boolean))].reverse();
      let x = null; for (const pz of piezas) { x = await con(pz); if (x.hueco) break; x.suelta(); await x.p.close(); }
      ok(x?.hueco, `${w} · el hueco existe: un botón con la marca de React y la página a medio montar (${piezas.length} piezas aparte)`);
      const b = x.p.locator('[data-marcado]').first(), t0 = Date.now(), corto = await hidratado(b, 1000).then(() => 'dijo que sí', (e) => e.message);
      ok(/sin hidratar en 1000 ms/.test(corto) && Date.now() - t0 < 4000, `${w} · mientras no termina de montar dice que no, a su hora y sin colgarse (${corto})`);
      x.suelta(); await hidratado(b);
      ok((await x.p.evaluate(mira)).montada, `${w} · al soltar la pieza dice que sí, y la página entera está montada`);
      await x.p.evaluate(() => window.next.router.push('/c/tiendas'));
      ok(await x.p.waitForURL(/\/c\/tiendas/, { timeout: 12000, waitUntil: 'commit' }).then(() => true, () => false), `${w} · navegar en ese momento abre la pantalla`);
      await c.close();
    }
  } finally { sql(`update feature_flags set enabled = ${antes[0]}, scope = '${antes[1]}', cities = '${antes[2]}' where key = '${FL}'`); await br.close(); }
  console.log(`✓ hidratado-de-verdad: ${n} comprobaciones`);
})().catch((e) => { console.error('✗ hidratado-de-verdad:', e.message); process.exit(1); });
