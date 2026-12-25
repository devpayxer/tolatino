// 24 dic · Seguridad · S-133 · El depósito que el banco le devolvió a la persona ya no cuenta como pagado en una cita que no terminó. Con el servidor y las pantallas reales, en Auto y Hogar:
//   A · aprobó y después se perdió la disputa: la tarjeta paga solo lo que aprobó y la diferencia se pide en persona.   B · se perdió antes de aprobar: la hoja enseña el total sin descuento y eso se retiene.
//   Abierta o ganada, igual que siempre; en parte, solo esa parte; con una devolución además; la que se pierde después de terminar y la que ya estaba terminada no cambian; Belleza hace la misma cuenta.
// Uso: node pruebas/e2e/deposito-del-banco.cjs (base y app arriba). Capturas (teléfono y computadora) en CAP_DIR.
const { chromium } = require('playwright'); const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs'); const { tarjeta } = require('../lib/negocio-nuevo.cjs');
const { sql, bien, accion, idDe, deOp, B, ENT } = X;
const OUT = (process.env.CAP_DIR || ENT.rec('capturas')) + '/'; fs.mkdirSync(OUT, { recursive: true });
let n = 0, fallas = 0; const ok = (x, m) => { n++; if (!x) fallas++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
const es = (a, b, m) => ok(String(a) === String(b), `${m} (${a}${String(a) === String(b) ? '' : `, y no ${b}`})`);
const limpio = (t) => t.replace(/\s+/g, ' ').trim();
const base = (num, f) => sql(`select coalesce(${f}(id)::text, 'nada') from operations where number = '${num}'`);
const disputa = (num, st, monto = 5000) => sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated, closed_at)
  select 'dp_ddb_' || p.id, p.id, o.id, o.business_id, o.city_id, ${monto}, 'general', '${st}', true, ${/lost|won|accepted/.test(st) ? 'now()' : 'null'} from operations o join payments p on p.operation_id = o.id and p.kind = 'deposit' where o.number = '${num}'`);
const pasa = (num, st) => sql(`update disputes set status = '${st}', closed_at = now() where operation_id = ${deOp(num)}`);
const L = (cents) => ({ urg: 'soon', t: 'Trabajo DB', why: 'Lo pide la revisión.', piezas: [{ n: 'Pieza', cents }], horas: 0, foto: null }); // más 6 % de la pieza
const linea = (num) => sql(`select l.id from estimate_lines l join estimates e on e.id = l.estimate_id where l.operation_id = ${deOp(num)} and e.status <> 'superseded' order by l.id desc limit 1`);
const trabajo = (num) => sql(`select coalesce(string_agg(status || '|' || amount_cents || '|' || held_cents, ',' order by id), 'nada') from payments where kind = 'estimate' and operation_id = ${deOp(num)}`);

(async () => {
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), pm = tarjeta(Ana.tel);
    for (const w of [Ana, Dora]) { w.p.on('pageerror', (e) => errores.push(e.message)); w.pc = await (await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); await X.entrar(w.pc, w.tel); }
    const N = { auto: X.negocio('NEG-AUTO', 'dbauto', Dora), hogar: X.negocio('NEG-HOGAR', 'dbhogar', Dora), '': X.negocio('NEG-BELL', 'dbbelleza', Dora) };
    for (const z of Object.values(N)) sql(`insert into delivery_settings (business_id, pay_card) values ('${z.id}', true) on conflict (business_id) do update set pay_card = true`);
    const S = { auto: X.servicio(N.auto.id, 'cotiza', 0), hogar: X.servicio(N.hogar.id, 'hora', 0), '': X.servicio(N[''].id, null, 18600) }, K = { auto: 'cotiza', hogar: 'hora' };
    const PASO = idDe('citaResponder', 'acciones-citas'), MANDAR = idDe('estimadoMandar', 'acciones-estimado'), DECIDIR = idDe('estimadoDecidir', 'cita/[num]/acciones');
    await Ana.p.goto(B + '/'); await Dora.p.goto(B + `/panel/${N.auto.id}/hoy`);
    const nueva = (k) => X.cita(N[k].id, Ana, k, -60, { total: k ? 0 : 18600, dep: 5000, svc: S[k], paso: k ? 'in' : 'live', det: k ? { k: K[k] } : {} });
    const manda = async (k, c, cents = 17547) => bien(await accion(Dora.p, MANDAR, [N[k].id, c, [L(cents)]]), 'mandar'); // $175.47 + 6 % = $186
    const aprueba = async (c) => bien(await accion(Ana.p, DECIDIR, [c, [linea(c)], pm]), 'aprobar');
    const paso = async (k, c, ...P) => { for (const p of P) bien(await accion(Dora.p, PASO, [N[k].id, c, p, null, null]), p); };
    const lee = async (w, k, c, nom) => {
      const url = B + (w === Ana ? `/cita/${c}` : `/panel/${N[k].id}/hoy?det=cita:${c}`); let t = '';
      for (const [p, q] of [[w.p, 'telefono'], [w.pc, 'computadora']]) {
        await p.goto(url); await p.getByText('Servicio CN').filter({ visible: true }).first().waitFor({ timeout: 20000 }); await p.waitForTimeout(1200);
        if (p === w.p) t = limpio(await p.locator('body').innerText());
        if (nom) { await p.getByText(/banco (ya te )?devolvió/i).filter({ visible: true }).first().evaluate((x) => x.scrollIntoView({ block: 'center' })).catch(() => undefined); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}banco-${nom}-${w === Ana ? 'cliente' : 'panel'}-${q}.png` }); }
      }
      return t;
    };
    const FRASE = 'El banco devolvió $50 del depósito a la tarjeta por una disputa: ya no se descuentan del total.';

    for (const k of ['auto', 'hogar']) {
      console.log(`${k} · A · Aprobó y después el banco le devolvió el depósito`);
      const a = nueva(k); await manda(k, a); await aprueba(a); es(trabajo(a), 'held|13600|13600', 'al aprobar se retienen $136: el depósito cuenta');
      disputa(a, 'needs_response'); es(base(a, 'cita_deposito'), 5000, 'con la disputa abierta, el depósito cuenta');
      { const w = nueva(k); disputa(w, 'won'); es(base(w, 'cita_deposito'), 5000, 'ganada, también'); } pasa(a, 'lost'); es(base(a, 'cita_deposito'), 0, 'perdida, ya no');
      await paso(k, a, 'listo');
      const ca = await lee(Ana, k, a, `aprobado-antes-${k}`), na = await lee(Dora, k, a, `aprobado-antes-${k}`);
      ok(ca.includes(FRASE) && na.includes(FRASE), `los dos leen por qué antes de cobrar${ca.includes(FRASE) ? '' : ' · CLIENTE ' + ca.slice(0, 1800)}${na.includes(FRASE) ? '' : ' · PANEL ' + na.slice(0, 1800)}`);
      ok(ca.includes('En persona: $50 de un total de $186.') && na.includes('En persona: $50 de un total de $186.') && /se cobran \$136/.test(na), 'los dos leen $50 en persona, y el cierre dice $136 a la tarjeta');
      await paso(k, a, 'entregado'); es(trabajo(a), 'captured|13600|13600', 'a la tarjeta solo lo que aprobó'); es(base(a, 'cita_en_persona'), 5000, 'y $50 quedan por pagar en persona');
      ok(!/vuelven|goes back/.test(sql(`select string_agg(note::text, ' ') from operation_events where kind = 'settled' and operation_id = ${deOp(a)}`)), 'el historial no promete devolver nada');
      ok((await lee(Ana, k, a)).includes(FRASE), 'cerrada, el cliente lo sigue leyendo');

      console.log(`${k} · B · El banco le devolvió el depósito antes de aprobar`);
      const b = nueva(k); disputa(b, 'accepted'); await manda(k, b);
      const cb = await lee(Ana, k, b, `aprueba-despues-${k}`), nb = await lee(Dora, k, b, `aprueba-despues-${k}`);
      ok(/\$50 del depósito/.test(cb) && !/−\$50\b/.test(cb), `la hoja no descuenta el depósito y dice por qué${/\$50 del depósito/.test(cb) ? '' : ' · ' + cb.slice(0, 2200)}`); ok(/devolvió el banco|banco devolvió/i.test(nb), `el negocio lo lee${/banco/i.test(nb) ? '' : ' · ' + nb.slice(0, 1800)}`);
      await aprueba(b); es(trabajo(b), 'held|18600|18600', 'al aprobar se retiene el total entero, el de la hoja');
      await paso(k, b, 'listo', 'entregado'); es(trabajo(b), 'captured|18600|18600', 'al cerrar se cobra eso'); es(base(b, 'cita_en_persona'), 0, 'y nada en persona');

      console.log(`${k} · Lo demás`);
      const c = nueva(k); disputa(c, 'lost', 2000); await manda(k, c); await aprueba(c); es(trabajo(c), 'held|15600|15600', 'devuelto en parte ($20): cuentan los $30 que quedan');
      const d = nueva(k); sql(`update payments set refunded_cents = 2000, status = 'partially_refunded' where kind = 'deposit' and operation_id = ${deOp(d)}`); disputa(d, 'lost', 3000); es(base(d, 'cita_deposito'), 0, '$20 devueltos y $30 del banco: no queda nada');
      const d2 = nueva(k); sql(`update payments set refunded_cents = amount_cents, status = 'refunded' where kind = 'deposit' and operation_id = ${deOp(d2)}`); disputa(d2, 'lost');
      sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) select id, user_id, business_id, city_id, 'deposit', 2, 'card', 'pi_sim_cn2_' || id, 2000, 2000, 0, 'captured', 'visa', '4242', now(), now(), true from operations where number = '${d2}'`);
      es(base(d2, 'cita_deposito'), 2000, 'dos depósitos y uno perdido: el otro sigue contando');
      const e = nueva(k); await manda(k, e); await aprueba(e); await paso(k, e, 'listo', 'entregado'); disputa(e, 'lost'); es(base(e, 'cita_deposito') + '|' + base(e, 'cita_en_persona'), '5000|0', 'perdida después de terminar: no se toca');
      ok(!(await lee(Ana, k, e)).includes(FRASE), 'ni se dice que cambió el total');
      const f = nueva(k); disputa(f, 'lost'); await manda(k, f); bien(await accion(Ana.p, DECIDIR, [f, [], pm]), 'no aprobar'); await paso(k, f, 'entregado');
      es(sql(`select total_cents || '|' || coalesce(surplus_cents, 0) from operations where number = '${f}'`).split('|')[0] + '|' + base(f, 'cita_en_persona'), '0|0', 'no aprobó nada: no debe nada');
      es(sql(`select count(*) from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${deOp(f)}`), 0, 'y no se le devuelve otra vez lo que ya le devolvió el banco');
    }
    console.log('Auto · Un arreglo cerrado de $79 con depósito de $20 que el banco devolvió a medio trabajo');
    const FJ = X.servicio(N.auto.id, 'fijo', 7900), t1 = X.cita(N.auto.id, Ana, 'auto', -60, { total: 7900, dep: 2000, svc: FJ, paso: 'work', det: { k: 'fijo' } }); disputa(t1, 'needs_response', 2000); pasa(t1, 'lost');
    const p1 = await lee(Dora, 'auto', t1); ok(!/depósito de \$20 ya está pagado/.test(p1) && p1.includes('En persona: $79 de un total de $79.'), `el taller lee que cobra $79${p1.includes('$79 de un total') ? '' : ' · ' + p1.slice(0, 1500)}`);
    await paso('auto', t1, 'listo', 'entregado'); es(base(t1, 'cita_en_persona'), 7900, 'y al cerrar faltan $79, no $59');
    console.log('Auto · «Desde», con el arreglo de $169.60 aprobado después de perderse');
    const DS = X.servicio(N.auto.id, 'desde', 14900), t2 = X.cita(N.auto.id, Ana, 'auto', -60, { total: 14900, dep: 2000, svc: DS, paso: 'in', det: { k: 'desde', desde: true } }); disputa(t2, 'needs_response', 2000); pasa(t2, 'lost');
    bien(await accion(Dora.p, MANDAR, [N.auto.id, t2, [L(16000)]]), 'mandar'); await aprueba(t2); es(trabajo(t2), 'held|16960|16960', 'se retienen los $169.60'); await paso('auto', t2, 'listo', 'entregado'); es(trabajo(t2) + '|' + base(t2, 'cita_en_persona'), 'captured|16960|16960|0', 'y se cobran enteros');
    console.log('Con la disputa todavía abierta al terminar');
    const t3 = nueva('auto'); await manda('auto', t3); await aprueba(t3); disputa(t3, 'needs_response'); await paso('auto', t3, 'listo', 'entregado'); es(base(t3, 'cita_deposito') + '|' + base(t3, 'cita_en_persona'), '5000|0', 'el depósito cuenta, como hoy');
    pasa(t3, 'lost'); es(base(t3, 'cita_deposito') + '|' + base(t3, 'cita_en_persona'), '5000|0', 'y si se pierde después, no cambia');
    console.log('Super Admin · Transacciones: lo que sobró del depósito, antes y después de que el banco devuelva el resto');
    const { cargarApp } = require('../lib/ts-servidor.cjs'), DB = cargarApp('apps/web/lib/db.ts'), TX = cargarApp('apps/web/lib/admin-tx.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': require('../lib/acceso-doble.cjs')(DB) });
    const adm = async (num) => { const z = (await TX.listaTx({ id: Dora.id, cities: [], puede: () => true }, TX.leerFiltrosTx({ q: num }))).filas[0]; return z.sobra + '|' + z.volvio; };
    for (const monto of [3000, 1000]) {
      const y = nueva('hogar'); await manda('hogar', y, 2830); await aprueba(y); await paso('hogar', y, 'listo', 'entregado');
      es(await adm(y), '2000|2000', 'final de $30 con $50 de depósito: sobraron $20 y volvieron'); disputa(y, 'lost', monto); es(await adm(y), '2000|2000', `el banco devuelve después $${monto / 100}: sigue diciendo los $20 que volvieron`);
    }
    const y2 = nueva('hogar'); disputa(y2, 'lost'); await manda('hogar', y2); bien(await accion(Ana.p, DECIDIR, [y2, [], pm]), 'no aprobar'); await paso('hogar', y2, 'entregado'); es(await adm(y2), '0|0', 'devuelto por el banco antes de terminar: no dice que sobró');
    console.log('Belleza · la misma cuenta');
    const g = nueva(''); disputa(g, 'lost'); const cg = await lee(Ana, '', g), ng = await lee(Dora, '', g);
    ok(cg.includes(FRASE) && ng.includes(FRASE), 'los dos leen que el depósito ya no se descuenta'); await paso('', g, 'terminada'); es(base(g, 'cita_en_persona'), 18600, 'al cerrar se paga todo en persona');
    const g2 = X.cita(N[''].id, Ana, '', -60, { total: 6000, dep: 5000, svc: S[''], paso: 'live', det: { desde: true } }); disputa(g2, 'lost'); bien(await accion(Dora.p, PASO, [N[''].id, g2, 'terminada', null, { final: 3000 }]), 'precio final'); es(base(g2, 'cita_en_persona'), 3000, 'y el precio final puede quedar por debajo de ese depósito');
    console.log('Terminada antes de este cambio');
    const h = nueva('auto'); await manda('auto', h); await aprueba(h); disputa(h, 'lost'); await paso('auto', h, 'listo', 'entregado');
    sql(`update operations set details = details - 'depBanco' where number = '${h}'`); es(base(h, 'cita_deposito') + '|' + base(h, 'cita_en_persona'), '5000|0', 'sin la marca del cierre, su cuenta es la de siempre');
    ok(!errores.length, 'sin errores en la pantalla ' + errores.join(' | '));
  } catch (e) { fallas++; console.log('  ✗ ' + (e?.stack ?? e)); }
  finally { X.limpiar(); await br.close(); }
  console.log(`${n} comprobaciones, ${fallas} fallas`); process.exit(fallas ? 1 : 0);
})();
