// 24 dic (Hogar H-2, pieza 4 en Belleza) · La lista de la página, la fila del Booking y el total dicen el mismo precio, en teléfono y computadora. El fallo real: la lista decía
// «$18–$22» y el Booking «Desde $20» (nadie elegido todavía, y uno de los barberos cobra $18); y una opción que rebaja salía «+-$5».
//   1. cada servicio: lo que dice la lista es lo que dice su fila del Booking;  2. con opciones que cambian el precio, «de cuánto a cuánto» con la combinación más barata, y al
//      elegirlas y elegir a la persona el total es su precio más sus opciones; mientras falta una por elegir, el total dice lo mismo que la fila;  3. sin opciones, el precio de esa persona.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/belleza-mismo-precio.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, N = 'barberia-el-primo';
let n = 0; const ok = (x, m, d) => { if (!x) throw new Error(`ASSERT ${m}${d === undefined ? '' : ` → ${JSON.stringify(d)}`}`); n++; console.log('  ✓', m); };
const plano = (s) => s.replace(/\s+/g, ' ').trim(), usd = (c) => `$${c / 100}`;
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const rango = (ps) => { const lo = Math.min(...ps), hi = Math.max(...ps); return lo === hi ? usd(lo) : `${usd(lo)}–${usd(hi)}`; };
const OPC = [
  { t: { es: 'Edad', en: 'Age' }, o: [{ n: { es: 'Adulto', en: 'Adult' }, p: 0, m: 0 }, { n: { es: 'Niño', en: 'Kid' }, p: -500, m: 0 }] },
  { t: { es: 'Terminado', en: 'Finish' }, o: [{ n: { es: 'Sencillo', en: 'Simple' }, p: 0, m: 0 }, { n: { es: 'Con diseño', en: 'With design' }, p: 1000, m: 10 }] },
];

(async () => {
  const id = (nom) => sql(`select id from items where business_id = '${N}' and module = 'svc' and removed_at is null and name->>'es' = '${nom}'`);
  // Lo que cobra cada barbero que recibe citas: su precio o, sin uno propio, el del servicio.
  const precios = (i) => sql(`select m.display_name || '|' || coalesce(ss.price_cents, i.price_cents) from staff_services ss join items i on i.id = ss.item_id
    join business_members m on m.id = ss.member_id where i.id = ${i} and m.takes_bookings and m.status = 'active' order by 1`).split('\n').filter(Boolean).map((l) => l.split('|')).map(([q, c]) => ({ q, c: Number(c) }));
  const fade = id('Fade'), antes = sql(`select svc_opts from items where id = ${fade}`);
  const br = await chromium.launch(), err = [];
  try {
    sql(`update items set svc_opts = '${JSON.stringify(OPC)}'::jsonb where id = ${fade}`);
    for (const [d, o] of [['teléfono', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['computadora', { viewport: { width: 1280, height: 900 } }]]) {
      const c = await br.newContext(o), p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => err.push(e.message));
      const H = p.locator(`[data-screen-label="${d === 'teléfono' ? 'App · Booking' : 'Ficha · Booking · columna'}"]:visible`), texto = async () => plano(await H.innerText());
      for (const [nom, mas] of [['Fade', 1000], ['Corte clásico', 0]]) {
        const P = precios(id(nom)), min = nom === 'Fade' ? -500 : 0, r = rango(P.map((x) => x.c + min)), re = new RegExp(`^${nom}\\s*\\d+ MIN`, 'i');
        ok(P.length > 1 && P[0].c !== P.at(-1).c, `${nom}: lo hacen varios y no todos cobran lo mismo`, P);
        await p.goto(`${B}/n/${N}?tab=svc`);
        const enLista = p.locator('button:visible, [role=button]:visible').filter({ hasText: re }).first(); await enLista.waitFor();
        const lista = plano(await enLista.innerText()); ok(lista.endsWith(r), `${d} · ${nom}: la lista dice ${r}`, lista);
        await enLista.click(); await H.waitFor();
        const fila = H.locator('button:visible, [role=button]:visible').filter({ hasText: re }).first();
        ok(await espera(async () => plano(await fila.innerText()).endsWith(r)), `${d} · ${nom}: su fila en el Booking dice lo mismo`, plano(await fila.innerText()));
        if (nom === 'Fade') {
          const t = await texto(); ok(/−\$5(?!\d)/.test(t) && !t.includes('+-'), `${d} · la opción que rebaja se lee «−$5»`, t);
          ok(await espera(async () => `${await texto()} `.includes(`TOTAL ${r} `)), `${d} · sin elegir opciones, el total dice lo mismo que la fila (${r})`, await texto());
          await H.getByText('Con diseño', { exact: true }).first().click(); const media = rango(P.map((x) => x.c - 500 + 1000));
          ok(await espera(async () => `${await texto()} `.includes(`TOTAL ${media} `)), `${d} · con una elegida, lo elegido más lo más barato de lo que falta (${media})`, await texto());
          await H.getByText('Adulto', { exact: true }).first().click();
        }
        const todos = `TOTAL ${rango(P.map((x) => x.c + mas))} `; ok(await espera(async () => `${await texto()} `.includes(todos)), `${d} · ${nom}: sin elegir a nadie, el ${todos}`, await texto());
        const quien = P.find((x) => x.c === Math.min(...P.map((y) => y.c))), suyo = `TOTAL ${usd(quien.c + mas)} `;
        await H.getByText(quien.q.split(' ')[0], { exact: true }).first().click();
        ok(await espera(async () => `${await texto()} `.includes(suyo)), `${d} · ${nom}: con quien cobra menos, su precio exacto (${suyo.trim()})`, await texto());
        if (nom === 'Fade') { await fila.click(); const solo = `Desde ${usd(quien.c + min)}`; // tocarlo otra vez borra las opciones y deja a la persona
          ok(await espera(async () => `${await texto()} `.includes(`TOTAL ${solo} `) && plano(await fila.innerText()).endsWith(solo)), `${d} · con su barbero y sin opciones, la fila y el total dicen «${solo}»`, await texto()); }
      }
      await c.close();
    }
    ok(!err.length, 'sin errores de página', err);
    console.log(`\nbelleza-mismo-precio: ${n} comprobaciones. Todo bien.`);
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; } finally { sql(`update items set svc_opts = '${antes}'::jsonb where id = ${fade}`); await br.close(); }
})();
