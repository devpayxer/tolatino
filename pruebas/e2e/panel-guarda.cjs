// 24 dic · «La prueba abre pero nunca guarda» (CIT-1): recorre las pantallas del panel que guardan y comprueba que guardan de verdad.
// En cada pantalla, por cada interruptor, opción y campo: lo cambia (el campo, vacío y con otro valor), toca «Guardar», recarga y compara. Después lo deja como estaba.
// Es ROJO:
//   1 · la app dice «Guardado» y al recargar no está lo que se cambió
//   2 · «Guardar» se deja tocar y el servidor lo rechaza por algo que la persona no tocó (CIT-1), salvo los avisos de NO_ES_FALLO
//   3 · vaciar un campo borra otro campo que la persona no tocó
// No es rojo: el botón apagado, un renglón vacío que se quita, y las opciones que solo filtran la lista.
// Además: en cada pantalla toca botones y filas para abrir sus hojas (?det=; hasta 8 por pantalla y 2 por tipo) y las prueba igual; la hoja de
// alta solo se abre. Publica un cupón de seguidores, una novedad y una vacante, comprueba que están con lo escrito y las quita.
// COMPU=1: computadora (1280x900, sin toque). EN=1: la persona en inglés; no guarda nada y lista los textos que siguen en español.
// Precondiciones: base sembrada y app servida (pruebas/servir). Cambia y repone datos de los negocios de ejemplo: conviene correrla en una base propia.
// Uso: node pruebas/e2e/panel-guarda.cjs [negocio …] · RUTAS=<regex> para una sola pantalla · tarda unos 10 minutos por negocio (no está en pruebas/reparto.json).
const ENT = require('../lib/entorno.cjs');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { sql, entrarComo, medios } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, EN = process.env.EN === '1', COMPU = process.env.COMPU === '1';
// Uno por categoría, y los que tienen otra forma de trabajar (grúa, a domicilio). El dueño sale de la base; al que no tiene, se le pone uno mientras corre la prueba.
const NEGOCIOS = ['hermanos-diaz-multiservicios', 'plomeria-rodriguez', 'taller-hermanos-pena', 'gruas-el-primo', 'ramon-mecanico-a-domicilio', 'barberia-el-primo', 'sabor-dominicano'];
const PRESTADO = '5705550222'; // el de plomeria-rodriguez
const dueno = (z) => sql(`select substr(u.phone, 3) from business_members m join users u on u.id = m.user_id where m.business_id = '${z}' and m.kind = 'owner' and m.status = 'active' order by m.sort limit 1`);
// Rechazos que la persona entiende porque hablan de lo que acaba de tocar.
const NO_ES_FALLO = /^(Ponle (tu )?precio|Pon (el|la) |Un servicio gratis no lleva|Di desde qué precio|Elige cuál )/;
const CONTROLES = '[role=switch],input:not([type=file]):not([type=search]),textarea,select,[aria-pressed],[role=button][style*="999px"][style*="min-height"]';

const rutas = (z) => {
  const cat = sql(`select category_id from businesses where id = '${z}'`), food = cat === 'NEG-FOOD';
  const filas = (q) => sql(q).split('\n').filter(Boolean);
  const items = filas(`select id from (select distinct on (module, coalesce(svc_kind, '')) id from items where business_id = '${z}' and removed_at is null order by module, coalesce(svc_kind, ''), id) x order by id limit 9`);
  const uno = food ? '/vendes/menu?det=item:' : `/vendes/servicios?det=${cat === 'NEG-BELL' ? 'svc' : 'of'}:`;
  return ['/pagina/about', '/pagina/hor', '/pagina/dir', '/pagina/conf', '/pagina/nov', '/vendes/jobs', ...(food ? ['/vendes/menu', ...[['mcat', 'item_sections'], ['mgrp', 'option_groups']].flatMap(([d, t]) => filas(`select id from ${t} where business_id = '${z}' and removed_at is null order by id limit 2`).map((x) => `/vendes/menu?det=${d}:${x}`))] : []), ...(EN ? ['/pagina/nov?det=nov:new', '/vendes/jobs?det=vac:new'] : []), ...(food ? ['/vendes/pedidos', '/vendes/reservaciones', '/vendes/encargos', '/entrega'] : ['/vendes/servicios', '/vendes/citas', '/vendes/sillas', '/vendes/herramienta']), '/compa',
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
const aviso = (p) => p.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert],[aria-live]')].map((e) => e.innerText.trim()).filter(Boolean).join(' | ').slice(0, 200));
async function guardar(p) {
  const b = p.getByRole('button', { name: /^Guardar/ }).locator('visible=true');
  if (!(await b.count())) return 'solo'; // se guarda al tocar, o no es algo que se guarde
  if (await b.last().isDisabled() || (await b.last().getAttribute('aria-disabled')) === 'true') return 'apagado';
  await b.last().click(); await p.waitForTimeout(1300); return 'tocado';
}

async function pantalla(p, z, u, fallos) {
  const url = `${B}/panel/${z}${u}`, ir = async () => { await p.goto(url); await p.waitForTimeout(650); };
  await ir(); if (decodeURIComponent(p.url()) !== decodeURIComponent(url)) return null; // no es una pantalla de este negocio
  if (/Sin acceso a esta área/.test(await p.innerText('body'))) { fallos.push(`${z}${u}: sin acceso, no se probó`); return 0; }
  let base = await foto(p), probados = 0;
  const poner = async (k, v) => { const h = await control(p, k); if (!h) return false; if (k.startsWith('IN ')) await h.fill(v); else await h.click(); await p.waitForTimeout(400); return true; };
  for (const k of Object.keys(base)) {
    const campo = k.startsWith('IN '), de = base[k];
    if (de === undefined || (k.startsWith('CH ') && de === 'true')) continue;
    if (/^SW (Avisar a tus seguidores|Tell your followers)/.test(k)) continue; // no es algo que se guarde: manda el aviso una vez
    for (const v of !campo ? [null] : !de ? [] : ['', /^\d+(\.\d+)?$/.test(de) ? String(Math.floor(Number(de)) + 5) : `${de} x`]) {
      const que = `${z}${u} · ${k.slice(3)}${campo ? (v ? ' (otro valor)' : ' (vacío)') : ''}`;
      await ir(); if (!(await poner(k, v))) break;
      const antes = await foto(p), g = await guardar(p), av = await aviso(p);
      if (g === 'apagado') continue;
      if (g === 'solo') await p.waitForTimeout(900);
      await ir(); const re = await foto(p), cambio = dif(base, re), dijo = /Guardado|Listo|Publicad|Programad/i.test(av);
      probados++;
      const quedo = !(k in re) || !(k in antes) || igual(re[k], antes[k]) || (campo && v && !igual(re[k], de));
      if (dijo && !quedo && !(campo && v === '' && re[k] !== de)) fallos.push(`${que}: dice «${av}» y al recargar sigue «${re[k]}»`);
      if (g === 'tocado' && !dijo && !cambio.length && !NO_ES_FALLO.test(av)) fallos.push(`${que}: no se puede guardar: «${av || 'sin aviso'}»`);
      if (campo && v === '') for (const x of cambio) if (x !== k && x.startsWith('IN ') && base[x] && re[x] === '' && x.replace(/#\d+$/, '') !== k.replace(/#\d+$/, '')) fallos.push(`${que}: también borra «${x.slice(3)}» (${base[x]})`);
      if (cambio.length) { // como estaba: el campo, su valor; la opción, la que estaba puesta; el interruptor, otro toque
        const otra = k.startsWith('CH ') && Object.keys(base).find((x) => x.startsWith('CH ') && base[x] === 'true' && re[x] === 'false');
        await poner(otra || k, de); for (const x of cambio) if (x !== k && x.startsWith('IN ') && base[x]) await poner(x, base[x]); await guardar(p); await p.waitForTimeout(600); await ir(); base = await foto(p);
      }
    }
  }
  return probados;
}

// Las hojas: lo que al tocarlo pone ?det= en la dirección. No se toca lo que hace algo en vez de abrir (por su texto, si es corto: una fila larga sí).
const ABRE = 'button,[role=button],a[href*="det="]';
const HACE = /Guardar|Eliminar|Quitar|Borrar|Publicar|Cancelar|Aceptar|Rechazar|Devolver|Pausar|Parar|Terminar|Enviar|Cobrar|Salir|Cerrar por hoy|Reabrir|Entregado|Listo|Detener|Fijar|Desfijar|Encender|Apagar|Duplicar|Activar|Confirmar|Aprobar|Marcar|Subir|Descartar|Atrás|Avisos|\b(Save|Delete|Remove|Publish|Post|Cancel|Accept|Reject|Refund|Pause|Stop|End|Send|Charge|Log out|Sign out|Close for today|Reopen|Delivered|Done|Ready|Turn on|Turn off|Pin|Unpin|Duplicate|Confirm|Approve|Mark|Upload|Discard|Back|Alerts)\b/i;
const abre = ([sel, busca]) => {
  const n = {}, ks = [];
  for (const e of document.querySelectorAll(sel)) {
    if (!e.getClientRects().length || e.matches('[aria-pressed],[aria-disabled=true],:disabled')) continue;
    let k = (e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80); if (!k) continue;
    n[k] = (n[k] || 0) + 1; if (n[k] > 1) k += `#${n[k]}`;
    if (busca === k) return e;
    ks.push(k);
  }
  return busca ? null : ks;
};
async function hojas(p, z, u, vistas) {
  const raiz = `${B}/panel/${z}`, url = raiz + u, ir = async () => { await p.goto(url); await p.waitForTimeout(650); };
  const nuevas = [], tipos = {};
  await ir(); const aqui = p.url();
  for (const k of (await p.evaluate(abre, [ABRE, null])).filter((x) => x.length > 40 || !HACE.test(x)).slice(0, 60)) {
    if (nuevas.length >= 8) break;
    const h = (await p.evaluateHandle(abre, [ABRE, k])).asElement(); if (!h) continue;
    if (!(await h.click({ timeout: 2000 }).then(() => true, () => false))) { await ir(); continue; }
    await p.waitForTimeout(500);
    if (p.url() === aqui) { await ir(); continue; } // lo que abrió o filtró sin dirección no se queda puesto para el siguiente toque
    const v = decodeURIComponent(p.url()), det = v.startsWith(raiz + '/') ? new URL(v).searchParams.get('det') : null;
    if (det) {
      const suf = v.slice(raiz.length), t = det.split(':')[0];
      if (!vistas.has(suf) && (tipos[t] || 0) < 2) { vistas.add(suf); tipos[t] = (tipos[t] || 0) + 1; nuevas.push(suf); }
    }
    await ir();
  }
  return nuevas;
}
const esAlta = (u) => /det=.*\b(new|dup)\b/.test(u);

// Publicar de verdad: llena lo obligatorio, publica, recarga, compara con lo escrito (en la lista y en «Editar») y lo quita por la app.
const n4 = String(Date.now()).slice(-4);
const ALTAS = [
  { que: 'cupón para seguidores', ruta: '/pagina/nov', det: 'nov', chip: 'Cupón para seguidores', campos: [['TÍTULO', `Prueba cupón ${n4}`], ['CÓDIGO', `PG${n4}`], ['DESCUENTO', '3'], ['COMPRA MÍNIMA', '15'], ['CUÁNTOS USOS EN TOTAL', '20']], quitar: ['Quitar'], si_no: 'Terminar ahora' },
  { que: 'novedad «Hoy hay»', ruta: '/pagina/nov', det: 'nov', chip: 'Hoy hay', campos: [['TÍTULO', `Prueba de hoy ${n4}`], ['TEXTO · OPCIONAL', `Texto de la prueba ${n4}.`]], quitar: ['Quitar'], si_no: 'Terminar ahora' },
  { que: 'vacante', ruta: '/vendes/jobs', det: 'vac', campos: [['PUESTO', `Prueba puesto ${n4}`], ['POR HORA · DESDE', '15'], ['DESCRIPCIÓN · OPCIONAL', `Turno de prueba ${n4}.`]], quitar: ['Quitar', 'Sí, quitar vacante'], si_no: 'Ya la cubrí' },
];
async function crear(p, z, a, fallos) {
  const url = `${B}/panel/${z}${a.ruta}`, ir = async (q = '') => { await p.goto(url + q); await p.waitForTimeout(800); };
  const boton = (name) => p.getByRole('button', { name, exact: true }).locator('visible=true'), titulo = a.campos[0][1], que = `${z}${a.ruta} · ${a.que}`;
  const hay = async () => (await p.innerText('body')).includes(titulo);
  await ir(); if (!(await boton('Publicar').count())) { console.log(`  · ${que}: esta pantalla no deja publicar (sin botón)`); return 0; }
  await boton('Publicar').first().click(); await p.waitForTimeout(900);
  if (a.chip) await boton(a.chip).click();
  for (const [k, v] of a.campos) await p.getByLabel(k, { exact: true }).fill(v);
  await p.waitForTimeout(400);
  const pub = boton('Publicar').last(), motivo = async () => (await p.innerText('body')).split('\n').filter((x) => /falta|^Elige|^Quita |siempre vence/i.test(x)).join(' | ') || 'sin motivo';
  if (await pub.isDisabled() || (await pub.getAttribute('aria-disabled')) === 'true') { fallos.push(`${que}: todo lleno y «Publicar» apagado: «${await motivo()}»`); return 1; }
  await pub.click(); await p.waitForTimeout(1800); const av = await aviso(p);
  await ir(); if (!(await hay())) { fallos.push(/Publicad/i.test(av) ? `${que}: dice «${av}» y al recargar no está «${titulo}»` : `${que}: no deja publicar: «${av || await motivo()}»`); return 1; }
  await p.getByText(titulo).first().click(); await p.waitForTimeout(900);
  const id = (new URL(p.url()).searchParams.get('det') || '').split(':')[1];
  if (!id) { fallos.push(`${que}: está en la lista y no abre su hoja`); return 1; }
  await ir(`?det=${a.det}:edit:${id}`);
  for (const [k, v] of a.campos) { const re = await p.getByLabel(k, { exact: true }).inputValue().catch(() => '(no está el campo)'); if (!igual(re, v)) fallos.push(`${que}: en «${k}» se escribió «${v}» y quedó «${re}»`); }
  await ir(`?det=${a.det}:${id}`);
  for (const q of a.quitar) { await boton(q).last().click().catch(() => {}); await p.waitForTimeout(700); }
  await p.waitForTimeout(800); await ir();
  if (await hay()) { // no se pudo quitar: se deja terminada
    await ir(`?det=${a.det}:${id}`); const fin = await boton(a.si_no).last().click({ timeout: 4000 }).then(() => true, () => false); await p.waitForTimeout(1300);
    fallos.push(`${que}: se publicó y «Quitar» no la quita${fin ? ' (quedó terminada)' : ' ni se puede terminar'}`);
  }
  return 1;
}

// EN=1: textos en español a la vista (y en lo que dicen campos y botones sin texto), sin lo que escribió el negocio (todo texto de sus filas en la base).
const ES = /(?<!\p{L})(Guardar|Agregar|Cerrar|Cerrado|Abierto|Precio|Pedidos?|Quitar|Editar|Publicar|Cancelar|Todos|Días|Horario|Nuev[oa]|Clientes?|Enviar|Ver|Más|Hoy)(?!\p{L})|ción(?!\p{L})|ciones(?!\p{L})|¿/iu;
function suyo(z) {
  const psql = (q) => execFileSync('docker', ['exec', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-At', '-c', q], { maxBuffer: 1 << 27 }).toString().split('\n').filter(Boolean);
  const tablas = psql(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'business_id' and t.table_type = 'BASE TABLE'`);
  const filas = psql([`select to_jsonb(t)::text from businesses t where id = '${z}'`, `(select to_jsonb(t)::text from users t limit 500)`, `(select to_jsonb(t)::text from compa_messages t limit 2000)`, ...tablas.map((x) => `(select to_jsonb(t)::text from "${x}" t where business_id::text = '${z}' limit 300)`)].join(' union all '));
  const v = new Set(), mete = (x) => { if (typeof x === 'string') v.add(x.trim().replace(/\s+/g, ' ').toLowerCase()); else if (x && typeof x === 'object') Object.values(x).forEach(mete); };
  filas.forEach((f) => mete(JSON.parse(f)));
  const todo = [...v].join('\n'), dentro = [...v].filter((x) => x.length >= 6 && x.includes(' ') && ES.test(x)).sort((a, b) => b.length - a.length);
  return (s) => { let t = s.toLowerCase().replace(/^\+ /, ''); if (v.has(t) || (t.length >= 12 && todo.includes(t))) return true; for (const x of dentro) t = t.split(x).join(' '); return !ES.test(t); };
}
async function enEspanol(p, z, u, propio, ya, fallos) {
  const url = `${B}/panel/${z}${u}`; await p.goto(url); await p.waitForTimeout(800);
  if (decodeURIComponent(p.url()) !== decodeURIComponent(url)) return null;
  const textos = await p.evaluate(() => [...document.body.innerText.split('\n'), ...[...document.querySelectorAll('[placeholder],[aria-label]')].filter((e) => e.getClientRects().length).flatMap((e) => [e.getAttribute('placeholder'), e.getAttribute('aria-label')])]);
  for (const s of textos.flatMap((x) => (x || '').split(' · ')).map((x) => x.trim().replace(/\s+/g, ' '))) if (ES.test(s) && !ya.has(s.toLowerCase()) && !propio(s)) { ya.add(s.toLowerCase()); fallos.push(`${z}${u}: en español: «${s}»`); }
  return 0;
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
  const pedidos = process.argv.slice(2), rx = process.env.RUTAS ? new RegExp(process.env.RUTAS) : null, fallos = []; let total = 0, vistos = 0;
  const b = await chromium.launch();
  for (const z of pedidos.length ? pedidos : NEGOCIOS) {
    const del = dueno(z), total0 = total, vistos0 = vistos, quitar = del ? null : prestar(z);
    const c = await b.newContext(COMPU ? { viewport: { width: 1280, height: 900 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); c.setDefaultTimeout(12000);
    try {
      await medios(c); if (EN) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      const p = await c.newPage(); await entrarComo(p, del || PRESTADO);
      const propio = EN ? suyo(z) : null, ya = new Set(), base = rutas(z), vistas = new Set(base), cuenta = { pantallas: 0, hojas: 0, altas: 0 };
      const probar = async (u, hoja) => {
        const n0 = fallos.length, alta = !EN && esAlta(u);
        const n = EN ? await enEspanol(p, z, u, propio, ya, fallos) : alta ? 0 : await pantalla(p, z, u, fallos); if (n === null) return false;
        total += n; vistos++; cuenta[hoja ? 'hojas' : 'pantallas']++;
        console.log(`  ${fallos.length > n0 ? '✗' : n || EN ? '✓' : '·'} ${z}${u}: ${EN ? 'leída' : alta ? 'hoja de alta: solo se abre' : n ? `${n} cambios` : 'nada que cambiar'}`);
        for (const f of fallos.slice(n0)) console.log(`      ${f}`);
        return true;
      };
      // Una pantalla o un alta que se rompe es un rojo y sigue con lo demás.
      const sin = async (u, f) => { try { await f(); } catch (e) { fallos.push(`${z}${u}: la prueba no pudo: ${e.message.split('\n')[0]}`); console.log(`  ✗ ${fallos.at(-1)}`); } };
      for (const u of base) {
        if (rx && !rx.test(u)) continue;
        await sin(u, async () => { if (await probar(u, false) && !esAlta(u)) for (const h of await hojas(p, z, u, vistas)) await sin(h, () => probar(h, true)); });
      }
      if (!EN) for (const a of ALTAS) {
        if (rx && !rx.test(a.ruta)) continue;
        const n0 = fallos.length;
        await sin(a.ruta, async () => { const n = await crear(p, z, a, fallos); total += n; cuenta.altas += n; if (n) { console.log(`  ${fallos.length > n0 ? '✗' : '✓'} ${z}${a.ruta}: publicar ${a.que}`); for (const f of fallos.slice(n0)) console.log(`      ${f}`); } });
      }
      console.log(`  = ${z}: ${cuenta.pantallas} pantallas, ${cuenta.hojas} hojas, ${total - total0} cambios (${cuenta.altas} de publicar)`);
      if (EN ? vistos === vistos0 : total === total0) fallos.push(`${z}: no se probó nada`);
    } finally { await c.close(); if (quitar) quitar(); }
  }
  await b.close();
  if (EN ? !vistos : !total) { console.error('✗ no se probó nada: revisa la base y la app'); process.exit(1); }
  if (fallos.length) { console.error(`✗ ${fallos.length} fallos en ${EN ? `${vistos} pantallas y hojas` : `${total} cambios`}`); process.exit(1); }
  console.log(EN ? `✓ ${vistos} pantallas y hojas sin español` : `✓ ${total} cambios guardados de verdad`);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
