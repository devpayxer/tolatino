// 24 dic (HGR-14, dinero) · La cuenta de una cita es una: lo cobrado en la app, lo devuelto y lo que queda por pagar en persona. Con el servidor y las pantallas reales, en Auto, Hogar y Belleza,
//   sobre un total de $186 y un depósito de $50: (1) sin devolución; (2) $20 devueltos antes de terminar; (3) $20 devueltos después; (4) sin depósito; (5) devuelto entero antes de terminar;
//   (6) con lo aprobado pagado con tarjeta en la app. En cada uno el cliente y el negocio leen el mismo número y la misma frase, y lo que decía abierta es lo que queda al cerrar (cita_en_persona).
// Uso: node pruebas/e2e/cita-cuenta.cjs (base y app arriba). Escribe un ✓ por comprobación. Capturas (teléfono y computadora) en CAP_DIR.
const { chromium } = require('playwright'); const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs'); const { tarjeta } = require('../lib/negocio-nuevo.cjs'); const { cargar } = require('../lib/ts-servidor.cjs');
const { sql, ok, bien, accion, idDe, deOp, B, ENT } = X;
const OUT = (process.env.CAP_DIR || ENT.rec('capturas')) + '/'; fs.mkdirSync(OUT, { recursive: true });
const CU = cargar('apps/web/lib/cita-cuenta.ts', { '@/lib/estados': cargar('apps/web/lib/estados.ts') });
const limpio = (t) => t.replace(/\s+/g, ' ').trim(), usd = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
const persona = (num) => sql(`select coalesce(cita_en_persona(id)::text, 'abierta') from operations where number = '${num}'`);
const devolver = (num, c) => sql(`update payments set refunded_cents = ${c}, status = '${c >= 5000 ? 'refunded' : 'partially_refunded'}' where kind = 'deposit' and operation_id = ${deOp(num)}`);
const L = (cents) => ({ urg: 'soon', t: 'Trabajo CC', why: 'Lo pide la revisión.', piezas: [{ n: 'Pieza', cents }], horas: 0, foto: null }); // más 6 % de la pieza
const linea = (num) => sql(`select l.id from estimate_lines l join estimates e on e.id = l.estimate_id where l.operation_id = ${deOp(num)} and e.status <> 'superseded' order by l.id desc limit 1`);

(async () => {
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), pm = tarjeta(Ana.tel);
    for (const w of [Ana, Dora]) {
      w.p.on('pageerror', (e) => errores.push(e.message)); await w.p.setViewportSize({ width: 390, height: 844 });
      w.pc = await (await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); await X.entrar(w.pc, w.tel);
    }
    const N = { auto: X.negocio('NEG-AUTO', 'ccauto', Dora), hogar: X.negocio('NEG-HOGAR', 'cchogar', Dora), '': X.negocio('NEG-BELL', 'ccbelleza', Dora) };
    for (const n of Object.values(N)) sql(`insert into delivery_settings (business_id, pay_card) values ('${n.id}', true) on conflict (business_id) do update set pay_card = true`);
    const S = Object.fromEntries(Object.entries(N).map(([k, n]) => [k, X.servicio(n.id, k ? 'fijo' : null, 18600)])), G = X.servicio(N.auto.id, 'cotiza', 0);
    const PASO = idDe('citaResponder', 'acciones-citas'), MANDAR = idDe('estimadoMandar', 'acciones-estimado'), DECIDIR = idDe('estimadoDecidir', 'cita/[num]/acciones');
    await Ana.p.goto(B + '/'); await Dora.p.goto(B + `/panel/${N.auto.id}/hoy`);
    const nueva = (k, o = {}) => X.cita(N[k].id, Ana, k, -60, { total: 18600, paso: k ? 'work' : 'live', svc: S[k], ...o, det: { ...(k ? { k: 'fijo' } : {}), ...(o.det ?? {}) } });
    const cerrar = async (k, num) => { for (const p of k ? ['listo', 'entregado'] : ['terminada']) bien(await accion(Dora.p, PASO, [N[k].id, num, p, null, null]), p); };
    const ruta = (k, num, quien) => (quien === Ana ? `/cita/${num}` : `/panel/${N[k].id}/hoy?det=cita:${num}`);
    /* Lo que lee cada uno, en su pantalla. */
    const lee = async (w, url, pc) => {
      const p = pc ? w.pc : w.p; await p.goto(B + url);
      await p.getByText('Servicio CN').filter({ visible: true }).first().waitFor({ timeout: 20000 });
      if (w === Dora) await p.getByText('TOTAL', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 20000 });
      await p.waitForTimeout(300); return limpio(await p.locator('body').innerText());
    };
    const foto = async (n, k, num) => {
      for (const [w, q] of [[Ana, 'cliente'], [Dora, 'panel']]) for (const pc of [false, true]) {
        await lee(w, ruta(k, num, w), pc); const p = pc ? w.pc : w.p;
        await p.getByText(/volvieron \$20/).filter({ visible: true }).first().evaluate((x) => x.scrollIntoView({ block: 'center' }));
        await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}cuenta-${n}-${q}-${pc ? 'computadora' : 'telefono'}.png` });
      }
    };
    const los2 = async (nom, k, num, { total = 18600, cobrado, devuelto, falta, despues = false }) => {
      const q = { total, cobrado, devuelto, persona: falta, despues }, es = CU.cuentaTxt(true, q);
      const cli = await lee(Ana, ruta(k, num, Ana)), neg = await lee(Dora, ruta(k, num, Dora));
      if (devuelto) ok(!!es && !!CU.cuentaTxt(false, q) && cli.includes(es) && neg.includes(es), `${nom}: los dos leen «${es}»${cli.includes(es) ? '' : ' · CLIENTE: ' + cli.slice(0, 1500)}${neg.includes(es) ? '' : ' · PANEL: ' + neg.slice(0, 1500)}`);
      else ok(!es && !/volvieron \$/.test(cli + neg), `${nom}: sin devolución no hay explicación de más`);
      if (falta) ok(cli.includes(usd(falta)), `${nom}: la cita dice ${usd(falta)}`);
      return cli + neg;
    };

    for (const k of ['auto', 'hogar', '']) {
      const R = k || 'belleza';
      console.log(`${R} · 1 · Depósito de $50, sin devolución`);
      const a = nueva(k, { dep: 5000 }); await los2('abierta', k, a, { cobrado: 5000, devuelto: 0, falta: 13600 }); await cerrar(k, a); ok(persona(a) === '13600', 'al cerrar quedan $136');
      console.log(`${R} · 3 · $20 devueltos después de terminar`); devolver(a, 2000); ok(persona(a) === '13600', 'siguen siendo $136');
      ok(!/\$156/.test(await los2('cerrada, devuelta después', k, a, { cobrado: 5000, devuelto: 2000, falta: 13600, despues: true })), 'nadie dice $156');
      console.log(`${R} · 2 · $20 devueltos antes de terminar`);
      const b = nueva(k, { dep: 5000 }); devolver(b, 2000);
      ok(!/\$136/.test(await los2('abierta', k, b, { cobrado: 5000, devuelto: 2000, falta: 15600 })), 'nadie dice $136');
      if (k === 'hogar') await foto('abierta', k, b);
      await cerrar(k, b); ok(persona(b) === '15600', 'y al cerrar quedan los mismos $156'); await los2('cerrada', k, b, { cobrado: 5000, devuelto: 2000, falta: 15600 });
      if (k === 'hogar') { await foto('cerrada', k, b); await foto('despues', k, a); }
      console.log(`${R} · 4 · Sin depósito`);
      const c = nueva(k); await los2('abierta', k, c, { cobrado: 0, devuelto: 0, falta: 18600 }); await cerrar(k, c); ok(persona(c) === '18600', 'al cerrar quedan $186');
      console.log(`${R} · 5 · Devuelto entero antes de terminar`);
      const d = nueva(k, { dep: 5000 }); devolver(d, 5000); await los2('abierta', k, d, { cobrado: 5000, devuelto: 5000, falta: 18600 });
      await cerrar(k, d); ok(persona(d) === '18600', 'al cerrar quedan $186'); await los2('cerrada', k, d, { cobrado: 5000, devuelto: 5000, falta: 18600 });
    }

    console.log('6 · Con lo aprobado pagado con tarjeta en la app');
    const e = nueva('auto', { total: 0, svc: G, dep: 5000, paso: 'in', det: { k: 'cotiza' } });
    bien(await accion(Dora.p, MANDAR, [N.auto.id, e, [L(17547)]]), 'mandar'); bien(await accion(Ana.p, DECIDIR, [e, [linea(e)], pm]), 'aprobar'); // $175.47 + 6 % = $186
    const ret = Number(sql(`select held_cents from payments where kind = 'estimate' and operation_id = ${deOp(e)}`)); ok(ret === 13600, `al aprobar se retuvo lo que faltaba, $136 (${ret})`);
    devolver(e, 2000); await los2('abierta, con $20 del depósito devueltos', 'auto', e, { cobrado: 5000, devuelto: 2000, falta: 2000 });
    await cerrar('auto', e); const cob = sql(`select status || '|' || amount_cents from payments where kind = 'estimate' and operation_id = ${deOp(e)}`);
    ok(cob === 'captured|13600' && persona(e) === '2000', `al cerrar la tarjeta paga $136 y quedan los mismos $20 en persona (${cob}, ${persona(e)})`);
    await los2('cerrada', 'auto', e, { cobrado: 18600, devuelto: 2000, falta: 2000 });
    ok(!errores.length, 'sin errores en la pantalla ' + errores.join(' | ')); console.log('OK');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e.message ?? e); process.exit(1); });
