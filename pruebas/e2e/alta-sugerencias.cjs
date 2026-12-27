// 23 dic (alta, VI) · El alta no sugiere lo que el catálogo de esa categoría retiene (abogado, licencia o permiso sin comprobar), aunque su catálogo siga apagado.
//   (1) La regla de publicar(): una pantalla que mande marcado algo retenido no lo publica. (2) Por la pantalla real: quien ayuda con documentos de inmigración, el notario, el
//   abogado, los seguros, la consejería, el masaje, la funeraria y la guardería no ven lo retenido, se les dice y no se quedan detenidos; lo normal sigue saliendo. Un alta entera
//   sin nada que marcar se publica sin artículos. (3) El equipo levanta el control de un artículo y la siguiente alta ya lo sugiere: se lee en vivo.
// Uso: node pruebas/e2e/alta-sugerencias.cjs [CASO,…]. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const N = require('../lib/negocio-nuevo.cjs'), { hastaD1 } = require('../lib/alta-hasta-d1.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', CAP = process.env.PRUEBAS_CAPTURAS || '', sql = N.sql;
if (CAP) fs.mkdirSync(CAP, { recursive: true });
const D1 = '[data-screen-label^="ONB-NEG-D1"]', E1 = '[data-screen-label^="ONB-NEG-E1"]', MIGRA = [/I-90/, /N-400/, /I-765/, /I-130/, /inmigración/i, /corte/i];
const CASOS = {
  DOCS: { cat: 'Servicios Profesionales', sub: 'Ayuda con documentos de inmigración', no: MIGRA, vacia: true, publica: true },
  NOTARIO: { cat: 'Servicios Profesionales', sub: 'Notario público', no: [...MIGRA, /Impuestos/], vacia: true },
  ABOGADO: { cat: 'Servicios Profesionales', sub: 'Abogado de inmigración', no: MIGRA, vacia: true },
  CONTADOR: { cat: 'Servicios Profesionales', sub: 'Preparación de impuestos', si: ['Consulta'], no: [/ITIN/, /Impuestos/] },
  SEGUROS: { cat: 'Servicios Profesionales', sub: 'Seguros de auto', no: [/Seguro/], vacia: true },
  CONSEJERIA: { cat: 'Doctores y Medicina', sub: 'Psicología y consejería', si: ['Sesión'], no: [/por video/] },
  MASAJE: { cat: 'Belleza y Salud', sub: 'Masajes', si: ['Facial profundo'], no: [/Masaje relajante/, /Microblading/] },
  FUNERARIA: { cat: 'Iglesias y Religión', sub: 'Funeraria', si: ['Novenario'], no: [/funerario/i, /Cremación/, /Repatriación/, /Velatorio/] },
  PLOMERO: { cat: 'Servicios del Hogar', sub: 'Plomería', no: [/Mano de obra/, /calentador/] },
  JARDIN: { cat: 'Servicios del Hogar', sub: 'Corte de césped', si: ['Corte de césped'], no: [/tomacorriente/, /calentador/], aviso: null },
  RESTAURANTE: { cat: 'Comida y Bebidas', sub: 'Dominicana', si: ['Sancocho'], no: [], aviso: false }, // el permiso es de quien cocina en casa, no del plato
  GUARDERIA: { cat: 'Niños', sub: 'Guardería', si: ['Campamento de verano'], no: [/Tiempo completo/, /Infantes/, /Por día/] },
};
const ok = (c, m) => { if (!c) throw new Error(m); };

/* Los nombres que se ven en la lista del paso 3. */
async function abre(br, x, nombre, ancho = 393) {
  const tel = N.telLibre(), ctx = await br.newContext(ancho < 900 ? { viewport: { width: ancho, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true } : { viewport: { width: ancho, height: 900 }, deviceScaleFactor: CAP ? 2 : 1 });
  await N.medios(ctx); const p = await ctx.newPage();
  await hastaD1(p, B, tel, x.cat, [x.sub], `${nombre} ${tel.slice(-4)}`, [], { marca: false });
  const d = p.locator(D1).first(), filas = (await d.locator('[role=checkbox]').allInnerTexts()).map((t) => t.split('\n')[0].trim());
  return { ctx, p, d, filas, tel };
}
async function una(br, k) {
  const x = CASOS[k]; let a;
  try {
    a = await abre(br, x, `Sugiere ${k}`);
    const { p, d, filas, tel } = a;
    if (CAP) await p.screenshot({ path: path.join(CAP, `${k.toLowerCase()}.png`), fullPage: true });
    for (const re of x.no) ok(!filas.some((f) => re.test(f)), `sugiere ${re}: ${filas.join(' · ')}`);
    for (const s of x.si ?? []) ok(filas.includes(s), `ya no sugiere «${s}»: ${filas.join(' · ')}`);
    ok(!x.vacia || !filas.length, `no debía sugerir nada: ${filas.join(' · ')}`);
    // COM-37 · Con la lista vacía no se habla de «esta lista»: se dice que no hay sugerencias y que lo retenido se agrega después.
    const dice = (x.vacia ? /todavía no tenemos sugerencias\. Lo que pide licencia, permiso o revisión legal se agrega después/ : /Lo que pide licencia, permiso o revisión legal no sale en esta lista/).test(await d.innerText());
    if (x.aviso !== null) ok(dice === (x.aviso !== false), dice ? 'dice que falta algo y no falta nada' : 'no dice por qué falta algo en la lista');
    if (x.aviso === undefined) { // sin marcar nada no se queda detenido
      await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click(); await p.locator(E1).first().waitFor({ timeout: 20000 });
      if (x.publica) {
        const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St'); await p.waitForTimeout(400);
        await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
        await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
        await p.locator('[aria-label="Quitar foto"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(800);
        await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA', { exact: true }).first().waitFor({ timeout: 20000 });
        const n = sql(`select count(i.id) from businesses b join users u on u.id = b.owner_user_id left join items i on i.business_id = b.id where u.phone = '+1${tel}'`);
        ok(n === '0', `publicó ${n} artículos y no marcó ninguno`);
      }
    }
    console.log(`  ✓ ${k}: ${filas.length} sugerencias, ninguna retenida`); return true;
  } catch (e) { console.log(`  ✗ ${k}: ${String(e.message).slice(0, 700)}`); if (CAP && a) await a.p.screenshot({ path: path.join(CAP, k + '-roja.png') }).catch(() => {}); return false; } finally { await a?.ctx.close(); }
}
/* publicar() mira lo mismo: con el control del servidor, lo que la pantalla mande marcado y esté retenido no cuenta. */
function regla() {
  const L = cargarApp('apps/web/app/(app)/publica/logica.ts'), nn = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const sel = Object.fromEntries(['inm:0', 'inm:1', 'inm:2', 'inm:3', 'inm:4', 'inm:5'].map((k) => [k, { on: true, p: 400 }]));
  const sub = 'Trámites de consulado y pasaporte', control = { subs: { [nn(sub)]: 'NEG-PRO-03' }, enteras: ['NEG-PRO-02'], sug: Object.fromEntries(['Consulta de inmigración', 'Renovación de residencia (I-90)', 'Ciudadanía (N-400)', 'Permiso de trabajo (I-765)', 'Petición familiar (I-130)', 'Defensa en corte'].map((n) => [n, [['NEG-PRO-01'], []]])) };
  const d = { ...L.D0(), cat: 'NEG-PRO', subs: [sub], sel, control }, bien = !L.items(d).length && L.ok('D1', d) && L.items({ ...d, control: { ...control, sug: {} } }).length === 6;
  console.log(`  ${bien ? '✓' : '✗'} publicar(): lo retenido que mande la pantalla no se publica`); return bien;
}
/* En vivo: el equipo levanta el control y la siguiente alta ya lo sugiere. */
async function vivo(br) {
  const de = `from subcategories s where s.id = t.subcategory_id and s.category_id = 'NEG-BELL' and t.key = 'masaje_relajante' and t.subcategory_id <> 'NEG-BELL-40'`;
  const antes = sql(`select string_agg(t.id::text, ',') from service_templates t, subcategories s where s.id = t.subcategory_id and s.category_id = 'NEG-BELL' and t.key = 'masaje_relajante' and 'licencia' = any(t.marks)`);
  let a;
  try {
    ok(antes, 'la semilla no trae el masaje relajante con su marca de licencia');
    sql(`update service_templates t set marks = array_remove(t.marks, 'licencia') ${de}`);
    a = await abre(br, CASOS.MASAJE, 'Sugiere vivo', 1280);
    if (CAP) await a.p.screenshot({ path: path.join(CAP, 'masaje-escritorio.png') });
    ok(a.filas.includes('Masaje relajante'), 'el equipo levantó el control y el alta no se enteró'); console.log('  ✓ el control se lee en vivo'); return true;
  } catch (e) { console.log(`  ✗ en vivo: ${String(e.message).split('\nCall log')[0]}`); return false; }
  finally { if (antes) sql(`update service_templates set marks = array_append(marks, 'licencia') where id in (${antes}) and not 'licencia' = any(marks)`); await a?.ctx.close(); }
}
(async () => {
  const L = (process.argv[2] || Object.keys(CASOS).join(',')).split(',').filter((k) => CASOS[k]), br = await chromium.launch(); let bien = regla() ? 1 : 0, i = 0;
  await Promise.all([0, 1, 2].map(async () => { while (i < L.length) { const k = L[i++]; if (await una(br, k)) bien++; } }));
  if (await vivo(br)) bien++; // al final: cambia el catálogo mientras corre
  await br.close(); console.log(`alta-sugerencias: ${bien}/${L.length + 2}`); process.exit(bien === L.length + 2 ? 0 : 1);
})();
