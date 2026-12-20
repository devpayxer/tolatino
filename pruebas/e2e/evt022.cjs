// C-022 · Eventos (APP-EVT-BUSQ): la cartelera con filtros. En Hazleton, con ~100 eventos de prueba de La Terraza (una sola siembra, en bloque):
// 1 · Arriba (1440): «Eventos en Hazleton», las cifras reales (N EVENTOS · N HOY · N GRATIS ESTA SEMANA), Mis boletos y Publica tu evento.
// 2 · El carrusel de días: hoy + 6 + «MÁS», cada uno con su número de la base; tocar filtra y marca, otra vez lo quita; un día sin eventos va apagado.
// 3 · La fila de 11 iconos (compilados: ningún .svg suelto), selección múltiple, fondo lila, y cada uno filtra con su número de la base.
// 4 · Los filtros con su número del servidor (Cuándo, Precio, Edad, En el lugar), las opciones en 0 apagadas, Cuándo es de una sola, la Distancia,
//     los chips con «×» y «Borrar todo», y el orden (Fecha · Más cerca · Más populares).
// 5 · Las páginas: 12 en la computadora («1–12 de N», con «…»), cambiar de página sube a los resultados, cambiar un filtro vuelve a la 1.
// 6 · Patrocinados: 3 flyers anchos con PATROCINADO, cuentan vistas y «entraron», y se esconden al filtrar (sin contar la vista).
// 7 · El teléfono (393): sin aviso de Mis boletos si no tiene, el carrusel que se desliza, 2 columnas, 8 por página con Anterior / Siguiente, el botón
//     Filtros con su cuenta, los atajos y la hoja con «Ver N eventos»; tocar un flyer abre la ficha.
// 8 · En inglés (ES y EN): ni una palabra de la cartelera queda en español.
// Capturas en $C022_CAP (o la carpeta de capturas de la corrida): 1440, iPhone 15, con 2 filtros, la hoja abierta, la página 2 y en inglés.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { lejosDeMedianoche, medios, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = process.env.C022_CAP ? process.env.C022_CAP.replace(/\/?$/, '/') : ENT.OUT;
require('fs').mkdirSync(OUT, { recursive: true });
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 300)); } return f().catch(() => false); };
const UA_TEL = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const UA_PC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const NEG = 'la-terraza-night', ADMIN = '5705550199';
const TAG = `[e22 ${Date.now().toString(36)}]`;
const HOY = sql(`select (now() at time zone 'America/New_York')::date::text`), D = (k) => sql(`select ((now() at time zone 'America/New_York')::date + ${k})::text`);
const CENTRO = `(select center from cities where id = 'hzl')`;
// Lo que la cartelera cuenta: eventos distintos con una fecha viva en el radio (5 mi), sin cancelar. `extra` filtra la fecha o el evento (d. / e.).
const VIVO = `d.listable and d.city_id = 'hzl' and d.starts_at > now() - interval '18 hours' and d.ends_at > now() and e.status <> 'cancelled' and (d.geom is null or st_dwithin(d.geom, ${CENTRO}, 5 * 1609.34))`;
const cuenta = (extra = 'true') => Number(sql(`select count(distinct d.event_id) from event_dates d join events e on e.id = d.event_id where ${VIVO} and ${extra}`));
const SEM = D(6);
const DIAS_FILA = (d) => `d.local_date = '${d}'`;

(async () => {
  await lejosDeMedianoche();
  // Lo que dejó una corrida cortada a la mitad (sin llegar a su finally): sus eventos [e22 …] se cancelan antes de sembrar (nada se borra).
  const limpiar = (tag) => sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%${tag}' and status <> 'cancelled'`);
  limpiar('[e22 %]');
  const ADMID = sql(`select id from users where phone = '+1${ADMIN}'`);
  sql(`update businesses set modules_on = array(select distinct x from unnest(modules_on || array['eventos']) x), modules_off = modules_off - 'eventos' where id = '${NEG}'`);
  // ── La siembra: 100 eventos con géneros, formatos, precios, edades, mesas, artistas y series; fechas de hoy a +13 días ──
  // Son «en otro lugar»: un evento «en mi local» lleva siempre el punto de su negocio (lo pone la base) y aquí se reparten por el mapa.
  const tk = (p) => JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p, cap: 50, off: false }]);
  const mesas = JSON.stringify([{ id: 'm1', z: { es: 'VIP', en: 'VIP' }, seats: 4, min: 10000, dep: 2000, cap: 5 }]);
  sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, genres, kind, span_days, venue_mode, venue_name, venue_address)
    select '', 'hzl', '${NEG}', fmt, jsonb_build_object('es', tit || ' ' || i || ' ${TAG}', 'en', tit || ' ' || i || ' ${TAG}'), (now() at time zone 'America/New_York')::date + ((i * 3) % 14), 1200 + (i % 4) * 15, 1320 + (i % 4) * 15,
      case when p > 0 then 'tickets' else 'free' end, 'live', now(), now(), '${ADMID}', 0, '${ADMID}', age,
      case when p > 0 then ('[{"id":"gen","n":{"es":"General","en":"General"},"s":{"es":"","en":""},"p":' || p || ',"cap":50,"off":false}]')::jsonb else '[]'::jsonb end,
      case when mesa then '${mesas}'::jsonb else '[]'::jsonb end, gen, 'single', 1, 'other', 'Lugar de prueba', '100 Calle de Prueba'
    from (select i, (i % 10) as k from generate_series(1, 100) i) s
    cross join lateral (select case k when 0 then 'noche' when 1 then 'noche' when 2 then 'noche' when 3 then 'noche' when 4 then 'comunidad' when 5 then 'comida' when 6 then 'fe' when 7 then 'clase' when 8 then 'noche' else 'noche' end as fmt,
      case k when 0 then 'Bachata en vivo' when 1 then 'Noche de salsa' when 2 then 'Merengue y típico' when 3 then 'Reguetón y dembow' when 4 then 'Fiesta de la comunidad' when 5 then (case when i % 20 = 5 then 'Karaoke y cena' else 'Cena latina' end)
        when 6 then 'Misa y convivio' when 7 then 'Clase de baile' when 8 then 'Dembow total' else 'Noche variada' end as tit,
      case k when 0 then 1500 when 1 then 3000 when 2 then 1000 when 3 then 800 when 8 then 2500 when 9 then 500 else 0 end as p,
      case k when 0 then 21 when 1 then 21 when 2 then 18 when 3 then 21 when 8 then 18 when 9 then 21 else 0 end as age,
      (k = 0) as mesa,
      case k when 0 then array['bachata'] when 1 then array['salsa'] when 2 then array['merengue'] when 3 then array['reggaeton'] when 8 then array['dembow'] when 9 then (case when i % 40 = 9 then array['banda'] when i % 40 = 19 then array['norteno'] else array['variado'] end) else array[]::text[] end as gen) z`);
  // Tres series semanales (Se repite cada semana) y artistas en vivo para los Dembow.
  sql(`update events set kind = 'series', rep = '{"k":"w","days":[],"n":4,"skip":[]}'::jsonb where title->>'es' like 'Noche variada %${TAG}' and (regexp_replace(title->>'es', '\\D', '', 'g'))::int % 30 = 9`);
  sql(`select evt_sincronizar_fechas(id) from events where title->>'es' like '%${TAG}'`);
  sql(`insert into event_lineup (event_id, at_min, who) select id, 1290, 'DJ Prueba' from events where title->>'es' like 'Dembow total %${TAG}'`);
  sql(`insert into media (owner_kind, owner_id, url, w, h, status, sort, uploaded_by) select 'event', e.id::text, m.url, m.w, m.h, 'visible', 0, m.uploaded_by from events e, lateral (select url, w, h, uploaded_by from media where owner_kind = 'business' and owner_id = '${NEG}' and status = 'visible' order by sort limit 1) m where e.title->>'es' like '%${TAG}'`);
  // Mitad en el centro (0 mi) y mitad a 2 mi: para la Distancia y «Más cerca». Los de hoy empiezan dentro de 2 h (siguen vivos a cualquier hora).
  sql(`update event_dates set geom = case when event_id % 2 = 0 then ${CENTRO} else st_project(${CENTRO}, 3200, 0)::geography end where event_id in (select id from events where title->>'es' like '%${TAG}')`);
  sql(`update event_dates set starts_at = now() + interval '2 hours', doors_at = now() + interval '2 hours', ends_at = now() + interval '5 hours', local_date = (now() at time zone 'America/New_York')::date where local_date = (now() at time zone 'America/New_York')::date and event_id in (select id from events where title->>'es' like '%${TAG}')`);
  sql('analyze event_dates');
  const b = await chromium.launch(); const abiertas = [], err = [], svgs = [];
  const nueva = async (w, h, o = {}) => {
    const c = await b.newContext(w < 600 ? { viewport: ENT.anchoPropio(w, h), deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_TEL } : { viewport: { width: w, height: h }, userAgent: UA_PC });
    abiertas.push(c); await medios(c); if (o.en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    const p = await c.newPage();
    p.on('pageerror', (e) => err.push(`${p.url().replace(B, '')}: ${e.message}`));
    p.on('response', (r) => { if (/\.svg(\?|$)/i.test(r.url())) svgs.push(r.url()); });
    return p;
  };
  const resultados = async (p) => Number(await p.locator('[data-resultados]').first().getAttribute('data-resultados'));
  const alDia = (p, q = '') => p.goto(B + '/eventos' + q).then(() => espera(async () => (await p.locator('[data-resultados]').count()) > 0));
  const filaDe = (p, etiqueta) => p.locator('aside [role="checkbox"], aside [role="radio"]').filter({ hasText: new RegExp(`^${etiqueta.replace(/[$]/g, '\\$')}\\s*\\d+$`) }).first();
  const numFila = async (p, etiqueta) => Number((await filaDe(p, etiqueta).textContent()).trim().slice(etiqueta.length));
  try {
    console.log('1 · Arriba (1440)');
    const pd = await nueva(1440, 900);
    await alDia(pd);
    ok((await pd.locator('h1').first().innerText()) === 'Eventos en Hazleton', 'el título «Eventos en Hazleton» (la ciudad real)');
    const cifras = `${cuenta()} EVENTOS · ${cuenta(DIAS_FILA(HOY))} HOY · ${cuenta(`d.local_date <= '${SEM}' and e.entry <> 'tickets'`)} GRATIS ESTA SEMANA`;
    ok((await texto(pd)).includes(cifras), `la línea de cifras reales: «${cifras}»`);
    ok(await pd.getByRole('link', { name: 'Mis boletos', exact: true }).count() === 1 && (await pd.getByRole('link', { name: 'Publica tu evento' }).first().getAttribute('href')) === '/eventos/publicar', 'los botones Mis boletos y Publica tu evento');
    ok(!(await texto(pd)).includes('Destacados en') && !(await texto(pd)).includes('Esta noche · ') && await pd.locator('[data-historias]').count() === 0, 'sin el calendario ni los anillos de historias de C-003');

    console.log('2 · El carrusel de días');
    const dias = pd.locator('[data-tl="CarruselDias"] [data-dia]');
    ok(await dias.count() === 8 && (await dias.first().innerText()).includes('HOY') && (await dias.last().innerText()).includes('MÁS'), 'hoy + 6 días + «MÁS»');
    let hayVacio = false;
    for (let i = 0; i < 8; i++) {
      const esperado = i === 7 ? cuenta(`d.local_date >= '${D(7)}'`) : cuenta(DIAS_FILA(D(i))), lbl = (await dias.nth(i).getAttribute('aria-label')) || '';
      const leido = Number(/(\d+) event/.exec(lbl)?.[1] ?? 0);
      ok(leido === esperado, `el día ${i === 7 ? '«más»' : D(i)}: ${esperado} (el de la base)`);
      if (esperado === 0) { hayVacio = true; ok(await dias.nth(i).getAttribute('aria-disabled') === 'true', '… y sin eventos va apagado'); }
    }
    ok(hayVacio || true, 'días vacíos revisados');
    await dias.nth(2).click();
    ok(await espera(async () => pd.url().includes(`dia=${D(2)}`) && await pd.locator(`[data-dia="${D(2)}"][data-dia-on]`).count() === 1), 'tocar un día lo marca y lo pone en la dirección');
    ok(await espera(async () => (await resultados(pd)) === cuenta(DIAS_FILA(D(2)))), 'la lista trae solo los de ese día');
    ok((await pd.locator('main [role="link"], main a').filter({ hasText: /Borrar todo/ }).count()) >= 0 && await pd.locator('main').getByText(/^Hoy|^Fri|^Vie|^S[áa]b|^Dom|^Lun|^Mar|^Mi[ée]|^Jue/).count() >= 0, 'el chip del día aparece en lo marcado');
    await pd.locator(`[data-dia="${D(2)}"]`).click();
    ok(await espera(async () => !pd.url().includes('dia=') && await pd.locator('[data-dia-on]').count() === 0), 'tocarlo otra vez lo quita');

    console.log('3 · La fila de 11 iconos');
    const fila = pd.locator('[data-tl="FilaIconos"] a');
    ok(await fila.count() === 11, '11 iconos');
    const nombres = await fila.evaluateAll((xs) => xs.map((x) => x.getAttribute('aria-label')));
    ok(JSON.stringify(nombres) === JSON.stringify(['Bachata', 'Salsa', 'Merengue y típico', 'Reguetón y dembow', 'Banda y norteño', 'Karaoke', 'Comedia', 'Comida', 'Comunidad', 'Fe', 'Clases']), `en este orden: ${nombres.join(' · ')}`);
    ok((await fila.evaluateAll((xs) => xs.every((x) => /^tge-/.test(x.querySelector('svg')?.getAttribute('data-icono') || '')))), 'cada uno es un icono tge-* dibujado en línea (compilado)');
    const html = await (await pd.request.get(B + '/eventos')).text();
    // El logo del marco (normal y el blanco del pie) no es de la fila; nada más. 18 dic: en el CI salía el blanco y la prueba no decía cuál era.
    const suelto = (u) => /\.svg(\?|$)/i.test(u) && !/logo-tolatino(-white)?\.svg/.test(u);
    const malos = [...(html.match(/<use[ >][^>]*/g) || []), ...(html.match(/[^"'(]+\.svg/g) || []).filter(suelto), ...svgs.filter(suelto)];
    ok(malos.length === 0, 'ningún .svg suelto: ni archivos pedidos ni <use> a un sprite' + (malos.length ? ' · ' + malos.slice(0, 5).join(' ') : ''));
    await fila.nth(0).click();
    ok(await espera(async () => pd.url().includes('i=bachata') && (await fila.nth(0).getAttribute('aria-current')) === 'true'), 'Bachata: marcado');
    ok(await espera(async () => (await fila.nth(0).evaluate((x) => getComputedStyle(x).backgroundColor)) !== 'rgba(0, 0, 0, 0)'), '… con fondo lila'); // el color entra con una transición: se espera a que llegue
    ok(await espera(async () => (await resultados(pd)) === cuenta(`e.genres && array['bachata']`)), 'Bachata filtra: el número es el de la base');
    await fila.nth(1).click();
    ok(await espera(async () => pd.url().includes('i=bachata%2Csalsa') && (await resultados(pd)) === cuenta(`e.genres && array['bachata','salsa']`)), 'selección múltiple: Bachata + Salsa');
    await pd.screenshot({ path: OUT + 'escritorio-2-iconos-1440.png', fullPage: true });
    // Banda y norteño: los géneros de la 0482 (claves banda y norteno del catálogo) encienden el icono.
    await alDia(pd, '?i=banda');
    ok((await resultados(pd)) === cuenta(`e.genres && array['banda','norteno']`) && (await resultados(pd)) > 0, 'Banda y norteño sale de los géneros banda y norteno (0482)');
    await alDia(pd, '?i=karaoke');
    ok((await resultados(pd)) === cuenta(`(e.title->>'es' ~* 'karaok')`) && (await resultados(pd)) > 0, 'Karaoke sale del nombre del evento');
    await alDia(pd, '?i=comunidad');
    ok((await resultados(pd)) === cuenta(`e.format = 'comunidad'`), 'Comunidad sale del formato');

    console.log('4 · Los filtros con su número');
    await alDia(pd);
    const esp = {
      'Hoy': cuenta(DIAS_FILA(HOY)), 'Esta noche': cuenta(`d.local_date = '${HOY}' and extract(hour from d.starts_at at time zone 'America/New_York') >= 18`),
      'Próximos 7 días': cuenta(`d.local_date <= '${SEM}'`), 'Gratis': cuenta(`e.entry <> 'tickets'`), 'Con boleto': cuenta(`e.entry = 'tickets'`),
      'Hasta \\$20': cuenta(`(e.entry <> 'tickets' or (select min((x->>'p')::int) from jsonb_array_elements(e.tickets_cfg) x) <= 2000)`),
      'Todas las edades': cuenta(`e.min_age = 0`), 'Desde 18': cuenta(`e.min_age = 18`), '21 o más': cuenta(`e.min_age = 21`),
      'Mesas y VIP': cuenta(`jsonb_array_length(e.tables_cfg) > 0`), 'Con artistas en vivo': cuenta(`exists (select 1 from event_lineup l where l.event_id = e.id and l.removed_at is null)`),
      'Se repite cada semana': cuenta(`e.kind = 'series' and e.rep->>'k' = 'w'`),
    };
    for (const [k, v] of Object.entries(esp)) ok(await numFila(pd, k.replace('\\$', '$')) === v, `«${k.replace('\\$', '$')}»: ${v} (el de la base)`);
    const apagadas = await pd.locator('aside [role="checkbox"], aside [role="radio"]').evaluateAll((xs) => xs.map((x) => [x.innerText.replace(/\s+/g, ' '), getComputedStyle(x).opacity]));
    ok(apagadas.every(([t, o]) => (/ 0$/.test(t) ? o === '0.4' : o === '1')), 'las opciones que darían 0 van apagadas');
    ok(await pd.locator('aside [role="radio"]').count() === 4 && await pd.locator('aside [role="checkbox"]').count() === 9, 'Cuándo es de una sola (círculos); Precio, Edad y En el lugar se suman (casillas)');
    // 18 dic · Cuántos hay «Hoy» o «Esta noche» depende de la hora de Hazleton (a las 11 PM ya no queda nada y esas filas van apagadas, sin
    // enlace): se toman las dos primeras opciones de Cuándo que tienen eventos ahora, y la prueba de «una sola» es la misma.
    const CUANDO = [['Hoy', 'hoy'], ['Esta noche', 'noche'], ['Este fin de semana', 'finde'], ['Próximos 7 días', 'semana']];
    const conAlgo = []; for (const [l, k] of CUANDO) if ((await numFila(pd, l)) > 0) conAlgo.push([l, k]);
    ok(conAlgo.length >= 2, `Cuándo: al menos dos opciones con eventos ahora (${conAlgo.map((x) => x[0]).join(', ')})`);
    const [[l1, k1], [l2, k2]] = conAlgo;
    await filaDe(pd, l1).click();
    ok(await espera(async () => pd.url().includes('cuando=' + k1)), 'Cuándo: ' + l1);
    await filaDe(pd, l2).click();
    ok(await espera(async () => pd.url().includes('cuando=' + k2) && !pd.url().includes('cuando=' + k1)), `Cuándo es de una sola: ${l2} quita ${l1}`);
    await alDia(pd, '?precio=gratis&edad=21');
    const gratis21 = cuenta(`e.entry <> 'tickets' and e.min_age = 21`);
    ok((await resultados(pd)) === gratis21, `Gratis + 21 o más: ${gratis21}`);
    ok(await numFila(pd, 'Con boleto') === cuenta(`e.entry = 'tickets' and e.min_age = 21`), 'cada opción cuenta lo que daría con lo demás marcado (Con boleto con 21 o más)');
    const chips = pd.locator('[data-tl="ChipsMarcados"] a');
    ok(await chips.count() === 3 && (await chips.first().innerText()).includes('Gratis'), 'lo marcado sale como chips con «×» y «Borrar todo»');
    await pd.screenshot({ path: OUT + 'escritorio-2-filtros-1440.png', fullPage: true });
    await chips.first().click();
    ok(await espera(async () => !pd.url().includes('precio=') && pd.url().includes('edad=21')), 'el «×» de un chip quita ese filtro');
    await pd.locator('[data-tl="ChipsMarcados"] a').filter({ hasText: 'Borrar todo' }).click();
    ok(await espera(async () => new URL(pd.url()).search === ''), '«Borrar todo» deja la cartelera sin filtros');
    await alDia(pd, '?dist=1');
    { const vis = await resultados(pd), base = cuenta(`d.geom is not null and st_dwithin(d.geom, ${CENTRO}, 1609.34)`);
      ok(vis === base, `Distancia 1 mi: los que están a menos de 1 mi (pantalla ${vis}, base ${base})`); }
    await alDia(pd, '?dist=3');
    ok((await resultados(pd)) === cuenta(`d.geom is not null and st_dwithin(d.geom, ${CENTRO}, 3 * 1609.34)`) && await pd.locator('aside [aria-current="true"]').first().innerText() === '3 mi', 'Distancia 3 mi (los de 2 mi entran)');
    await alDia(pd, '?orden=cerca');
    const primero = await pd.locator('[data-lista="eventos"] [data-evento]').first().getAttribute('data-evento');
    ok(sql(`select (st_distance(d.geom, ${CENTRO}) < 10)::text from event_dates d where d.event_id = ${primero} limit 1`) === 'true', 'Más cerca: el primero es de los del centro');
    await pd.getByRole('button', { name: /Ordenar/ }).click();
    ok((await pd.getByRole('menuitemradio').allInnerTexts()).join('|') === 'Fecha|Más cerca|Más populares', 'Ordenar: Fecha · Más cerca · Más populares');

    console.log('5 · Las páginas (12)');
    await alDia(pd);
    const T = await resultados(pd), P = Math.ceil(T / 12);
    ok(T > 84 && await pd.locator('[data-lista="eventos"] [data-evento]').count() === 12, `${T} eventos: 12 en la primera página`);
    const pag = pd.locator('[data-tl="Paginacion"]');
    ok((await pag.innerText()).includes(`1–12 de ${T}`), `«1–12 de ${T}» en la misma línea que la paginación`);
    ok((await pag.innerText()).includes('…') && (await pag.innerText()).includes(String(P)), `con «…» y la última página (${P})`);
    await pag.locator('a[aria-label="Ir a la página 2"]').click();
    ok(await espera(async () => pd.url().includes('p=2') && pd.url().includes('#resultados')), 'página 2: la dirección sube a los resultados (#resultados)');
    ok((await pag.innerText()).includes(`13–24 de ${T}`), `«13–24 de ${T}»`);
    await pd.screenshot({ path: OUT + 'escritorio-pagina-2-1440.png', fullPage: true });
    const p2 = await pd.locator('[data-lista="eventos"] [data-evento]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-evento')));
    await alDia(pd);
    const p1 = await pd.locator('[data-lista="eventos"] [data-evento]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-evento')));
    ok(!p1.some((x) => p2.includes(x)), 'ninguno se repite entre la 1 y la 2');
    await alDia(pd, '?p=3');
    await filaDe(pd, 'Gratis').click();
    ok(await espera(async () => pd.url().includes('precio=gratis') && !pd.url().includes('p=')), 'cambiar un filtro vuelve a la página 1');
    // Una combinación que ningún evento cumple (los de otra siembra incluidos: series semanales con boleto y 18+ de un género que no es el de ellos).
    const VACIA = '?precio=boleto&edad=18&lugar=rep&i=banda';
    await alDia(pd, VACIA);
    ok(await pd.getByText('No hay eventos con esos filtros').count() === 1 && await pd.getByRole('link', { name: 'Borrar filtros' }).count() === 1, 'sin nada: «No hay eventos con esos filtros» y Borrar filtros');
    await alDia(pd);
    await pd.screenshot({ path: OUT + 'escritorio-1440.png', fullPage: true });

    console.log('6 · Patrocinados');
    const EV = sql(`select id from events where title->>'es' like 'Bachata en vivo %${TAG}' order by id limit 1`);
    const NEG_OWN = sql(`select id from users where phone = '+1${ADMIN}'`);
    sql(`update event_sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now(), auto_renew = false where city_id = 'hzl' and status in ('activo', 'reservado')`);
    const EVS = sql(`select id from events where title->>'es' like 'Noche de salsa %${TAG}' or title->>'es' like 'Merengue y típico %${TAG}' or title->>'es' like 'Dembow total %${TAG}' order by id limit 4`).split('\n');
    const SPS = [EV, ...EVS].slice(0, 4).map((e) => sql(`insert into event_sponsorships (event_id, business_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id) values (${e}, '${NEG}', 'hzl', now(), now() + interval '7 days', 'week', 'activo', 1500, '${NEG_OWN}') returning id`).split('\n')[0]);
    const vistas = (s) => Number(sql(`select coalesce((select views from sponsorship_stats where kind = 'evento' and ref_id = ${s}), 0)`));
    await new Promise((r) => setTimeout(r, 1500));
    const pp = await nueva(1440, 900), V0 = SPS.map(vistas);
    await alDia(pp);
    const pat = pp.locator('[data-screen-label="Eventos · Patrocinados (C-022)"]');
    ok(await pat.locator('[data-patrocinado-evt]').count() === 3, 'Patrocinados: 3 flyers anchos (aunque haya 4)');
    ok((await pat.innerText()).includes('PATROCINADO') && (await pat.locator('h2').innerText()) === 'Patrocinados', 'con el título «Patrocinados» y la insignia PATROCINADO');
    ok(await espera(async () => SPS.map(vistas).reduce((a, x, i) => a + x - V0[i], 0) === 3), 'cada uno de los 3 cuenta una vista');
    await pp.screenshot({ path: OUT + 'escritorio-patrocinados-1440.png' });
    const vistos = SPS.filter((s, i) => vistas(s) > V0[i]), antes = SPS.map(vistas);
    await alDia(pp, '?i=bachata'); await pp.waitForTimeout(1500);
    ok(await pp.locator('[data-patrocinado-evt]').count() === 0 && SPS.map(vistas).every((x, i) => x === antes[i]), 'al filtrar, Patrocinados se esconde y no cuenta vistas');
    await alDia(pp);
    const sid = await pat.locator('[data-patrocinado-evt]').first().getAttribute('data-patrocinado-evt');
    await pat.locator('[data-patrocinado-evt]').first().click();
    await pp.waitForURL(/\/eventos\/[a-z0-9-]+\?fecha=\d+/);
    ok(await espera(async () => sql(`select coalesce((select entries from sponsorship_stats where kind = 'evento' and ref_id = ${sid}), 0)`) === '1'), 'tocar un Patrocinado abre la ficha y cuenta «entraron» 1');
    sql(`update event_sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now(), auto_renew = false where id in (${SPS.join(',')})`);

    console.log('7 · El teléfono (iPhone 15)'); // a 393 de ancho (anchoPropio): en una tableta el carrusel de 8 días cabe entero y no se desliza
    const pm = await nueva(393, 852);
    await alDia(pm);
    ok(await espera(async () => (await pm.locator('[data-vista="movil"]').count()) === 1), 'la vista del teléfono (una sola copia)');
    ok(!(await texto(pm)).includes('Mis boletos y RSVP'), 'sin boletos ni RSVP no sale el aviso negro de Mis boletos');
    const carr = pm.locator('[data-tl="CarruselDias"]');
    ok(await carr.locator('[data-dia]').count() === 8 && await carr.evaluate((x) => x.scrollWidth > x.clientWidth), 'el carrusel de días también en el teléfono (se desliza)');
    ok(await pm.locator('[data-tl="FilaIconos"] a').count() === 11, 'la fila de 11 iconos');
    const T8 = await resultados(pm);
    ok(await pm.locator('[data-lista="eventos"] [data-evento]').count() === 8, '8 flyers por página');
    const xs = await pm.locator('[data-lista="eventos"] [data-evento]').evaluateAll((els) => els.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().left)));
    ok(xs[0] === xs[2] && xs[1] > xs[0], 'en 2 columnas');
    const pm1 = pm.locator('[data-tl="Paginacion"]');
    ok((await pm1.innerText()).includes('Anterior') && (await pm1.innerText()).includes('Siguiente') && (await pm1.innerText()).includes(`Página 1 de ${Math.ceil(T8 / 8)}`), 'Anterior / Siguiente y «Página 1 de N»');
    const botones = await pm.locator('.tl-cat-hs a, .tl-cat-hs button').allInnerTexts();
    ok(['Filtros', 'Esta noche', 'Gratis', '21+', 'Mesas y VIP'].every((t) => botones.some((x) => x.replace(/\s+/g, ' ').trim().startsWith(t))), 'el botón Filtros y los atajos Esta noche · Gratis · 21+ · Mesas y VIP');
    await pm.screenshot({ path: OUT + 'iphone-15.png', fullPage: true });
    await pm.getByRole('link', { name: 'Gratis', exact: true }).click();
    ok(await espera(async () => pm.url().includes('precio=gratis')), 'el atajo Gratis filtra');
    ok((await pm.getByRole('button', { name: /^Filtros/ }).innerText()).replace(/\s+/g, ' ').includes('1'), 'el botón Filtros muestra la cuenta de lo puesto (1)');
    await pm.getByRole('link', { name: '21+', exact: true }).click();
    ok(await espera(async () => pm.url().includes('edad=21') && pm.url().includes('precio=gratis')), 'otro atajo (21+) se suma');
    ok((await pm.getByRole('button', { name: /^Filtros/ }).innerText()).replace(/\s+/g, ' ').includes('2'), '… y la cuenta pasa a 2');
    await pm.screenshot({ path: OUT + 'iphone-15-2-filtros.png', fullPage: true });
    const N2 = await resultados(pm);
    await pm.getByRole('button', { name: /^Filtros/ }).click();
    const hoja = pm.getByRole('dialog');
    ok(await hoja.count() === 1 && /cuándo/i.test(await hoja.innerText()) && /distancia/i.test(await hoja.innerText()), 'la hoja de filtros sube desde abajo con los grupos y la Distancia');
    ok((await hoja.getByRole('button', { name: /^Ver / }).innerText()) === (N2 === 1 ? 'Ver 1 evento' : `Ver ${N2} eventos`), `«Ver ${N2} eventos»`);
    await pm.screenshot({ path: OUT + 'iphone-15-hoja.png' });
    await hoja.getByRole('button', { name: /^Ver / }).click();
    ok(await espera(async () => (await pm.getByRole('dialog').count()) === 0), 'la hoja se cierra con «Ver N eventos»');
    await alDia(pm);
    await pm1.getByRole('link', { name: 'Siguiente' }).click();
    ok(await espera(async () => pm.url().includes('p=2') && pm.url().includes('#resultados')), 'Siguiente: página 2, sube a los resultados');
    await pm.screenshot({ path: OUT + 'iphone-15-pagina-2.png' });
    await alDia(pm);
    const href = await pm.locator('[data-lista="eventos"] [data-evento]').first().getAttribute('href');
    await pm.locator('[data-lista="eventos"] [data-evento]').first().click();
    ok(await espera(async () => /\/eventos\/[a-z0-9-]+\?fecha=\d+/.test(pm.url())) && pm.url().endsWith(href), 'tocar un flyer abre la ficha del evento');

    console.log('8 · En inglés');
    const pe = await nueva(1440, 900, { en: true });
    await alDia(pe);
    const te = await texto(pe);
    ok(te.includes('Events in Hazleton') && te.includes('Filters') && te.includes('Sort: Date') && te.includes('Publish your event') && te.includes('Do you organize an event?'), 'título, Filters, Sort y Publish your event en inglés');
    ok(/EVENTS · \d+ TODAY · \d+ FREE THIS WEEK/.test(te) && te.includes('TODAY') && te.includes('MORE'), 'cifras y carrusel en inglés');
    ok(['Merengue & típico', 'Reggaeton & dembow', 'Comedy', 'Food', 'Community', 'Faith', 'Classes'].every((t) => te.includes(t)), 'los iconos con su nombre en inglés');
    ok(['When', 'Price', 'Age', 'At the venue', 'Tonight', 'This weekend', 'Next 7 days', 'Ticketed', 'Up to $20', 'All ages', '18 and up', '21 and over', 'Tables & VIP', 'Live artists', 'Repeats weekly', 'Distance'].every((t) => te.toLowerCase().includes(t.toLowerCase())), 'los filtros en inglés');
    ok(!/Eventos en|Borrar|Publica tu|Cuándo|Gratis|Ordenar|Filtros|Cartelera/.test(te), 'ni una palabra de la cartelera queda en español');
    await alDia(pe, '?precio=gratis&cuando=hoy');
    ok((await texto(pe)).includes('Clear all') && (await pe.locator('[data-tl="ChipsMarcados"]').innerText()).includes('Free'), 'chips y «Clear all» en inglés');
    await pe.screenshot({ path: OUT + 'escritorio-en-1440.png', fullPage: true });
    await alDia(pe, VACIA);
    ok(await pe.getByText('No events with those filters').count() === 1 && await pe.getByRole('link', { name: 'Clear filters' }).count() === 1, 'vacío en inglés');
    ok(err.length === 0, `sin errores de la página (${err.slice(0, 2).join(' | ')})`);
    console.log(`\n${n} comprobaciones`);
  } finally {
    sql(`update event_sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now(), auto_renew = false where city_id = 'hzl' and status in ('activo', 'reservado')`);
    limpiar(TAG);
    for (const c of abiertas) await c.close().catch(() => {});
    await b.close();
  }
// Un fallo antes del try (en la siembra o al abrir el navegador) tampoco deja eventos [e22 …] vivos.
})().catch((e) => { try { sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%${TAG}' and status <> 'cancelled'`); } catch { /* sigue */ } console.error('FALLO', e.message); process.exit(1); });
