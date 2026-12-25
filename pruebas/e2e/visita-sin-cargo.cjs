// 24 dic (HGR-40, sobre la decisión DS; dinero) · Una visita a $0 se dice igual en todas partes: «Gratis» solo si el negocio la marcó; si no, «Sin cargo de visita», con el depósito que de verdad se cobra.
//   (1) La frase, en los dos idiomas. (2) Hogar, con depósito de $50: la ficha, la hoja, la reserva, lo que se retiene, la cita y el panel. (3) Marcada «Gratis»: sin depósito y con esa palabra.
//   (4) Sin depósito del negocio: solo «Sin cargo de visita». (5) Al guardar un servicio: ni nuevo ni recién bajado queda en $0 sin su marca; lo que ya estaba se sigue editando; la visita y el presupuesto sí.
// Uso: node pruebas/e2e/visita-sin-cargo.cjs (base y app arriba). Escribe un ✓ por comprobación. Capturas (teléfono y computadora) en CAP_DIR.
const { chromium } = require('playwright'); const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs'); const { tarjeta } = require('../lib/negocio-nuevo.cjs'); const { cargar } = require('../lib/ts-servidor.cjs');
const { sql, ok, bien, accion, idDe, primero, deOp, B, ENT } = X;
const OUT = (process.env.CAP_DIR || ENT.rec('capturas')) + '/'; fs.mkdirSync(OUT, { recursive: true });
const TX = cargar('apps/web/lib/oficios-texto.ts'), limpio = (t) => t.replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();
const LARGO = 'Sin cargo de visita · depósito de $50, vuelve si no apruebas nada', LARGO_EN = 'No visit charge · $50 deposit, refunded if you approve nothing';

(async () => {
  console.log('1 · La frase');
  const z = (v, es) => TX.visitaCero(v, es);
  ok(z({ dep: 5000 }, true).largo === LARGO && z({ dep: 5000 }, false).largo === LARGO_EN, 'a $0 con depósito, en español y en inglés');
  ok(z({}, true).largo === 'Sin cargo de visita' && z({}, false).largo === 'No visit charge', 'a $0 sin depósito');
  ok(z({ gratis: true }, true).largo === 'Gratis' && z({ gratis: true }, false).largo === 'Free' && z({ gratis: true, dep: 5000 }, true).largo === LARGO, '«Gratis» solo marcada y sin depósito');
  ok(z({ siNo: 6000 }, true).largo === 'Gratis con el arreglo' && z({ siNo: 6000 }, false).largo === 'Free with the repair', 'el diagnóstico gratis con el arreglo lo sigue diciendo');
  ok(z({ siNo: 6000, dep: 5000 }, true).largo === 'Gratis con el arreglo · depósito de $50' && z({ siNo: 6000, dep: 5000 }, false).largo === 'Free with the repair · $50 deposit', 'y con depósito, lo dice');

  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'); tarjeta(Ana.tel);
    for (const w of [Ana, Dora]) {
      w.p.on('pageerror', (e) => errores.push(e.message)); await w.p.setViewportSize({ width: 390, height: 844 });
      w.pc = await (await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); await X.entrar(w.pc, w.tel);
    }
    const H = X.negocio('NEG-HOGAR', 'vschogar', Dora), A = X.negocio('NEG-AUTO', 'vscauto', Dora);
    sql(`update businesses set geo = ST_SetSRID(ST_MakePoint(-75.9775, 40.9584), 4326)::geography, service_radius_mi = 20 where id in ('${H.id}', '${A.id}')`);
    for (const n of [H, A]) sql(`insert into business_stats_cache (business_id, plan) values ('${n.id}', 'pro') on conflict (business_id) do nothing`);
    for (const n of [H, A]) sql(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ('${n.id}', true, 5000) on conflict (business_id) do update set auto_approve = true, deposit_cents = 5000`);
    const dir = primero(sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${Ana.id}', 'casa', '112 W Oak St', '18201', ST_SetSRID(ST_MakePoint(-75.9775, 40.9584), 4326)::geography, 'numero', 'hzl', true) returning id`));
    sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ('${Ana.id}', '${dir}', 'casa', 'dueno', true)`);
    const svc = (n, k, nom, gratis = false, cents = 0, attrs = {}) => primero(sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, svc_attrs, is_free) values ('${n.id}', 'svc', '{"es":"${nom}","en":"${nom}"}', ${cents}, '${k}', 60, true, '${JSON.stringify(attrs)}'::jsonb, ${gratis}) returning id`));
    const sin = svc(H, 'pres', 'Medir el piso VSC'), marcada = svc(H, 'pres', 'Medir el techo VSC', true);
    const lee = async (p, url, txt) => { await p.goto(B + url); await p.getByText(txt).filter({ visible: true }).first().waitFor({ timeout: 20000 }); await p.waitForTimeout(400); return limpio(await p.locator('body').innerText()); };
    const foto = async (w, url, txt, n) => { for (const [p, d] of [[w.p, 'telefono'], [w.pc, 'computadora']]) { await lee(p, url, txt); await p.getByText(txt).filter({ visible: true }).first().evaluate((x) => x.scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}sincargo-${n}-${d}.png` }); } };
    const RE = /sin cargo de visita/i;

    console.log('2 · Hogar, la visita a $0 y un depósito de $50');
    let t = await lee(Ana.p, `/n/${H.id}?tab=svc`, 'Medir el piso VSC');
    ok(/Medir el piso VSC.{0,260}depósito de \$50, vuelve si no apruebas nada/i.test(t) && RE.test(t), 'la ficha dice que no hay cargo y el depósito');
    ok(/Medir el techo VSC.{0,260}Gratis/i.test(t), 'y la marcada dice «Gratis»'); await foto(Ana, `/n/${H.id}?tab=svc`, 'Medir el piso VSC', 'ficha');
    t = await lee(Ana.p, `/n/${H.id}?tab=svc&of=${sin}`, LARGO); ok(t.includes(LARGO), `la hoja del servicio: «${LARGO}»`); await foto(Ana, `/n/${H.id}?tab=svc&of=${sin}`, LARGO, 'hoja');
    const reservar = async (id, n, con) => {
      const p = Ana.p; await p.goto(B + `/n/${H.id}/visita?s=${id}`); const barra = p.locator('[data-screen-label="Booking · barra"]'), bh = p.locator('[data-screen-label="APP-NEG-HOGAR-BOOKING · móvil"]'); await barra.waitFor();
      await barra.getByRole('button', { name: 'Continuar' }).click(); await bh.getByText('LLEGA ENTRE').waitFor();
      const fr = bh.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d (AM|PM)–\d+ (AM|PM)/ }).first(); await fr.waitFor(); await fr.click();
      await barra.getByRole('button', { name: 'Continuar' }).click(); await bh.getByText('CÓMO SE COBRA').waitFor(); const pago = limpio(await bh.innerText()) + ' ' + limpio(await barra.innerText());
      await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}sincargo-reserva-${n}-telefono.png`, fullPage: true });
      con(pago); await barra.getByRole('button', { name: /Enviar solicitud|Confirmar/ }).click(); await p.waitForURL(/\/cita\/C-\d+/, { timeout: 30000 });
      const num = p.url().split('/cita/')[1].split('?')[0]; return num;
    };
    const c1 = await reservar(sin, 'deposito', (x) => ok(x.includes(LARGO) && !/\bGratis\b/.test(x) && x.includes('$50'), 'la reserva lo dice antes de enviar, y en ningún lado «Gratis»'));
    const lib = sql(`select o.total_cents || '|' || o.deposit_cents || '|' || p.kind || '|' || coalesce(p.held_cents, p.amount_cents) from operations o join payments p on p.operation_id = o.id where o.number = '${c1}'`);
    ok(lib === '0|5000|deposit|5000', `lo que se dijo es lo que se cobra: $50 (${lib})`);
    t = await lee(Ana.p, `/cita/${c1}`, LARGO); ok(t.includes(LARGO) && !/La visita es gratis|TOTAL Gratis/.test(t), 'la cita dice lo mismo'); await foto(Ana, `/cita/${c1}`, LARGO, 'cita');
    t = await lee(Dora.p, `/panel/${H.id}/hoy?det=cita:${c1}`, LARGO); ok(t.includes(LARGO), 'y el negocio lee lo que leyó el cliente'); await foto(Dora, `/panel/${H.id}/hoy?det=cita:${c1}`, LARGO, 'panel');

    console.log('3 · Marcada «Gratis»');
    const c2 = await reservar(marcada, 'gratis', (x) => ok(/Gratis/.test(x) && !RE.test(x), 'la reserva dice «Gratis»'));
    ok(sql(`select total_cents || '|' || deposit_cents || '|' || (select count(*) from payments where operation_id = o.id) from operations o where number = '${c2}'`) === '0|0|0', 'y no se cobra nada, aunque el negocio pida depósito');
    ok(/La visita es gratis/.test(await lee(Ana.p, `/cita/${c2}`, 'La visita es gratis')), 'la cita también');

    console.log('4 · El negocio no pide depósito');
    sql(`update booking_policies set deposit_cents = 0 where business_id = '${H.id}'`);
    const c3 = await reservar(sin, 'sin-deposito', (x) => ok(RE.test(x) && !/vuelve si no apruebas/.test(x) && !/\bGratis\b/.test(x), '«Sin cargo de visita», sin hablar de un depósito que no hay'));
    t = await lee(Ana.p, `/cita/${c3}`, RE); ok(!/vuelve si no apruebas|La visita es gratis/.test(t) && sql(`select count(*) from payments where operation_id = ${deOp(c3)}`) === '0', 'y la cita igual, sin cobro');
    sql(`update booking_policies set deposit_cents = 5000 where business_id = '${H.id}'`);

    console.log('5 · Al guardar un servicio');
    await Dora.p.goto(B + `/panel/${A.id}/hoy`); const GU = idDe('oficioGuardar', 'acciones-oficios');
    const form = (nom, k, cents, o = {}) => ({ name: nom, en: '', desc: '', descEn: '', k, cents, dur: 60, a: {}, opts: [], sell: false, newSec: 'Trabajos', ...o });
    const guarda = (n, id, f) => accion(Dora.p, GU, [n.id, id, f]), dijo = (r) => r?.mensaje?.es ?? r?.msg?.es ?? JSON.stringify(r);
    let r = await guarda(A, 'new', form('Fijo VSC', 'fijo', 0)); ok(r?.ok === false && dijo(r) === 'Ponle precio o toca «Gratis».' && JSON.stringify(r).includes('Set a price or tap “Free”.'), `nuevo a $0 sin marcar: no se guarda («${dijo(r)}»)`);
    bien(await guarda(A, 'new', form('Fijo gratis VSC', 'fijo', 0, { gratis: true })), 'marcado «Gratis» sí'); ok(true, 'nuevo y marcado «Gratis»: se guarda');
    const con = svc(A, 'fijo', 'Con precio VSC', false, 4500), viejo = svc(A, 'fijo', 'Viejo VSC');
    r = await guarda(A, con, form('Con precio VSC', 'fijo', 0)); ok(r?.ok === false && dijo(r) === 'Ponle precio o toca «Gratis».' && sql(`select price_cents from items where id = ${con}`) === '4500', 'bajarlo a $0 sin marcar: tampoco, y su precio sigue');
    bien(await guarda(A, viejo, form('Viejo con otro nombre VSC', 'fijo', 0)), 'editar uno que ya estaba a $0'); ok(sql(`select name->>'es' from items where id = ${viejo}`) === 'Viejo con otro nombre VSC', 'uno que ya estaba a $0 se sigue editando');
    bien(await guarda(H, 'new', form('Visita VSC', 'visita', 0)), 'visita'); bien(await guarda(H, 'new', form('Presupuesto VSC', 'pres', 0)), 'presupuesto'); ok(true, 'la visita y el presupuesto a $0 se guardan');
    bien(await guarda(A, 'new', form('Diagnóstico VSC', 'diag', 0, { a: { alt: 6000 } })), 'diagnóstico'); ok(true, 'y el diagnóstico gratis con el arreglo');
    ok(!errores.length, 'sin errores en la pantalla ' + errores.join(' | ')); console.log('OK');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e.message ?? e); process.exit(1); });
