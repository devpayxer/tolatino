// 11 dic (COD; QA de Mandao) · El código de entrega bloqueado se DICE a cada parte y nunca se enseña, y «canceló» dice quién fue. Antes: tras 5 códigos
// equivocados (delivery_leg_codes.locked_at) el link de quien recibe (sin cuenta) decía «Dale tu código para recibirlo» sin código ni explicación, quien
// pidió veía «En camino», solo el repartidor lo sabía y el Super Admin solo lo veía si abría ese envío; y el link decía «{de} canceló» aunque cancelara el
// repartidor. Como DoorDash/Uber: cada parte ve un estado honesto y qué hacer. Con los archivos REALES y el servidor servido (prepararGuardado: lo
// confirmado se deshace al cerrar):
//   A. La librería (reparto-envios.ts, mandao-cliente.ts, admin-reparto-9w.ts) y la base: un Mandao «Mandar algo» llega a la entrega; 4 equivocados no
//      bloquean; al quinto se bloquea y el repartidor sabe qué hacer («Problema»); el link, quien pide y el detalle dicen 'bloqueado' SIN el código; la lista
//      del Super Admin lo cuenta, lo filtra y lo marca (solo con «Transacciones › ver» y las ciudades del rol). Otro Mandao: el repartidor no puede recogerlo
//      (cancela en la recogida): el tramo dice que canceló el repartidor.
//   B. Las pantallas servidas, a 390 y a 1280: el link de quien recibe («El código se bloqueó», CÓDIGO BLOQUEADO, sin el código), la app de quien pide
//      (lo mismo y «Escríbenos»), el repartidor (sin el campo del código ni «Entregado», con «Problema») y la lista del Super Admin («Código bloqueado ·
//      N», la fila con CÓDIGO BLOQUEADO). El link del Mandao cancelado por el repartidor no dice «Marta canceló». Después, el equipo lo abre una vez y se
//      vuelve a bloquear: todos ven «El código se volvió a bloquear»; una vista en inglés.
// Capturas: COD_CAPTURAS (por defecto <salida>/cap/cod/). Uso: node pruebas/correr.mjs --servir mdo9w12cod
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const OUT = process.env.COD_CAPTURAS || path.join(ENT.S, 'cap', 'cod'); fs.mkdirSync(OUT, { recursive: true });
const msg = (r) => (r && !r.ok ? r.msg.es : 'ok');
const tokenDe = (s) => /\/envio\/([A-Za-z0-9_-]{22})/.exec(s?.texto ?? '')?.[1] ?? null;
const t0 = Date.now();

(async () => {
  let X = null, br = null;
  try {
    X = await prepararGuardado();
    const { v1, suelta, pide, uIndep, indep, otroRep, uOtroRep, foto, asignar, admin } = X;
    const K = await montarMandao(X);
    const { M, E, SMS, casa, contacto, base, pedir, legs, op, capturar } = K;
    const dir = await casa(pide);
    const pedido = async (nombre) => {
      const c = await contacto(pide, nombre);
      const n0 = SMS.length;
      const { r } = await pedir(pide, base(pide, c, dir, { tipo: 'send', fotoId: await foto(pide) }));
      if (!r.ok) throw new Error(`pedir (${nombre}): ${r.msg.es}`);
      const [l] = await legs(r.numero);
      return { numero: r.numero, leg: l.id, op: await op(r.numero), token: tokenDe(SMS.slice(n0).find((x) => x.tpl === 'mandao_link')) };
    };
    const hasta = async (leg, u, paso) => {
      const rep = { userId: u, papel: 'driver' };
      await X.enElLugar(u, leg, 'pickup');
      const p1 = await E.moverTramo(rep, leg, 'at_pickup'); if (!p1.ok) throw new Error(`at_pickup: ${msg(p1)}`);
      if (paso === 'at_pickup') return;
      const f = await E.pruebaTramo(u, leg, 'recogida', await foto(u, { leg })); if (!f.ok) throw new Error(`foto: ${msg(f)}`);
      const p2 = await E.moverTramo(rep, leg, 'picked_up', { bolsa: { revisados: 1, total: 1 } }); if (!p2.ok) throw new Error(`picked_up: ${msg(p2)}`);
      await capturar(leg);
      await X.enElLugar(u, leg, 'dropoff');
      const p3 = await E.moverTramo(rep, leg, 'at_dropoff'); if (!p3.ok) throw new Error(`at_dropoff: ${msg(p3)}`);
    };
    const codigo = async (leg) => (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [leg])).code;
    const malo = (k) => (k === '0000' ? '1111' : '0000');

    console.log('\nA. La librería y la base');
    const a = await pedido('Rosa Recibe');
    ok(!!a.token, `a quien recibe le llega su link (${a.numero})`);
    const g1 = await asignar(a.leg, indep); ok(g1.ok, `un repartidor lo toma (${msg(g1)})`);
    await hasta(a.leg, uIndep, 'at_dropoff');
    const k = await codigo(a.leg);
    let r;
    for (let i = 0; i < 4; i++) r = await E.codigoTramo(uIndep, a.leg, malo(k));
    ok(!r.ok && !r.bloqueado, `cuatro equivocados todavía no bloquean («${msg(r)}»)`);
    const vivo = await E.envioDeQuienPide(pide, a.numero);
    ok(vivo.tramos[0].bloqueo == null && vivo.tramos[0].codigo == null, 'sin bloquear: quien pide (recibe otra persona) no ve bloqueo ni el código ajeno');
    r = await E.codigoTramo(uIndep, a.leg, malo(k));
    ok(!r.ok && r.bloqueado && /«Problema»/.test(r.msg.es) && /"Problem"/.test(r.msg.en), `al quinto se bloquea y el repartidor sabe qué hacer («${msg(r)}»)`);
    const vq = await E.envioDeQuienPide(pide, a.numero);
    ok(vq.tramos[0].bloqueo === 'bloqueado' && vq.tramos[0].codigo == null && !JSON.stringify(vq).includes(`"${k}"`), 'quien pide: el tramo dice «bloqueado» y no trae el código');
    const sg = await M.seguimientoMandao(pide, a.numero);
    ok(sg.bloqueo === 'bloqueado' && sg.estado === 'en_camino' && sg.codigo == null, `el seguimiento de quien pide lleva el bloqueo (${sg.bloqueo})`);
    const AD = cargarApp('apps/web/lib/admin-reparto-9w.ts', { 'apps/web/lib/db.ts': X.B, 'apps/web/lib/admin.ts': { auditar: async () => {} }, 'apps/web/lib/reclamos.ts': { enmascarar: (x) => x },
      'apps/web/lib/llamada.ts': { costoLlamadas: async () => ({}), llamadasDeTramos: async () => new Map() }, 'apps/web/lib/repartidor-dinero.ts': { costoConnect: async () => ({}) } });
    const S = { id: admin, role: 'admin', cities: [], puede: () => true };
    const nB = await AD.conteoCodigosBloqueados(S), nSin = await AD.conteoCodigosBloqueados({ ...S, puede: () => false }), nOtra = await AD.conteoCodigosBloqueados({ ...S, cities: ['alw'] });
    ok(nB >= 1 && nSin === 0 && nOtra === 0, `el Super Admin los cuenta (${nB}); sin «Transacciones › ver» o de otra ciudad, 0`);
    const lB = await AD.listaEnvios(S, null, null, AD.leerFiltroEnvios({ estado: 'codigo' }));
    ok(lB.filas.some((f) => f.numero === a.numero && f.bloqueado === true) && lB.filas.every((f) => f.bloqueado === true) && !JSON.stringify(lB).includes(`"${k}"`), `el filtro «Código bloqueado» lo trae marcado, solo los bloqueados y sin el código (${lB.filas.length})`);
    ok(!lB.mas && lB.filas.length === nB, `el chip y la lista cuentan lo mismo (${nB} y ${lB.filas.length})`);
    // Una operación ya cerrada con un tramo bloqueado (dato raro, pero posible) no entra ni en el chip ni en la lista.
    const opA = (await X.B.db().query('select operation_id::text as o from delivery_legs where id = $1', [a.leg])).rows[0].o;
    const stA = (await X.B.db().query('select status from operations where id = $1', [opA])).rows[0].status;
    await X.B.db().query(`update operations set status = 'done' where id = $1`, [opA]);
    const nC = await AD.conteoCodigosBloqueados(S), lC = await AD.listaEnvios(S, null, null, AD.leerFiltroEnvios({ estado: 'codigo' }));
    await X.B.db().query('update operations set status = $2 where id = $1', [opA, stA]);
    ok(nC === nB - 1 && lC.filas.length === nB - 1 && !lC.filas.some((f) => f.numero === a.numero), `cerrada la operación, el chip y la lista la sacan los dos (${nC} y ${lC.filas.length})`);

    // Otro Mandao: el repartidor no puede recogerlo (lo cancela en la recogida).
    const c = await pedido('Celia Espera');
    const g2 = await asignar(c.leg, otroRep); ok(g2.ok, `otro repartidor lo toma (${msg(g2)})`);
    await hasta(c.leg, uOtroRep, 'at_pickup');
    const cn = await E.moverTramo({ userId: uOtroRep, papel: 'driver' }, c.leg, 'cancelled', { nota: 'No pudo recogerlo: venía abierto' });
    ok(cn.ok, `el repartidor no lo recoge (${msg(cn)})`);
    const vc = await E.envioDeQuienPide(pide, c.numero);
    ok(vc.tramos[0].estado === 'cancelled' && vc.tramos[0].cancelo === 'driver', `el tramo dice que canceló el repartidor (${vc.tramos[0].cancelo})`);
    await suelta(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, 'admin', '{}', 'active') on conflict (user_id) do update set role = 'admin', status = 'active', cities = '{}'`, [admin]);
    await X.publicar();

    console.log('\nB. Las pantallas servidas (390 y 1280)');
    const { chromium } = require('playwright');
    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
    const entrar = async (pg, u) => { const tel = sql(`select right(phone, 10) from users where id = '${u}'`); await pg.goto(ENT.B + '/entrar'); sql('delete from otp_codes'); const x = await api(pg, '/api/cuenta/codigo', { telefono: tel }); await api(pg, '/api/cuenta/verificar', { telefono: tel, codigo: x.codigoPrueba }); };
    const dormir = (ms) => new Promise((res) => setTimeout(res, ms));
    const txt = async (pg) => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
    const espera = async (pg, re, ms = 20000) => { const t1 = Date.now(); while (Date.now() - t1 < ms) { if (re.test(await txt(pg).catch(() => ''))) return true; await dormir(250); } return false; };
    const sinScroll = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    const err = [];
    br = await chromium.launch();
    const nuevo = async (lang = 'es') => { const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: lang === 'es' ? 'es-US' : 'en-US' });
      if (lang === 'en') await ctx.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
      const pg = await ctx.newPage(); pg.on('pageerror', (e) => err.push(e.message)); return { ctx, pg }; };
    const dosAnchos = async (pg, nombre, re, que) => {
      for (const [w, h, s] of [[390, 844, 'tel'], [1280, 800, 'esc']]) {
        await pg.setViewportSize({ width: w, height: h });
        await pg.reload();
        const vio = await espera(pg, re);
        const t = await txt(pg);
        ok(vio && !new RegExp(`\\b${k}\\b`).test(t) && await sinScroll(pg), `${que} a ${w} (sin el código, sin scroll de lado)`);
        await dormir(400);
        await pg.screenshot({ path: path.join(OUT, `${nombre}-${s}.png`), fullPage: true });
      }
    };

    // 1. Quien recibe, por su link (sin cuenta).
    const L1 = await nuevo();
    await L1.pg.goto(`${ENT.B}/envio/${a.token}`);
    ok(await espera(L1.pg, /El código se bloqueó/), 'el link de quien recibe dice «El código se bloqueó»');
    const tl = await txt(L1.pg);
    ok(/CÓDIGO BLOQUEADO/.test(tl) && /Se escribió mal 5 veces/.test(tl) && /le pide a nuestro equipo desde su app que lo abra/.test(tl) && !/puede abrirlo/.test(tl) && !/Dale tu código/.test(tl) && (await L1.pg.locator('[data-codigo="link"]').count()) === 0,
      'con su etiqueta y qué pasa ahora; ya no «Dale tu código» y sin la caja del código');
    await dosAnchos(L1.pg, 'link-bloqueado', /El código se bloqueó/, 'el link');

    // 2. Quien pide (Marta), en su app.
    const Q = await nuevo();
    await entrar(Q.pg, pide);
    await Q.pg.goto(`${ENT.B}/mandao?n=${encodeURIComponent(a.numero)}`);
    ok(await espera(Q.pg, /El código se bloqueó/), 'quien pide ve «El código se bloqueó» (no «En camino»)');
    const tq = await txt(Q.pg);
    ok(/CÓDIGO BLOQUEADO/.test(tq) && /Rosa lo ve en su link/.test(tq) && /Escríbenos/.test(tq), 'con la etiqueta, que la otra persona lo ve en su link y «Escríbenos»');
    await dosAnchos(Q.pg, 'mandao-bloqueado', /El código se bloqueó/, 'la app de quien pide');
    await (await hidratado(Q.pg.getByRole('button', { name: 'Escríbenos' }).first())).click();
    ok(await Q.pg.waitForURL(/\/soporte\?nuevo=1&tema=pedido/, { timeout: 15000 }).then(() => true, () => false), '«Escríbenos» abre Soporte con el tema del pedido');

    // 3. El repartidor.
    const R = await nuevo();
    await entrar(R.pg, uIndep);
    await R.pg.goto(`${ENT.B}/repartidor`);
    ok(await espera(R.pg, /El código se bloqueó por intentos equivocados/), 'el repartidor ve que el código se bloqueó');
    const tr = await txt(R.pg);
    ok(!/PÍDELE SU CÓDIGO/.test(tr) && (await R.pg.getByRole('button', { name: 'Entregado' }).count()) === 0 && (await R.pg.getByRole('button', { name: 'Problema' }).count()) >= 1,
      'sin el campo del código ni «Entregado»; con «Problema»');
    await dosAnchos(R.pg, 'repartidor-bloqueado', /El código se bloqueó por intentos equivocados/, 'la app del repartidor');

    // 4. El Super Admin: la lista con el filtro y la fila marcada.
    const A1 = await nuevo();
    sql('delete from otp_codes');
    await A1.pg.goto(ENT.B + '/entrar');
    const ac = await api(A1.pg, '/api/cuenta/codigo', { telefono: '5705550199' });
    await api(A1.pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
    await A1.pg.goto(`${ENT.B}/admin/transacciones/envios`);
    ok(await espera(A1.pg, /Código bloqueado · \d+/), 'la lista del Super Admin ofrece «Código bloqueado · N»');
    await A1.pg.goto(`${ENT.B}/admin/transacciones/envios?estado=codigo`);
    ok(await espera(A1.pg, new RegExp(`#${a.numero}[\\s\\S]*CÓDIGO BLOQUEADO|CÓDIGO BLOQUEADO[\\s\\S]*#${a.numero}`)), `el filtro trae el Mandao ${a.numero} con CÓDIGO BLOQUEADO`);
    await dosAnchos(A1.pg, 'admin-lista-bloqueados', /CÓDIGO BLOQUEADO/, 'la lista del Super Admin');

    // 5. El Mandao que el repartidor no recogió: el link no dice «Marta canceló».
    const L2 = await nuevo();
    await L2.pg.goto(`${ENT.B}/envio/${c.token}`);
    ok(await espera(L2.pg, /El repartidor no pudo recogerlo y se canceló/), 'el link del cancelado por el repartidor dice quién fue');
    ok(!/Marta \S* ?canceló/.test(await txt(L2.pg)), 'y no dice que lo canceló quien lo pidió');
    await L2.pg.screenshot({ path: path.join(OUT, 'link-cancelado-repartidor-tel.png'), fullPage: true });
    await Q.pg.goto(`${ENT.B}/mandao?n=${encodeURIComponent(c.numero)}`);
    ok(await espera(Q.pg, /El repartidor no pudo recogerlo y se canceló; nuestro equipo lo revisa/), 'quien pide también ve quién lo canceló');

    // 6. El equipo lo abre una vez y se vuelve a bloquear: «El código se volvió a bloquear» (ya no se abre).
    sql(`select tramo_codigo_abrir(${a.leg}, '${admin}'::uuid, 'Prueba COD: se equivocó al escribirlo')`);
    await L1.pg.setViewportSize({ width: 390, height: 844 });
    await L1.pg.reload();
    ok(await espera(L1.pg, new RegExp(`TU CÓDIGO ${k}`)), 'abierto: a quien recibe le vuelve a salir SU código (el mismo)');
    for (let i = 0; i < 5; i++) sql(`select tramo_codigo(${a.leg}, '${uIndep}'::uuid, '${malo(k)}')`);
    await L1.pg.reload();
    ok(await espera(L1.pg, /El código se volvió a bloquear/) && /Ya no se puede abrir otra vez/.test(await txt(L1.pg)) && !new RegExp(`\\b${k}\\b`).test(await txt(L1.pg)), 'bloqueado otra vez: el link dice que ya no se abre, sin el código');
    await L1.pg.screenshot({ path: path.join(OUT, 'link-agotado-tel.png'), fullPage: true });
    await R.pg.setViewportSize({ width: 390, height: 844 }); await R.pg.reload();
    ok(await espera(R.pg, /El código se volvió a bloquear y ya no se puede abrir otra vez/), 'el repartidor: llevarlo de vuelta con «Nadie recibe»');
    await R.pg.screenshot({ path: path.join(OUT, 'repartidor-agotado-tel.png'), fullPage: true });
    await Q.pg.goto(`${ENT.B}/mandao?n=${encodeURIComponent(a.numero)}`);
    ok(await espera(Q.pg, /El código se volvió a bloquear/), 'quien pide: «El código se volvió a bloquear»');

    // 7. En inglés (quien recibe, otro teléfono: el link es de su primer teléfono, así que se ve la app de quien pide).
    const Q2 = await nuevo('en');
    await entrar(Q2.pg, pide);
    await Q2.pg.goto(`${ENT.B}/mandao?n=${encodeURIComponent(a.numero)}`);
    ok(await espera(Q2.pg, /The code locked again/) && /CODE LOCKED/.test(await txt(Q2.pg)), 'en inglés: «The code locked again» y CODE LOCKED');
    await Q2.pg.screenshot({ path: path.join(OUT, 'mandao-agotado-en-tel.png'), fullPage: true });
    ok(err.length === 0, `sin errores de página (${err.slice(0, 2).join(' | ')})`);
  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  finally { if (br) await br.close().catch(() => {}); if (X) await X.cerrar().catch((e) => { fallas++; console.log(`  ✗ ${e.message}`); }); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s · capturas en ${OUT}`);
  process.exit(fallas ? 1 : 0);
})();
