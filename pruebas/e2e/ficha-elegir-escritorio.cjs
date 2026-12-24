// 23 dic (CAT-1) · En computadora, tocar algo de la lista de la ficha tiene que elegirlo. En las fichas con tarjeta de cita (Belleza) tocar un servicio abría la hoja
// del teléfono, que en computadora no se ve: solo se reservaban los 2 de la tarjeta. Aquí, a 1280:
//   1. la barbería, en español e inglés: CADA servicio de la lista queda elegido en la tarjeta, con su precio; uno que la persona elegida no hace suelta a esa persona
//      (y al revés); y se pasa al paso siguiente con lo elegido (la hoja de extras, o Booking si el local no tiene extras). En el teléfono sigue abriendo su hoja.
//   2. un caso por tipo de ficha: tocar un artículo de la lista abre su hoja, su página o cambia la tarjeta.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/ficha-elegir-escritorio.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { sql, abiertoTodoElDia } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, N = 'barberia-el-primo', PC = { viewport: { width: 1280, height: 900 } };
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const lis = (q) => sql(q).split('\n').filter(Boolean);
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 200)); } return false; };
const plano = (s) => s.replace(/\s+/g, ' ').trim();

(async () => {
  const br = await chromium.launch(), err = [], vuelve = [];
  const nueva = async (o, lang) => { const c = await br.newContext(o); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    // ── 1 · La tarjeta de cita ──
    const SV = lis(`select i.id || '|' || (i.name->>'es') || '|' || coalesce(nullif(i.name->>'en', ''), i.name->>'es') from items i where i.business_id = '${N}' and i.module = 'svc' and not i.is_extra and i.sell and i.status = 'live' and i.removed_at is null order by i.sort, i.id`).map((l) => l.split('|'));
    ok(SV.length > 3, `${N} tiene ${SV.length} servicios: más de los que caben en la tarjeta`);
    for (const lang of ['es', 'en']) {
      const p = await nueva(PC, lang); await p.goto(`${B}/n/${N}`); const T = p.locator('[data-screen-label="Ficha · Booking · columna"]:visible'); await T.waitFor();
      ok(await espera(async () => (await T.innerText()).includes(lang === 'es' ? 'Elige un servicio' : 'Choose a service')), `la ficha está en ${lang}`);
      const fila = (nom) => p.locator('#sec-cat').locator('button:visible, [role=button]:visible').filter({ has: p.getByText(nom, { exact: true }) }).first();
      const mal = [];
      for (const [, es, en] of SV) {
        const nom = lang === 'es' ? es : en; await fila(nom).click();
        const bien = await espera(async () => { const t = plano(await T.innerText()); return t.includes(nom) && !/TOTAL —/.test(t) && !/Elige un servicio|Choose a service/.test(t); }, 6000);
        if (!bien) mal.push(nom);
      }
      ok(!mal.length, `${lang}: los ${SV.length} servicios de la lista se eligen en la tarjeta${mal.length ? ` (no: ${mal.join(', ')})` : ''}`);
      if (lang === 'es') {
        // Persona y servicio que no van juntos: se suelta el que no se acaba de tocar.
        const no = lis(`select i.id || '|' || (i.name->>'es') || '|' || split_part(m.display_name, ' ', 1) from items i join business_members m on m.business_id = i.business_id and m.status = 'active' and m.takes_bookings and m.show_on_page
          where i.business_id = '${N}' and i.module = 'svc' and not i.is_extra and i.sell and i.status = 'live' and i.removed_at is null and exists (select 1 from staff_services s where s.item_id = i.id) and not exists (select 1 from staff_services s where s.item_id = i.id and s.member_id = m.id) limit 1`)[0];
        if (no) {
          const [, svc, quien] = no.split('|'); await p.reload(); await T.waitFor(); await T.getByText(quien, { exact: true }).first().click(); await fila(svc).click();
          ok(await espera(async () => /Elige con quién/.test(await T.innerText())), `«${svc}» no lo hace ${quien}: la tarjeta pide elegir con quién, no los deja juntos`);
        } else console.log('  · hoy todas las personas hacen todo: sin caso de persona que no lo hace');
        // Hasta Booking con lo elegido: el último de la lista, que no cabía en la tarjeta.
        const [id, nom] = SV[SV.length - 1]; await p.reload(); await T.waitFor(); await fila(nom).click();
        const con = lis(`select split_part(m.display_name, ' ', 1) from business_members m where m.business_id = '${N}' and m.status = 'active' and m.takes_bookings and m.show_on_page and (not exists (select 1 from staff_services s where s.item_id = ${id}) or exists (select 1 from staff_services s where s.item_id = ${id} and s.member_id = m.id)) order by (m.kind = 'owner') desc, m.chair_seat nulls last limit 1`)[0];
        await T.getByText(con, { exact: true }).first().click();
        ok(await espera(async () => /Elegir extras, día y hora|Elige una hora/.test(await T.innerText())), `«${nom}» con ${con}: la tarjeta sigue al paso siguiente`);
        const cta = T.getByRole('button', { name: /^(Elegir extras, día y hora|Continuar)$/ });
        if (/extras/.test(await cta.innerText())) { await cta.click(); ok(await espera(async () => plano(await p.locator('[role=dialog]:visible').first().innerText()).includes(nom)), `la hoja de extras abre con «${nom}»`); }
        else { const h = T.getByRole('button', { name: /^\d{1,2}:\d{2} (AM|PM)$/ }).and(p.locator(':enabled')).first(); await h.waitFor(); await h.click(); await cta.click(); ok(await espera(() => p.url().includes(`/cita?s=${id}`)), 'y llega a Booking con ese servicio'); }
      }
      await p.context().close();
    }
    { const p = await nueva({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, 'es'); await p.goto(`${B}/n/${N}`); await p.getByText(SV[0][1], { exact: true }).filter({ visible: true }).first().click();
      ok(await espera(() => p.locator('[data-screen-label="App · Booking"]').isVisible()), 'en el teléfono sigue abriendo su hoja'); await p.context().close(); }

    // ── 2 · Un caso por tipo de ficha ── (negocio de la semilla con más que vender en cada categoría)
    const M = lis(`select distinct on (b.category_id) b.category_id || '|' || b.id from businesses b join business_stats_cache s on s.business_id = b.id
      where b.status = 'active' and b.is_demo and s.plan <> 'free' and b.id not like 'demo-%' and b.category_id not in ('NEG-BELL', 'NEG-INMUEBLE', 'NEG-DEALER')
        and (select count(*) from items i where i.business_id = b.id and i.sell and i.status = 'live' and i.removed_at is null) > 1
      order by b.category_id, (select count(*) from items i where i.business_id = b.id and i.sell and i.status = 'live' and i.removed_at is null) desc, b.id`).map((l) => l.split('|')).concat([['NEG-INMUEBLE', 'rentas-hazleton-latino'], ['NEG-DEALER', 'autos-el-cibao']]);
    ok(M.length === 16, `hay una ficha para cada una de las otras 16 categorías (${M.length})`);
    // Abiertos mientras dura la prueba: desde 15 min antes de cerrar un restaurante enseña su menú y no deja abrir los platos.
    for (const [, id] of M) vuelve.push(abiertoTodoElDia(id));
    for (const [cat, id] of M) {
      const p = await nueva(PC, 'es'); await p.goto(`${B}/n/${id}`); await p.locator('#sec-cat').waitFor();
      const nombres = [...lis(`select name->>'es' from items where business_id = '${id}' and sell and status = 'live' and removed_at is null and not is_extra order by sort, id limit 40`)];
      const t0 = p.locator('#sec-cat').locator('button:visible, a:visible, [role=button]:visible'); let resp = '';
      const cand = await t0.evaluateAll((L, noms) => L.map((x, i) => [i, x.innerText.replace(/\s+/g, ' ').trim()]).filter(([, t]) => (noms.length ? noms.some((z) => t.startsWith(z.replace(/\s+/g, ' ').trim())) : /\$\d/.test(t))).map(([i]) => i).slice(0, 12), ['NEG-INMUEBLE', 'NEG-DEALER'].includes(cat) ? [] : nombres);
      for (const i of cand) { // un plato fuera de su horario no se abre: se prueba el siguiente
        const u0 = p.url(), a0 = await p.locator('aside').first().innerText().catch(() => ''); await t0.nth(i).click();
        if (await espera(async () => { if (await p.locator('[role=dialog]:visible').count()) resp = 'abre su hoja'; else if (p.url() !== u0) resp = 'abre su página'; else if ((await p.locator('aside').first().innerText().catch(() => '')) !== a0) resp = 'cambia la tarjeta'; return !!resp; }, 2500)) break;
      }
      ok(resp, `${cat} (${id}): tocar algo de la lista ${resp || 'NO HACE NADA'}`); await p.context().close();
    }
    ok(!err.length, `sin errores en la pantalla${err.length ? `: ${err[0].slice(0, 200)}` : ''}`);
  } finally { for (const f of vuelve) f(); await br.close(); }
  console.log(`\n${n} comprobaciones: elegir en la ficha, en computadora`);
})().catch((e) => { console.error(e); process.exit(1); });
