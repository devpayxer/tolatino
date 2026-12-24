// 23 dic (BUS-1, BUS-2, BUS-3) · Buscar enseña lo que hay y no dice que no hay nada.
// 1 · «vacantes», «empleos» y «jobs» traen las vacantes y nunca «No encontramos» encima; una palabra que no existe sí lo dice.
// 2 · «ebt», «snap», «food stamps» y «cupones de alimentos» traen los negocios que aceptan EBT (los mismos que cuenta la base), con su filtro.
// 3 · «church» trae iglesias, no lo que está en Church St: ninguno sale solo por su dirección. Una calle que no es otra cosa se sigue encontrando.
// 4 · POR-3 · Una palabra larguísima no ensancha la página ni se corta.
// Solo lee: no cambia nada de la base. Teléfono y computadora, ES y EN.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.OUT;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt`, { input: q }).toString().trim();
let n = 0; const fallas = []; const ok = (x, m) => { if (x) { n++; console.log('  ✓', m); } else { fallas.push(m); console.log('  ✗', m); } };
const NADA = /No encontramos «|We found nothing for “/i;
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');

(async () => {
  const b = await chromium.launch();
  for (const [disp, op] of [['tel', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }], ['pc', { viewport: { width: 1360, height: 900 } }]])
    for (const L of ['es', 'en']) {
      const c = await b.newContext(op); await c.addCookies([{ name: 'tl_lang', value: L, url: B }]);
      const p = await c.newPage(); const T = `${disp} ${L}`;
      const ir = async (q, foto) => { await p.goto(`${B}/buscar?q=${encodeURIComponent(q)}`, { waitUntil: 'domcontentloaded' }); if (foto) await p.screenshot({ path: `${OUT}blq-${foto}-${disp}-${L}.png`, timeout: 15000 }); return texto(p); };
      for (const q of ['vacantes', 'empleos', 'jobs']) {
        const t = await ir(q, q === 'vacantes' ? 'vacantes' : null);
        ok(/VACANTES|OPENINGS|JOBS/i.test(t) && !NADA.test(t), `${T} · «${q}»: salen las vacantes y no dice que no encontró nada`);
      }
      ok(NADA.test(await ir('xqzwvk', 'nada')), `${T} · lo que no existe sí dice que no se encontró`);
      const ebt = Number(sql(`select count(*) from businesses where city_id = 'hzl' and status = 'active' and 'ebt' = any(filter_values)`));
      for (const q of ['ebt', 'snap', 'food stamps', 'cupones de alimentos']) {
        const t = await ir(q, q === 'ebt' ? 'ebt' : null);
        const m = t.match(/(?:Ver los|See all) (\d+)/);
        ok(ebt > 0 && !NADA.test(t) && m && Number(m[1]) === ebt, `${T} · «${q}»: los ${ebt} que aceptan EBT (dice ${m ? m[1] : 'nada'})`);
      }
      const t = await ir('church', 'church');
      const m = t.match(/(?:Ver los|See all) (\d+)/), dice = m ? Number(m[1]) : (t.match(/IGLESIA|CHURCH/g) || []).length;
      const calle = Number(sql(`select count(*) from businesses where city_id = 'hzl' and status = 'active' and address ilike '%church%'`));
      ok(calle > 20 && dice > 0 && dice < calle, `${T} · «church»: ${dice}, no los ${calle} de Church St`);
      // POR-3 · Una palabra larguísima se parte dentro de la pantalla: nunca la ensancha ni se corta por los lados.
      const larga = 'supercalifragilisticoespialidosoextraordinario';
      for (const q of [larga, `ebt ${larga}`]) {
        await ir(q, q === larga ? 'larga' : null);
        const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); w[1] = p.viewportSize().width; // el ancho de verdad: en los carriles de otro dispositivo no es 390
        const fuera = await p.evaluate((x) => [...document.querySelectorAll('main span, main button, span, button')].filter((e) => !e.children.length && e.textContent.includes(x.t.slice(0, 20)) && e.getClientRects().length && [...e.getClientRects()].some((r) => r.left < 0 || r.right > x.w + 0.5)).length, { t: larga, w: p.viewportSize().width });
        ok(w[0] <= w[1] && !fuera, `${T} · «${q.slice(0, 14)}…»: cabe (${w[0]} de ${w[1]}, ${fuera} fuera)`);
      }
      await c.close();
    }
  // La calle sigue siendo un camino cuando la palabra no es otra cosa.
  const c = await b.newContext({ viewport: { width: 1360, height: 900 } }); const p = await c.newPage();
  await p.goto(`${B}/buscar?q=wyoming`, { waitUntil: 'domcontentloaded' });
  ok(!NADA.test(await texto(p)), '«wyoming» sigue trayendo lo de Wyoming St');
  // Una página más allá del final no cae a la calle.
  await p.goto(`${B}/buscar?q=church&tab=biz&p=9`, { waitUntil: 'domcontentloaded' });
  const lejos = Number(((await texto(p)).match(/Negocios (\d+)/) || [])[1] ?? 0);
  ok(lejos < 72, `«church», página 9: ${lejos}, no los de Church St`);
  await b.close();
  if (fallas.length) { console.error(`FALLA · ${fallas.length}: ` + fallas.join(' | ')); process.exit(1); }
  console.log(`buscar-lo-que-hay: ${n} comprobaciones`);
})().catch((e) => { console.error(e.message); process.exit(1); });
