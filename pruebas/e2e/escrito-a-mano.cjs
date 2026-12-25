// 24 dic (IX · 1146) · Lo que un negocio escribe a mano se compara con el catálogo aprobado.
//   1 · la regla (escrito_a_mano): qué se retiene, qué solo se marca y qué no se toca; con la licencia que pide, sale;
//   2 · la función: lo que ocultó el equipo no se toca; renombrar suelta y cierra el caso; lo aprobado no se vuelve a preguntar; una fila de otro negocio no se mueve;
//   3 · en el teléfono, el alta: «Agregar otro» con algo que pide licencia se publica oculto, se le dice en «Lo que sigue» y recibe el aviso; lo normal sigue igual;
//   4 · el panel: el editor dice cómo seguir; al guardar dice que no sale todavía; con otro nombre vuelve a salir;
//   5 · Super Admin, en computadora: el caso, «No se muestra» con su motivo, «Mostrar», y la licencia verificada que lo suelta sola.
// Uso: node pruebas/e2e/escrito-a-mano.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const N = require('../lib/negocio-nuevo.cjs'), { hastaD1 } = require('../lib/alta-hasta-d1.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', CAP = process.env.PRUEBAS_CAPTURAS || '', sql = N.sql;
if (CAP) fs.mkdirSync(CAP, { recursive: true });
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓ ' + m); };
const D = cargar('apps/web/lib/db.ts'), db = D.db(), E = cargarApp('apps/web/lib/escrito-a-mano.ts', { 'apps/web/lib/db.ts': D });
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const ve = async (l, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const x = await vis(l); if (x) return x; await new Promise((r) => setTimeout(r, 200)); } return null; };
const clic = async (l) => { const x = await ve(l); if (!x) throw new Error('no visible: ' + l); return x.click(); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const errores = [];
const pagina = async (br, tel) => { const x = await br.newContext(tel ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: CAP ? 2 : 1 });
  await N.medios(x); const p = await x.newPage(); p.on('pageerror', (e) => errores.push(e.message.slice(0, 160))); return p; };
const foto = async (p, k, entera = true) => { if (CAP) { await p.waitForTimeout(600); await p.screenshot({ path: path.join(CAP, `${k}.png`), fullPage: entera }); } };

async function reglas() {
  console.log('1 · La regla');
  const c = await db.connect();
  try {
    await c.query('begin');
    const neg = async (cat, subs) => { const id = (await c.query(`select id from businesses where category_id = $1 and status = 'active' order by id limit 1`, [cat])).rows[0].id; await c.query(`update businesses set subcategory_ids = $2 where id = $1`, [id, subs]); await c.query(`update licenses set status = 'withdrawn' where business_id = $1`, [id]); return id; };
    const di = async (b, es, en = '', d = '') => { const r = (await c.query(`select grado, control from escrito_a_mano($1, $2, $3, $4)`, [b, es, en, d])).rows[0]; return r ? `${r.grado}:${r.control}` : ''; };
    const una = async (b, L) => { for (const [es, q, en, d] of L) { const r = await di(b, es, en, d); ok(r === q, `«${es}${en ? ' / ' + en : ''}» → ${q || 'sale igual'}${r === q ? '' : ` (dio «${r}»)`}`); } };
    const h = await neg('NEG-HOGAR', ['NEG-HOGAR-26', 'NEG-HOGAR-53']);
    await una(h, [['Destape de fregadero', 'duda:licencia'], ['DESTAPES  de Fregadero (copia)', 'duda:licencia'], ['Timbre con video', 'claro:permiso'], ['Poda de rosales', ''], ['Corte de césped', ''], ['Reparación de gotera', '']]);
    ok((await c.query(`select control_camino($1, (select id from service_templates where subcategory_id like 'NEG-HOGAR%' and name->>'es' = 'Destape de fregadero' limit 1)) as x`, [h])).rows[0].x === 'nada', 'donde no hay ninguna licencia que subir, no se le pide: sale y se marca');
    const be = await neg('NEG-BELL', ['NEG-BELL-25']); await una(be, [['Masaje relajante', 'duda:licencia']]);
    const fi = await neg('NEG-FIESTA', ['NEG-FIESTA-19']); await una(fi, [['Combo', 'duda:licencia'], ['Jumper', 'duda:licencia']]);
    const li = await neg('NEG-FOOD', ['NEG-FOOD-20']); await una(li, [['Copa de vino malbec', 'claro:permiso']]);
    const dv = await neg('NEG-PRO', ['NEG-PRO-20']); await una(dv, [['Declaración sencilla (W-2)', 'claro:licencia'], ['Primera cita', 'claro:licencia', 'Declaración sencilla (W-2)']]);
    const lic = (await c.query(`select l.key from license_kinds l where not l.alcohol and l.key not like 'seguro%' and l.key <> 'irs_501c3' order by l.key limit 1`)).rows[0].key, ci = (await c.query(`select city_id from businesses where id = $1`, [dv])).rows[0].city_id;
    await c.query(`insert into licenses (business_id, kind, title, status, city_id) values ($1, $2, '{"es":"Prueba","en":"Test"}', 'review', $3)`, [dv, lic, ci]);
    ok(await di(dv, 'Declaración sencilla (W-2)') === 'claro:licencia', 'una licencia sin verificar no lo suelta');
    await c.query(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = current_date + 200 where business_id = $1 and status = 'review'`, [dv]); ok(await di(dv, 'Declaración sencilla (W-2)') === '', 'verificada, sale');
    await c.query(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = current_date - 3 where business_id = $1 and status = 'valid'`, [dv]); ok(await di(dv, 'Declaración sencilla (W-2)') === 'claro:licencia', 'vencida, no');
    await c.query(`insert into licenses (business_id, kind, title, status, city_id) values ($1, 'seguro_general', '{"es":"Seguro","en":"Insurance"}', 'review', $2)`, [dv, ci]); await c.query(`update licenses set status = 'valid', checked_at = clock_timestamp() where business_id = $1 and kind = 'seguro_general'`, [dv]);
    ok(await di(dv, 'Declaración sencilla (W-2)') === 'claro:licencia', 'un seguro no es una licencia');
    // 0833 · El registro de contratista de PA es un registro: no suelta lo que pide licencia (ni en Hogar ni en ninguna).
    await c.query(`insert into licenses (business_id, kind, title, status, city_id) values ($1, 'pa_hic', '{"es":"Registro","en":"Registration"}', 'review', $2)`, [h, ci]); await c.query(`update licenses set status = 'valid', checked_at = clock_timestamp() where business_id = $1 and kind = 'pa_hic'`, [h]);
    ok(await di(h, 'Destape de fregadero') === 'duda:licencia', 'el registro de contratista no es una licencia');
    const p = await neg('NEG-PRO', ['NEG-PRO-03']);
    await una(p, [['Fianza estatal', 'claro:abogado'], ['Préstamo para tu negocio', 'duda:abogado'], ['Consulta', ''], ['Asesoría por hora', '']]);
    const f = await neg('NEG-FOOD', []); await una(f, [['Sancocho', ''], ['Fianza estatal', 'duda:abogado'], ['Préstamo para tu negocio', ''], ['Destape de fregadero', '']]);
    // Ningún nombre que el catálogo tiene en normal se retiene ni se marca, en ninguna categoría.
    await c.query('savepoint s1'); await c.query(`update businesses set subcategory_ids = '{}' where id = any($1)`, [[fi, li, be, h, await neg('NEG-SALUD', [])]]); // con su especialidad, un nombre controlado ahí sí cuenta
    const mal = (await c.query(`with neg as (select distinct on (category_id) id, category_id from businesses where status = 'active' order by category_id, id)
      select count(*)::int as n, count(r.grado)::int as mal, min(t.name->>'es') filter (where r.grado is not null) as ej from service_templates t join subcategories s on s.id = t.subcategory_id join neg n on n.category_id = s.category_id
        left join lateral escrito_a_mano(n.id, t.name->>'es', t.name->>'en') r on true where t.control = 'normal' and not 'licencia' = any(t.marks)`)).rows[0];
    ok(mal.n > 3000 && mal.mal === 0, `ninguno de los ${mal.n} artículos normales del catálogo se frena${mal.mal ? ` (${mal.mal}: ${mal.ej})` : ''}`);
    await c.query('rollback to savepoint s1');

    console.log('2 · La función');
    const nuevo = async (b, es) => (await c.query(`insert into items (business_id, module, name, descr, price_cents, sort) values ($1, 'svc', jsonb_build_object('es', $2::text, 'en', $2::text), '{"es":"","en":""}', 1000, 99) returning id::text`, [b, es])).rows[0].id;
    const est = async (i) => (await c.query(`select status || ':' || coalesce(hidden_reason, '') as e from items where id = $1`, [i])).rows[0].e, abiertos = async (i) => (await c.query(`select count(*)::int as n from queue_items where queue = 'mano' and subject_id = $1 and status = 'open'`, [i])).rows[0].n;
    const nombra = (i, es) => c.query(`update items set name = jsonb_build_object('es', $2::text, 'en', $2::text) where id = $1`, [i, es]);
    const i1 = await nuevo(p, 'Fianza estatal'), r1 = await E.revisarEscritos(c, p, [i1]);
    ok(r1.ocultos.length === 1 && /no sale todavía/.test(r1.aviso.es) && /not showing yet/.test(r1.aviso.en) && (await est(i1)).startsWith('hidden:') && await abiertos(i1) === 1, 'lo claro se oculta, abre su caso y trae qué decirle al dueño');
    await E.revisarEscritos(c, p, [i1]); ok(await abiertos(i1) === 1 && (await c.query(`select count(*)::int as n from item_text_reviews where item_id = $1`, [i1])).rows[0].n === 1, 'guardar otra vez lo mismo no abre otro caso');
    await nombra(i1, 'Copia de llaves de casa'); await E.revisarEscritos(c, p, [i1]); ok(await est(i1) === 'live:' && await abiertos(i1) === 0, 'con otro nombre vuelve a salir y el caso se cierra');
    await nombra(i1, 'Fianza estatal'); await E.revisarEscritos(c, h, [i1]); ok(await est(i1) === 'live:', 'pedido con otro negocio, no toca nada');
    await E.revisarEscritos(c, p, [i1]); await E.decidirEscrito(c, { negocio: p, item: i1, ok: true, motivo: 'Es otra cosa', staff: null }); ok(await est(i1) === 'live:', 'el equipo lo deja salir');
    const i2 = await nuevo(p, 'Fianza estatal'); await E.revisarEscritos(c, p, [i1, i2]); ok(await est(i1) === 'live:' && await est(i2) === 'live:', 'lo aprobado no se vuelve a preguntar en ese negocio');
    const i3 = await nuevo(p, 'Fianza'); await c.query(`update items set status = 'hidden', hidden_reason = 'Foto con teléfono' where id = $1`, [i3]); await nombra(i3, 'Poda de rosales'); await E.revisarEscritos(c, p, [i3]);
    ok(await est(i3) === 'hidden:Foto con teléfono', 'lo que ocultó el equipo no lo suelta un cambio de nombre');
    const i4 = await nuevo(f, 'Fianza estatal'), r4 = await E.revisarEscritos(c, f, [i4]); ok(!r4.aviso && await est(i4) === 'live:' && await abiertos(i4) === 1, 'lo dudoso sale igual y queda marcado para mirarlo');
    // Lo que marca el dueño no exime; lo aprobado vale para ese nombre en los dos idiomas; un «no» se recuerda aunque solo sea parecido.
    const texto = (es, en) => c.query(`insert into items (business_id, module, name, descr, price_cents, sort) values ($1, 'svc', jsonb_build_object('es', $2::text, 'en', $3::text), '{"es":"","en":""}', 1000, 99) returning id::text`, [p, es, en]).then((x) => x.rows[0].id);
    const i6 = await texto('Trámite especial', 'Fianza estatal'); await E.revisarEscritos(c, p, [i6]); ok((await est(i6)).startsWith('hidden:'), 'lo que solo se dice en el otro idioma también cuenta, aunque el equipo aprobara el nombre a secas');
    const i7 = await nuevo(p, 'Fianza estatal'); await c.query(`update item_text_reviews set estado = 'cambiada' where business_id = $1 and estado = 'ok'`, [p]); await c.query(`update items set restricted = 'receta' where id = $1`, [i7]); await E.revisarEscritos(c, p, [i7]); ok((await est(i7)).startsWith('hidden:'), 'la marca de DoorDash que pone el dueño no exime');
    await E.decidirEscrito(c, { negocio: f, item: i4, ok: false, motivo: 'No se puede ofrecer', staff: null }); const i8 = await nuevo(f, 'Fianza estatal'); await E.revisarEscritos(c, f, [i8]); ok((await est(i8)).startsWith('hidden:') && await abiertos(i8) === 1, 'lo que el equipo dijo que no, agregado otra vez, se guarda oculto');
    await E.revisarEscritos(c, f, [i8]); ok((await c.query(`select count(*)::int as n from item_text_reviews where item_id = $1`, [i8])).rows[0].n === 1, 'y guardarlo otra vez no abre otro caso');
    await c.query(`update items set name = jsonb_build_object('es', 'Fianza estatal', 'en', 'Something else') where id = $1`, [i8]); await c.query(`update items set status = 'live', hidden_reason = null where id = $1`, [i8]); await E.revisarEscritos(c, f, [i8]);
    ok((await est(i8)).startsWith('hidden:'), 'cambiarle solo el inglés no esquiva el «no»');
    await E.cerrarRevision(c, i6, 'ok', 'El equipo lo aprobó'); await E.cerrarRevision(c, i6, 'no', 'El equipo lo ocultó'); const i11 = await texto('Trámite especial', 'Fianza estatal'); await E.revisarEscritos(c, p, [i11]); ok((await est(i11)).startsWith('hidden:'), 'aprobado y después ocultado por el equipo: vale lo último');
    const fe = await neg('NEG-FIESTA', ['NEG-FIESTA-10']), i12 = await nuevo(fe, 'Operador de máquinas por hora'), r12 = await E.revisarEscritos(c, fe, [i12]); ok(!r12.aviso || !/Súbel/.test(r12.aviso.es), 'un permiso que «Tus licencias» no le acepta no se le pide');
    const i9 = await nuevo(h, 'Timbre con video'), r9 = await E.revisarEscritos(c, h, [i9]); ok(/No tienes que hacer nada/.test(r9.aviso.es) && !/Súbel/.test(r9.aviso.es), 'si no hay nada que subir, no se le manda a subirlo');
    const i10 = await nuevo(li, 'Copa de vino malbec'), r10 = await E.revisarEscritos(c, li, [i10]); ok(/Entrega › Alcohol/.test(r10.aviso.es), 'el vino manda a su licencia de licor');
  } finally { await c.query('rollback'); c.release(); }
}

(async () => {
  await reglas();
  const br = await chromium.launch(); let ad = null;
  try {
    console.log('3 · El alta');
    const tel = N.telLibre(), p = await pagina(br, true);
    await hastaD1(p, B, tel, 'Servicios Profesionales', ['Topografía'], `Mano ${tel.slice(-4)}`, [], { marca: true });
    const d = p.locator('[data-screen-label^="ONB-NEG-D1"]').first();
    for (const x of ['Plano topográfico', 'Copia de planos a color']) { await d.getByText('Agregar otro', { exact: true }).click(); await d.getByLabel('Nombre', { exact: true }).fill(x); await d.getByLabel('Precio', { exact: true }).last().fill('80'); await d.getByText('Agregar', { exact: true }).click(); }
    await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
    const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St'); await p.waitForTimeout(400);
    await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
    await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
    await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(800);
    await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA', { exact: true }).first().waitFor({ timeout: 20000 });
    const id = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`), de = (x, c) => sql(`select ${c} from items where business_id = '${id}' and name->>'es' = '${x}' and removed_at is null`);
    ok(de('Plano topográfico', 'status') === 'hidden' && de('Copia de planos a color', 'status') === 'live', 'lo que pide licencia nace oculto; lo normal, no');
    ok(!!(await ve(p.getByText('En revisión: «Plano topográfico»'))), '«Lo que sigue» se lo dice al publicar'); await foto(p, 'tel-1-lo-que-sigue');
    ok(await espera(() => sql(`select count(*) from notifications n join users u on u.id = n.user_id where u.phone = '+1${tel}' and n.tpl = 'biz_mano_espera'`) === '1'), 'le llega el aviso');

    console.log('4 · El panel');
    const it = de('Plano topográfico', 'id'), otro = de('Copia de planos a color', 'id');
    const editor = async (i) => { await p.goto(`${B}/panel/${id}/vendes/servicios?det=svc:${i}`); await p.getByText('NOMBRE Y DESCRIPCIÓN').first().waitFor({ timeout: 20000 });; await p.waitForTimeout(500); };
    await editor(it); ok(!!(await ve(p.getByText(/En revisión: no sale en tu página todavía\. Pide una licencia\. Súbela en Tu página › Licencias/))), 'el editor dice por qué y cómo seguir'); await foto(p, 'tel-2-editor');
    const nombra = async (i, t) => { await editor(i); const L = p.locator('input'); let q = null; for (let k = 0; k < await L.count(); k++) if (await L.nth(k).isVisible() && (await L.nth(k).inputValue()) === de2(i)) { q = L.nth(k); break; } if (!q) throw new Error('no está el campo del nombre'); await q.fill(t); await clic(p.getByRole('button', { name: 'Guardar' }).last()); };
    const de2 = (i) => sql(`select name->>'es' from items where id = ${i}`);
    await nombra(otro, 'Marcado de linderos para cerca'); ok(!!(await ve(p.getByText(/Guardado, pero no sale todavía\. Pide una licencia/))), 'al guardar dice que no sale todavía, no «ya se ve»'); await foto(p, 'tel-3-al-guardar', false);
    ok(await espera(() => de2(otro) === 'Marcado de linderos para cerca' && sql(`select status from items where id = ${otro}`) === 'hidden'), 'y queda oculto');
    await nombra(otro, 'Impresión de planos'); ok(await espera(() => sql(`select status from items where id = ${otro}`) === 'live') && sql(`select status || ':' || decision from queue_items where queue = 'mano' and subject_id = '${otro}'`) === 'decided:cambiada', 'con otro nombre sale y el caso se cierra solo');

    console.log('5 · Super Admin');
    ad = await pagina(br, false); await N.entrarComo(ad, '5705550199');
    const caso = () => sql(`select id from queue_items where queue = 'mano' and subject_id = '${it}' and status = 'open'`), abre = async () => { await ad.goto(`${B}/admin/colas?cola=mano&caso=${caso()}`); await ad.getByText('LO QUE ESCRIBIÓ').first().waitFor({ timeout: 20000 }); };
    await abre(); ok(!!(await ve(ad.getByText('Por verificar', { exact: true }))) && !!(await ve(ad.getByText(/Escrito a mano · Mano/).first())), 'el caso dice qué escribió, con qué coincide y sus licencias'); await foto(ad, 'admin-1-caso');
    await clic(ad.getByRole('button', { name: 'No se muestra' })); await (await ve(ad.getByRole('textbox').last())).fill('Pide una licencia que el negocio no ha mostrado.'); await clic(ad.getByRole('button', { name: /^(Confirmar|No se muestra|Guardar|Aplicar)$/ }).last());
    ok(await espera(() => sql(`select status || ':' || decision from queue_items where queue = 'mano' and subject_id = '${it}' order by id desc limit 1`) === 'decided:ocultar') && sql(`select hidden_reason from items where id = ${it}`) === 'Pide una licencia que el negocio no ha mostrado.', '«No se muestra» lo deja oculto con su motivo');
    ok(await espera(() => sql(`select count(*) from notifications n join users u on u.id = n.user_id where u.phone = '+1${tel}' and n.tpl = 'biz_mano_no'`) === '1'), 'el dueño recibe el porqué');
    // Otro igual, esta vez con su licencia: al verificarla en Colas › Licencias (la que declaró al publicar) sale solo.
    await nombra(otro, 'Marcado de linderos para cerca'); ok(await espera(() => sql(`select status from items where id = ${otro}`) === 'hidden'), 'otro que la pide, oculto');
    const L = sql(`select max(id) from licenses where business_id = '${id}'`); sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('lic', 'license', '${L}', '${id}', 'hzl') on conflict do nothing`);
    await ad.goto(`${B}/admin/colas?cola=lic&caso=${sql(`select id from queue_items where queue = 'lic' and subject_id = '${L}' and status = 'open'`)}`); 
    // 1235 · Sin fecha no hay «Verificada» a secas: se verifica con la del documento.
    await clic(ad.getByRole('button', { name: 'Verificada con vencimiento' })); await ad.getByPlaceholder('MM/DD/AAAA').pressSequentially(sql(`select to_char(now() + interval '300 days', 'MMDDYYYY')`)); await clic(ad.getByRole('button', { name: 'Verificar', exact: true }).last());
    ok(await espera(() => sql(`select status from licenses where id = ${L}`) === 'valid'), 'el equipo verifica la licencia');
    ok(sql(`select status from items where id = ${otro}`) === 'live' && sql(`select count(*) from queue_items where queue = 'mano' and subject_id = '${otro}' and status = 'open'`) === '0', 'y lo que la esperaba sale solo, con su caso cerrado');
    ok(sql(`select status from items where id = ${it}`) === 'hidden', 'lo que decidió una persona sigue como lo dejó');
    ok(!errores.length, 'sin errores en la pantalla' + (errores.length ? ': ' + errores.join(' | ') : ''));
    console.log(`escrito-a-mano: ${n} comprobaciones`);
  } catch (e) { console.log('✗ ' + String(e.message).split('\nCall log')[0]); process.exitCode = 1; if (CAP && ad) await foto(ad, 'roja-admin'); } finally { await br.close(); await db.end(); }
})().catch((e) => { console.log('✗ ' + e.message); process.exit(1); });
