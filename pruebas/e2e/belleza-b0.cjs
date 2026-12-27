// 23 dic (B-0, carril Servicios; plan docs/diseno/plan/belleza-completa.md) · Lo que Belleza prometía y no cumplía, sin tocar citas ni dinero:
//   1. El buscador: «me quiero tapar las canas» encuentra un salón, no un techador (0604).
//   2. El alta por la pantalla: «A comisión» se guarda; «Rentan su silla» no promete sillas con agenda y nace «Empleados» (la invitación con su cuenta llega en B-1).
//   3. El panel habla para cualquier oficio (sin «barberos» en un salón de uñas) y dice que la renta y el porcentaje se pagan por fuera.
//   4. El Super Admin ve cómo trabaja el negocio, su regla de citas, cada silla y la edad mínima de la subcategoría.
// Belleza se enciende solo durante la prueba y queda como estaba.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/belleza-b0.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, telLibre, medios, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (p, t, ms = 15000) => { const f = Date.now() + ms; while (Date.now() < f) { if ((await texto(p)).includes(t)) return true; await p.waitForTimeout(250); } return false; };

(async () => {
  const antes = sql(`select catalog_on from categories where id = 'NEG-BELL'`), br = await chromium.launch(), hechos = [];
  const nueva = async (tel, nombre) => { const c = await br.newContext(TEL); await medios(c); const p = await c.newPage(); p.setDefaultTimeout(20000); if (tel) await entrarComo(p, tel, { nombre, apellido: 'Prueba' }); return p; };
  try {
    sql(`update categories set catalog_on = true where id = 'NEG-BELL'`);
    // ── 1 · El buscador ──
    { const p = await nueva(); await p.goto(`${B}/buscar?q=${encodeURIComponent('me quiero tapar las canas')}`); ok(await espera(p, 'Relevancia'), 'la búsqueda responde');
      const t = await texto(p); ok(/Tinte y mechas/.test(t) && !/techo|parabrisas|papel ahumado/i.test(t), '«me quiero tapar las canas» trae salones: ni un techador ni un taller de cristales'); await p.context().close(); }
    // ── 2 y 3 · El alta y el panel ──
    for (const [resp, modelo, nombre] of [['A comisión', 'comm', 'Uñas Comisión'], ['Rentan su silla', 'emp', 'Uñas Sillas']]) {
      const tel = telLibre(), p = await nueva(tel, 'Rosa'), seguir = async () => { await p.getByText('Seguir', { exact: true }).last().click(); };
      await p.goto(B + '/publica'); await p.getByText('Belleza', { exact: true }).first().click(); await p.getByText('Uñas, manicura y pedicura', { exact: true }).click();
      await p.locator('input[placeholder^="Ej."]').first().fill(`${nombre} ${tel.slice(-4)}`); await p.waitForTimeout(500); await seguir();
      await p.getByText(resp, { exact: true }).click(); await p.getByText('Con cita o sin cita', { exact: true }).click(); await p.waitForTimeout(300); await seguir();
      await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor(); await p.locator('[data-screen-label^="ONB-NEG-D1"] [role=checkbox]').first().click(); await p.locator('button, span, div').filter({ hasText: /^Seguir · / }).last().click();
      await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor(); const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St'); await p.waitForTimeout(400); await seguir();
      await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']); await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2);
      ok(await espera(p, 'Tu equipo, cada persona con su horario') && !/sillas, cada una con su agenda/.test(await texto(p)), `${resp}: Pro ofrece el equipo con su horario y no sillas que no se crean`);
      await p.waitForTimeout(800); await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA').first().waitFor();
      const [id, m] = sql(`select b.id || '|' || b.svc_model from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`).split('|'); hechos.push(id);
      ok(m === modelo, `${resp}: el negocio nace «${modelo}»`);
      await p.goto(`${B}/panel/${id}/vendes/servicios`); ok(await espera(p, modelo === 'comm' ? 'A comisión' : 'Empleados'), 'el panel dice lo mismo');
      ok((await texto(p)).includes('Dijiste que rentan su silla') === (modelo === 'emp'), modelo === 'emp' ? 'y le dice al dueño por qué quedó como Empleados' : 'sin aviso de sillas');
      if (modelo === 'comm') ok((await texto(p)).includes('el pago lo haces tú'), 'el panel dice que el porcentaje lo paga el dueño por fuera');
      ok(!/barber/i.test(await texto(p)), 'en un salón de uñas nadie se llama barbero');
      // El alta los crea sin precio y ocultos: el dueño toca el que dice «PON EL PRECIO», escribe el precio y guarda: queda a la vista sin tener que buscar otro interruptor.
      const [it, nom, oc] = sql(`select id || '|' || (name->>'es') || '|' || sell from items where business_id = '${id}' and module = 'svc' and price_cents = 0 and not is_extra and removed_at is null order by id limit 1`).split('|');
      ok(oc === 'false', 'el servicio sugerido nace sin precio y oculto'); await p.getByText(nom, { exact: true }).first().click(); await p.getByText('Se ve en tu página').first().waitFor();
      await p.locator('input[inputmode="decimal"], input[inputmode="numeric"]').first().fill('35'); await p.waitForTimeout(300); await p.getByText('Guardar', { exact: true }).last().click();
      const f = Date.now() + 10000; let q = ''; while (Date.now() < f && q !== '3500|true') { q = sql(`select price_cents || '|' || sell from items where id = ${it}`); await p.waitForTimeout(250); }
      ok(q === '3500|true', `al ponerle precio queda a la vista (${q})`);
      if (modelo === 'emp') { // el aviso se va cuando el dueño lo da por visto
        await p.goto(`${B}/panel/${id}/vendes/servicios`); ok(await espera(p, 'Dijiste que rentan su silla'), 'el aviso sigue hasta que lo vea'); await p.getByText('Entendido', { exact: true }).first().click(); ok(await espera(p, 'sigues como «Empleados»'), 'y confirma cómo queda');
        await p.goto(`${B}/panel/${id}/vendes/servicios`); ok(await espera(p, 'Empleados') && !(await texto(p)).includes('Dijiste que rentan su silla'), 'con «Entendido», el aviso se va');
      }
      await p.context().close();
    }
    // ── 4 · El Super Admin ──
    { const p = await nueva('5705550199', 'Ana'); await p.goto(`${B}/admin/negocios/barberia-el-primo?tab=equipo`);
      ok(await espera(p, 'CÓMO TRABAJA · SOLO LECTURA') && await espera(p, 'Rentan silla'), 'el 360 dice cómo trabaja el negocio');
      const t = await texto(p); ok(/Silla 2 · Kelvin Rosario/.test(t) && /cancelar gratis hasta \d+ h antes/.test(t) && /min de tolerancia/.test(t), 'y la regla de citas y cada silla');
      await p.goto(`${B}/admin/negocios/${hechos[0]}?tab=equipo`); ok(await espera(p, 'A comisión') && !/Silla \d/.test(await texto(p)), 'sin sillas rentadas no lista sillas');
      await p.goto(`${B}/admin/catalogo?c=NEG-BELL&s=NEG-BELL-32`); ok(await espera(p, 'EDAD MÍNIMA') && await espera(p, '18 años'), 'tatuajes: la edad mínima a la vista');
      await p.goto(`${B}/admin/catalogo?c=NEG-BELL&s=NEG-BELL-14`); ok(await espera(p, 'QUIÉN ATIENDE') && !(await texto(p)).includes('EDAD MÍNIMA'), 'uñas: sin edad mínima no sale'); await p.context().close(); }
  } finally {
    sql(`update categories set catalog_on = ${antes === 't'} where id = 'NEG-BELL'`); for (const id of hechos) sql(`update businesses set status = 'hidden' where id = '${id}'`);
    await br.close();
  }
  console.log(`\n${n} comprobaciones: B-0 de Belleza`);
})().catch((e) => { console.error(e); process.exit(1); });
