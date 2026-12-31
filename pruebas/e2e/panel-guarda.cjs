// 24 dic · «La prueba abre pero nunca guarda» (CIT-1): recorre las pantallas del panel que guardan y comprueba que guardan de verdad.
// En cada pantalla, por cada interruptor, opción y campo: lo cambia (el campo, vacío y con otro valor), toca «Guardar», recarga y compara. Después lo deja como estaba.
// Es ROJO:
//   1 · la app dice «Guardado» y al recargar no está lo que se cambió
//   2 · «Guardar» se deja tocar y el servidor lo rechaza por algo que la persona no tocó (CIT-1), salvo los avisos de NO_ES_FALLO
//   3 · vaciar un campo borra otro campo que la persona no tocó
// No es rojo: el botón apagado, un renglón vacío que se quita, y las opciones que solo filtran la lista.
// Precondiciones: base sembrada y app servida (pruebas/servir). Cambia y repone datos de los negocios de ejemplo: conviene correrla en una base propia.
// Uso:
//   node pruebas/e2e/panel-guarda.cjs            la CORTA, la que corre el CI: un negocio (CORTA_NEGOCIO) y las pantallas que más guardan (CORTA_PANTALLAS), unos 5 min
//   node pruebas/e2e/panel-guarda.cjs todos      el recorrido ENTERO: los siete negocios y todas sus pantallas, 15 a 20 min por negocio. Se corre aparte y antes de subir un cambio grande del panel
//   node pruebas/e2e/panel-guarda.cjs negocio …  todas las pantallas de esos negocios · RUTAS=<regex> para unas pantallas
// La corta mira menos pantallas; en cada una comprueba lo mismo. La salida termina diciendo qué se recorrió y qué no.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { sql, entrarComo, medios } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B;
// Uno por categoría, y los que tienen otra forma de trabajar (grúa, a domicilio). El dueño sale de la base; al que no tiene, se le pone uno mientras corre la prueba.
const NEGOCIOS = ['hermanos-diaz-multiservicios', 'plomeria-rodriguez', 'taller-hermanos-pena', 'gruas-el-primo', 'ramon-mecanico-a-domicilio', 'barberia-el-primo', 'sabor-dominicano'];
const CORTA_NEGOCIO = 'hermanos-diaz-multiservicios', CORTA_PANTALLAS = ['/pagina/hor', '/vendes/citas', '/vendes/servicios'];
const PRESTADO = '5705550222'; // el de plomeria-rodriguez
const dueno = (z) => sql(`select substr(u.phone, 3) from business_members m join users u on u.id = m.user_id where m.business_id = '${z}' and m.kind = 'owner' and m.status = 'active' order by m.sort limit 1`);
// Rechazos que la persona entiende porque hablan de lo que acaba de tocar.
const NO_ES_FALLO = /^(Ponle (tu )?precio|Pon (el|la) |Un servicio gratis no lleva)/;
const CONTROLES = '[role=switch],input:not([type=file]):not([type=search]),textarea,select,[aria-pressed],[role=button][style*="999px"][style*="min-height"]';

const rutas = (z) => {
  const cat = sql(`select category_id from businesses where id = '${z}'`), food = cat === 'NEG-FOOD';
  const filas = (q) => sql(q).split('\n').filter(Boolean);
  const items = filas(`select id from (select distinct on (module, coalesce(svc_kind, '')) id from items where business_id = '${z}' and removed_at is null order by module, coalesce(svc_kind, ''), id) x order by id limit 9`);
  const uno = food ? '/vendes/menu?det=item:' : `/vendes/servicios?det=${cat === 'NEG-BELL' ? 'svc' : 'of'}:`;
  return ['/pagina/about', '/pagina/hor', '/pagina/dir', '/pagina/conf', ...(food ? ['/vendes/pedidos', '/vendes/reservaciones', '/vendes/encargos', '/entrega'] : ['/vendes/servicios', '/vendes/citas', '/vendes/sillas', '/vendes/herramienta']), '/compa',
    ...items.map((x) => uno + x), ...filas(`select id from business_members where business_id = '${z}' and status = 'active' limit 1`).map((x) => `/pagina/equipo?det=stf:${x}`)];
};
// En el navegador: { clave: valor } de cada control a la vista; con `busca`, el control de esa clave.
const leer = ([sel, busca]) => {
  const o = {}, n = {};
  for (const e of document.querySelectorAll(sel)) {
    if (!e.getClientRects().length) continue;
    const t = (e.getAttribute('aria-label') || e.innerText || e.placeholder || '?').trim().replace(/\s+/g, ' ').slice(0, 60);
    const sw = e.getAttribute('role') === 'switch', ch = !sw && e.matches('[aria-pressed],[role=button]');
    if (!sw && !ch && (e.disabled || /buscar|search/i.test(t))) continue;
    let k = (sw ? 'SW ' : ch ? 'CH ' : 'IN ') + t; n[k] = (n[k] || 0) + 1; if (n[k] > 1) k += `#${n[k]}`;
    if (busca === k) return e;
    o[k] = sw ? e.getAttribute('aria-checked') : ch ? e.getAttribute('aria-pressed') || 'false' : e.value;
  }
  return busca ? null : o;
};
const foto = (p) => p.evaluate(leer, [CONTROLES, null]);
const control = async (p, k) => (await p.evaluateHandle(leer, [CONTROLES, k])).asElement();
const igual = (a, b) => (a ?? '').trim() === (b ?? '').trim();
const dif = (a, b) => Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]);
const aviso = (p) => p.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert],[aria-live]')].map((e) => e.innerText.trim()).filter(Boolean).join(' | ').slice(0, 600));
// Lo que la página mandó y el servidor aún no contestó: se espera a eso, no a un tiempo fijo.
const redes = new WeakMap();
const oye = (p) => { const r = { enCurso: 0, hubo: 0 }; redes.set(p, r); p.on('request', (x) => { if (x.method() === 'POST') { r.enCurso++; r.hubo++; } }); for (const e of ['requestfinished', 'requestfailed']) p.on(e, (x) => { if (x.method() === 'POST') r.enCurso--; }); };
const hasta = async (p, ms, f) => { for (const t = Date.now(); Date.now() - t < ms; await p.waitForTimeout(40)) if (await f()) return true; return false; };
const contesto = (p) => hasta(p, 12000, () => redes.get(p).enCurso <= 0);
async function guardar(p) {
  const b = p.getByRole('button', { name: /^Guardar/ }).locator('visible=true');
  if (!(await b.count())) return 'solo'; // se guarda al tocar, o no es algo que se guarde
  if (await b.last().isDisabled() || (await b.last().getAttribute('aria-disabled')) === 'true') return 'apagado';
  await b.last().click(); await p.waitForTimeout(1300); await contesto(p); await hasta(p, 3000, async () => !!(await aviso(p))); return 'tocado';
}
// Un precio que cambia diez veces o más pide un segundo «Sí, guardar». Se confirma solo si habla de UN cambio y, en un campo, si es el valor que tenía; si no, sigue siendo rojo.
// Y en la base: sin confirmar no se guardó nada, y al confirmar sí.
const enBase = (z) => sql(`select md5(coalesce((select string_agg((to_jsonb(i) - 'updated_at')::text, '|' order by i.id) from items i where i.business_id = '${z}'), '') || coalesce((select (to_jsonb(b) - 'updated_at' - 'updated_by')::text from booking_policies b where b.business_id = '${z}'), ''))`);
async function confirmar(p, z, era0, campo, de) {
  const av = await aviso(p), m = /El precio cambia diez veces o más \(([^|]*)\)\. Confírmalo/.exec(av);
  if (!m || m[1].split('→').length !== 2) return av;
  const era = /\$([\d,.]+) →/.exec(m[1]);
  if (campo && (!era || Number(era[1].replace(/,/g, '')) !== Number(de))) return av;
  const b = p.getByRole('button', { name: 'Sí, guardar', exact: true }).locator('visible=true');
  if (!(await b.count())) return `${av} (sin botón para confirmar)`;
  if (enBase(z) !== era0) return `${av} (y ya lo había guardado sin confirmar)`;
  await b.last().click(); await p.waitForTimeout(1300); await contesto(p); await hasta(p, 3000, async () => !!(await aviso(p))); return enBase(z) === era0 ? `se confirmó y en la base no cambió nada (${(await aviso(p)).replace(/Guardado|Listo/g, '…')})` : aviso(p);
}
// Cada aviso por separado; «Se lee $60» es la ayuda de un campo, no un rechazo.
const entendible = (av) => { const L = av.split(' | ').filter((x) => !/^Se lee /.test(x)); return L.length > 0 && L.every((x) => NO_ES_FALLO.test(x)); };

async function pantalla(p, z, u, fallos) {
  const url = `${B}/panel/${z}${u}`, ir = async () => { await p.goto(url); await p.waitForTimeout(650); };
  await ir(); if (p.url() !== url) return null; // no es una pantalla de este negocio
  if (/Sin acceso a esta área/.test(await p.innerText('body'))) { fallos.push(`${z}${u}: sin acceso, no se probó`); return 0; }
  let base = await foto(p), probados = 0;
  // Lo que se guarda al tocar se compara cuando el servidor ya contestó y la pantalla lo pintó (el aviso sale un poco antes que la marca).
  const red = redes.get(p);
  const poner = async (k, v) => { const h = await control(p, k); if (!h) return false; if (k.startsWith('IN ')) await h.fill(v); else await h.click(); await p.waitForTimeout(400); return true; };
  for (const k of Object.keys(base)) {
    const campo = k.startsWith('IN '), de = base[k];
    if (de === undefined || (k.startsWith('CH ') && de === 'true')) continue;
    for (const v of !campo ? [null] : !de ? [] : ['', /^\d+(\.\d+)?$/.test(de) ? String(Math.floor(Number(de)) + 5) : `${de} x`]) {
      const que = `${z}${u} · ${k.slice(3)}${campo ? (v ? ' (otro valor)' : ' (vacío)') : ''}`;
      await ir(); red.hubo = 0; if (!(await poner(k, v))) break;
      const mando = red.hubo > 0; let avT = ''; // el aviso se lee en cuanto sale: a los pocos segundos se borra
      if (mando) { if (!(await contesto(p))) fallos.push(`${que}: el servidor no contestó en 12 segundos`); await hasta(p, 2000, async () => !!(avT = await aviso(p))); await hasta(p, 1500, async () => (await foto(p))[k] !== de); }
      const antes = await foto(p), era0 = enBase(z), g = await guardar(p), av = await (g === 'tocado' ? confirmar(p, z, era0, campo, de) : avT || aviso(p));
      if (g === 'apagado') continue;
      if (g === 'solo') await p.waitForTimeout(900);
      await ir(); const re = await foto(p), cambio = dif(base, re), dijo = /Guardado|Listo/i.test(av);
      probados++;
      const quedo = !(k in re) || !(k in antes) || igual(re[k], antes[k]) || (campo && v && !igual(re[k], de));
      if (dijo && !quedo && !(campo && v === '' && re[k] !== de)) fallos.push(`${que}: dice «${av}» y al recargar sigue «${re[k]}»`);
      if (mando && g === 'solo' && dijo && !campo && !cambio.length && igual(antes[k], de)) fallos.push(`${que}: dice «${av}» y no cambió nada, ni ahí ni al recargar`);
      if (/sin botón para confirmar|guardado sin confirmar|en la base no cambió nada/.test(av)) fallos.push(`${que}: ${av}`);
      else if (g === 'tocado' && !dijo && !cambio.length && !entendible(av)) fallos.push(`${que}: no se puede guardar: «${av || 'sin aviso'}»`);
      if (campo && v === '') for (const x of cambio) if (x !== k && x.startsWith('IN ') && base[x] && re[x] === '' && x.replace(/#\d+$/, '') !== k.replace(/#\d+$/, '')) fallos.push(`${que}: también borra «${x.slice(3)}» (${base[x]})`);
      if (cambio.length) { // como estaba: el campo, su valor; la opción, la que estaba puesta; el interruptor, otro toque
        const otra = k.startsWith('CH ') && Object.keys(base).find((x) => x.startsWith('CH ') && base[x] === 'true' && re[x] === 'false');
        await poner(otra || k, de); const era1 = enBase(z); if (await guardar(p) === 'tocado') await confirmar(p, z, era1, false, null); await p.waitForTimeout(600); await contesto(p); await ir(); base = await foto(p);
      }
    }
  }
  return probados;
}

// Un negocio sin dueño en la semilla: se le pone el dueño prestado y se quita al terminar (también si la prueba falla).
function prestar(z) {
  sql(`update businesses set owner_user_id = (select id from users where phone = '+1${PRESTADO}') where id = '${z}' and owner_user_id is null`);
  sql(`insert into business_members (business_id, user_id, kind, display_name, phone, panel_access, status) select '${z}', id, 'owner', 'Prueba', phone, '{all}', 'active' from users where phone = '+1${PRESTADO}'`);
  return () => {
    sql(`update business_members set status = 'removed', removed_at = now() where business_id = '${z}' and display_name = 'Prueba' and phone = '+1${PRESTADO}'`);
    sql(`update businesses set owner_user_id = null where id = '${z}'`);
  };
}

(async () => {
  const args = process.argv.slice(2), corta = !args.length, todos = args.includes('todos'), negocios = corta ? [CORTA_NEGOCIO] : todos ? NEGOCIOS : args, si = [], no = [];
  const rx = process.env.RUTAS ? new RegExp(process.env.RUTAS) : null, fallos = []; let total = 0;
  const b = await chromium.launch();
  for (const z of negocios) {
    const suyo = dueno(z), total0 = total, quitar = suyo ? null : prestar(z);
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); c.setDefaultTimeout(12000);
    try {
      await medios(c); const p = await c.newPage(); oye(p); await entrarComo(p, suyo || PRESTADO);
      for (const u of rutas(z)) {
        if ((rx && !rx.test(u)) || (corta && !CORTA_PANTALLAS.includes(u))) { no.push(`${z}${u}`); continue; }
        const n0 = fallos.length, n = await pantalla(p, z, u, fallos); if (n === null) { no.push(`${z}${u} (no es de este negocio)`); continue; }
        si.push(`${z}${u}`);
        total += n; console.log(`  ${fallos.length > n0 ? '✗' : n ? '✓' : '·'} ${z}${u}: ${n ? `${n} cambios` : 'nada que cambiar'}`);
        for (const f of fallos.slice(n0)) console.log(`      ${f}`);
      }
      if (total === total0) fallos.push(`${z}: no se probó ningún cambio`);
    } finally { await c.close(); if (quitar) quitar(); }
  }
  await b.close();
  const fuera = NEGOCIOS.filter((z) => !negocios.includes(z)), entero = !rx && !fuera.length;
  if (corta) for (const u of CORTA_PANTALLAS) if (!si.includes(`${CORTA_NEGOCIO}${u}`)) fallos.push(`${CORTA_NEGOCIO}${u}: la corta la pide y no se recorrió`);
  console.log(`RECORRIDO ${entero ? 'ENTERO' : corta ? 'CORTO (el entero: panel-guarda.cjs todos)' : 'PARCIAL (el entero: panel-guarda.cjs todos)'}`);
  console.log(`  recorrido (${si.length}): ${si.join(' · ') || 'nada'}`);
  console.log(`  sin recorrer: ${[...no, ...fuera.map((z) => `${z} (el negocio entero)`)].join(' · ') || 'nada'}`);
  for (const f of fallos.filter((x) => /la corta la pide|no se probó ningún cambio/.test(x))) console.log(`      ${f}`);
  if (!total) { console.error('✗ no se probó ningún cambio: revisa la base y la app'); process.exit(1); }
  if (fallos.length) { console.error(`✗ ${fallos.length} fallos en ${total} cambios`); process.exit(1); }
  console.log(`✓ ${total} cambios guardados de verdad`);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
