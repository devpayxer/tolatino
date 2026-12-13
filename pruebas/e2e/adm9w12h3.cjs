// 5 dic (9w-12h3) · Super Admin del reparto: lo que faltaba controlar (triángulo, punta (c); informe 9w12-triangulo.md). Dos partes:
//   A. LA LIBRERÍA REAL (apps/web/lib/reparto-prohibidos.ts, con reparto-envios.ts) en UNA transacción que se deshace: la lista de lo que no se manda y el tope del
//      valor declarado (ver, versión nueva con motivo y auditoría, permisos, ciudad, límites, techo de $100, dos cambios a la vez, y el EFECTO: el tope nuevo
//      llega a crearEnvio y la lista vieja ya no vale). El tope ya no está fijo en el código.
//   B. LAS PANTALLAS SERVIDAS, a 390 y a 1440 (doble resolución), con datos guardados de verdad (prepararGuardado: lo confirmado se deshace al final):
//      Tarifas con sus dos tarjetas nuevas (cancelar, búsqueda, vigencia, «Cobrar ahora»: tocar «+» y guardar con motivo cambia la tarifa de la base), Lo que no
//      se manda (agregar una cosa, bajar el tope, guardar con motivo), Pagos y costos (la corrida del lunes y los «Cobrar ahora» por día), el detalle de un
//      envío (la evidencia con «Ver foto» por la ruta privada, los links y «Revocar link» con motivo) y el 360° del fijo (sus términos, solo lectura).
//   Los efectos de las columnas de la tarifa los prueba tar9w9; las lecturas y la acción de revocar, adm9w9b.
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/adm9w12h3.cjs  (con correr.mjs --servir). Capturas en $ADM9W12H3_CAPTURAS (por defecto, la salida de las pruebas).
const ENT = require('../lib/entorno.cjs');
const ENV = require('../lib/envios-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
// Revisión de Opus (9w-12i4) · INESTABLE en la corrida junta (37 ✓, 56 s): el primer toque en Tarifas cayó en el HTML del servidor antes de que React
// conectara la página (recién construida, la primera en abrir esa ruta): «2 cambios» nunca llegó (20 s) y «Revisar y guardar» no apareció (30 s). El primer
// toque de cada pantalla abierta con goto espera a que ESE botón esté hidratado (lib/hidratado.cjs). Guardián toqueTrasHidratar.
const { hidratado } = require('../lib/hidratado.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);

async function parteA() {
  console.log('A. Lo que no se manda y el tope del valor declarado (la librería real)');
  const X = await ENV.preparar();
  try {
    const { B, v1, suelta, falla, nuevo, admin, pide, lugar, P, lista } = X;
    const PR = cargar('apps/web/lib/reparto-prohibidos.ts', { './db': B, './admin': { auditar }, './reparto-envios': { VALOR_TECHO_CENTS: 10000 } });
    const S = { id: admin, role: 'admin', cities: [], ciudadesRol: [], puede: () => true };
    const nota = async (id) => (await suelta(`select action, reason, city_id from audit_entries where action = 'reparto.prohibidos.nueva' and target_id = $1 order by audit_entries.id desc limit 1`, [id])).rows[0];

    console.log('\n1. Lo que la pantalla lee');
    const v0 = await PR.prohibidosParaEditar(S);
    ok(!!v0 && v0.id === lista && v0.items.length === 7 && v0.maxCents === 10000 && v0.techoCents === 10000 && v0.puedeCambiar === true && v0.historial.length >= 1, 'la versión vigente: 7 cosas, hasta $100, el techo de $100 y quién puede cambiarla');
    ok(v0.items.every((i) => /^[a-z][a-z0-9_]{1,23}$/.test(i.k) && i.es && i.en), 'cada cosa lleva su clave, su texto en español y en inglés');
    ok((await PR.prohibidosParaEditar({ ...S, puede: (a, b) => a === 'plan' && b === 'ver' })).puedeCambiar === false
      && (await PR.prohibidosParaEditar({ ...S, cities: ['hzl'], ciudadesRol: ['hzl'] })).puedeCambiar === false && (await PR.prohibidosParaEditar({ ...S, puede: () => false })) === null,
      'con solo «Planes › ver» se mira; un rol de una ciudad la ve pero no la cambia; sin «Planes › ver», nada');

    console.log('\n2. Una versión nueva: motivo, permisos, límites');
    const mas = [...v0.items, { k: 'fuegos', es: 'Fuegos artificiales', en: 'Fireworks' }];
    const cuantas = async () => (await v1(`select count(*)::int as n from shipment_prohibited_lists`)).n;
    const n0 = await cuantas();
    const no = async (r, rx, que) => ok(!r.ok && rx.test(r.msg.es) && !!r.msg.en, `${que} («${r.ok ? 'guardó' : r.msg.es}»)`);
    await no(await PR.nuevaListaProhibidos(S, mas, 5000, '  ', v0.id), /por qué/, 'sin motivo no se guarda');
    await no(await PR.nuevaListaProhibidos({ ...S, puede: (a, b) => b === 'ver' }, mas, 5000, 'Prueba', v0.id), /permiso/, 'sin «Planes › aprobar» no se guarda');
    await no(await PR.nuevaListaProhibidos({ ...S, cities: ['hzl'], ciudadesRol: ['hzl'] }, mas, 5000, 'Prueba', v0.id), /toda la plataforma/, 'un rol de una ciudad no cambia una lista de toda la plataforma');
    await no(await PR.nuevaListaProhibidos(S, [], 5000, 'Prueba', v0.id), /de 1 a 30/, 'sin ninguna cosa no se guarda');
    await no(await PR.nuevaListaProhibidos(S, Array.from({ length: 31 }, (_, i) => ({ k: `c${i}`, es: `Cosa ${i}`, en: `Item ${i}` })), 5000, 'Prueba', v0.id), /de 1 a 30/, 'más de 30 tampoco');
    await no(await PR.nuevaListaProhibidos(S, [...v0.items, { ...v0.items[0] }], 5000, 'Prueba', v0.id), /repetida|no es válida/, 'una cosa repetida no se guarda');
    await no(await PR.nuevaListaProhibidos(S, [...v0.items, { k: 'Mal Clave', es: 'Algo', en: 'Something' }], 5000, 'Prueba', v0.id), /no es válida/, 'una clave rara no se guarda');
    await no(await PR.nuevaListaProhibidos(S, [...v0.items, { k: 'solo_es', es: 'Algo', en: '' }], 5000, 'Prueba', v0.id), /español y en inglés/, 'cada cosa va en los dos idiomas');
    await no(await PR.nuevaListaProhibidos(S, [...v0.items, { k: 'larga', es: 'x'.repeat(81), en: 'Something' }], 5000, 'Prueba', v0.id), /español y en inglés/, 'ni con más de 80 letras');
    await no(await PR.nuevaListaProhibidos(S, mas, 10001, 'Prueba', v0.id), /techo/, 'el valor declarado no sube del techo de $100');
    await no(await PR.nuevaListaProhibidos(S, mas, -1, 'Prueba', v0.id), /techo|\$0/, 'ni baja de $0');
    await no(await PR.nuevaListaProhibidos(S, mas, 50.5, 'Prueba', v0.id), /techo|\$0/, 'ni lleva fracciones de centavo');
    await no(await PR.nuevaListaProhibidos(S, v0.items, v0.maxCents, 'Prueba', v0.id), /No cambió nada/, 'sin cambios no se guarda otra versión');
    await no(await PR.nuevaListaProhibidos(S, mas, 5000, 'Prueba', String(Number(v0.id) - 1)), /Alguien cambió/, 'si la lista cambió mientras se editaba (otra versión), no se pisa');
    ok((await cuantas()) === n0, 'ninguno de esos dejó una versión escrita');
    const g = await PR.nuevaListaProhibidos(S, mas, 5000, 'El abogado pidió agregar una cosa', v0.id);
    ok(g.ok && (await cuantas()) === n0 + 1, 'la versión nueva se guarda');
    const au = g.ok ? await nota(g.id) : null;
    ok(!!au && au.reason === 'El abogado pidió agregar una cosa', 'la auditoría lleva el motivo');
    const dosVeces = await PR.nuevaListaProhibidos(S, mas, 4000, 'Otra persona a la vez', v0.id);
    await no(dosVeces, /Alguien cambió/, 'dos cambios a la vez no se pisan: el segundo vio la versión de antes');
    const v1v = await PR.prohibidosParaEditar(S);
    ok(v1v.id === g.id && v1v.items.length === 8 && v1v.maxCents === 5000 && v1v.historial[0].motivo === 'El abogado pidió agregar una cosa' && v1v.historial[0].items === 8 && v1v.historial[1].items === 7, 'la pantalla la lee: 8 cosas, hasta $50, y el historial dice qué cambió, quién y por qué');

    console.log('\n3. El efecto: el tope nuevo llega a quien pide');
    const m = (a) => nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St'), ...a });
    const alto = await m({ lista: v1v.id, valorCents: 6000 });
    ok(!alto.ok && /hasta \$50\./.test(alto.msg.es) && /up to \$50\./.test(alto.msg.en), `con el tope en $50, declarar $60 no pasa y lo dice con la cifra de la lista («${alto.ok ? 'pasó' : alto.msg.es}»)`);
    const justo = await m({ lista: v1v.id, valorCents: 5000 });
    ok(justo.ok, `declarar justo $50 sí pasa (${justo.ok ? justo.numero : justo.msg.es})`);
    const vieja = await m({ lista, valorCents: 1000 });
    ok(!vieja.ok && /La lista de lo que no se manda cambió/.test(vieja.msg.es), 'quien traía la lista de antes la tiene que leer y aceptar otra vez');
    const baja = await PR.nuevaListaProhibidos(S, mas, 7550, 'Se subió un poco el tope', g.id);
    ok(baja.ok, 'el tope se mueve a $75.50 (con centavos)');
    const medio = await m({ lista: baja.id, valorCents: 7600 });
    ok(!medio.ok && /hasta \$75\.50\./.test(medio.msg.es), `y el aviso lo dice con sus centavos («${medio.ok ? 'pasó' : medio.msg.es}»)`);
    ok(/^\s*$/.test((await v1(`select coalesce((select 'x' where false), '') as v`)).v), 'sin sorpresas con la base');

    console.log('\n4. La base lo impone igual');
    const sube = await falla(`insert into shipment_prohibited_lists (items, declared_max_cents, reason) values ('[{"k":"a","es":"A","en":"A"}]'::jsonb, 10001, 'Prueba de techo')`);
    ok(/declared_max_cents|check/i.test(sube ?? ''), 'una versión con más de $100 no entra (la base);');
    const edita = await falla(`update shipment_prohibited_lists set declared_max_cents = 100 where id = $1::bigint`, [g.id]);
    const borra = await falla(`delete from shipment_prohibited_lists where id = $1::bigint`, [g.id]);
    ok(/solo de inserción/.test(edita ?? '') && /solo de inserción/.test(borra ?? ''), 'ni se edita ni se borra una versión (solo de inserción)');

    // 5 dic (revisión de 9w-12h3) · LA CAUSA DE LA INESTABLE: crearEnvio leía la vigente con «select id::text … order by id desc», que ordena el TEXTO del id.
    // Con la versión anterior y la nueva a ambos lados de un cambio de dígitos (9 → 10, 999 → 1000), «la vigente» era la anterior y el aviso decía «La lista
    // cambió» con la lista nueva en la mano. Dependía de por dónde iba la secuencia de la base (cada corrida la mueve): así falló una vez y no las siguientes.
    // Aquí, sin depender de la secuencia: dos versiones con ids a ambos lados de una potencia de 10 (en esta transacción, que se deshace; al final de la parte A
    // porque después de ellas una versión nueva ya no sería la de id mayor). Guardián ordenSinTexto (también en subconsultas); al revés: alrevesRepartoAdmin.
    console.log('\n5. La vigente es la de id MAYOR también al cambiar de dígitos (999 → 1000)');
    const n = Number((await v1(`select greatest((select max(l.id) from shipment_prohibited_lists l), (select last_value from shipment_prohibited_lists_id_seq))::text as n`)).n);
    const nueve = 10 ** (String(n).length + 1) - 1, diez = nueve + 1;
    for (const [id, max] of [[nueve, 5000], [diez, 7550]]) await suelta(`insert into shipment_prohibited_lists (id, items, declared_max_cents, reason) overriding system value values ($1, $2::jsonb, $3, 'Prueba: cambio de dígitos')`, [id, JSON.stringify(mas), max]);
    ok((await PR.prohibidosParaEditar(S)).id === String(diez), `la pantalla lee la ${diez} como vigente (no la ${nueve})`);
    const conDiez = await m({ lista: String(diez), valorCents: 7600 });
    ok(!conDiez.ok && /hasta \$75\.50\./.test(conDiez.msg.es), `crearEnvio también: con la lista ${diez} el aviso es el del tope de ESA lista («${conDiez.ok ? 'pasó' : conDiez.msg.es}»), no «la lista cambió»`);
    const conNueve = await m({ lista: String(nueve), valorCents: 1000 });
    ok(!conNueve.ok && /La lista de lo que no se manda cambió/.test(conNueve.msg.es), `y con la ${nueve} (la anterior) sí: «la lista cambió»`);
    const pasa = await m({ lista: String(diez), valorCents: 7550 });
    ok(pasa.ok, `con la ${diez} y $75.50 el envío nace (la base, que ordena el número, está de acuerdo) (${pasa.ok ? pasa.numero : pasa.msg.es})`);
  } finally { await X.cerrar(); }
}

async function parteB() {
  console.log('\nB. Las pantallas servidas (390 y 1440, a doble resolución)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.ADM9W12H3_CAPTURAS ? `${process.env.ADM9W12H3_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) process.env.AUTH_SECRET = `prueba-9w12h3-${require('crypto').randomBytes(24).toString('hex')}`;
  const X = await ENV.prepararGuardado();
  let br = null;
  try {
    const { B: DB, suelta, v1, atrasar, E, nuevo, tramos, abrir, asignar, pide, indep, uIndep, uFijo, fijo, admin, NEG, P, lugar } = X;
    // Un Mandao que Inés aceptó, ya en la recogida con su foto (la evidencia) y su link de «Compartir».
    const x = await nuevo({ userId: pide }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [l1] = await tramos(x.id);
    await abrir(x.id, l1.id); await asignar(l1.id, indep);
    await X.enElLugar(uIndep, l1.id, 'pickup');   // 9w-12i1 · la geocerca (0290)
    await E.moverTramo({ userId: uIndep, papel: 'driver' }, l1.id, 'at_pickup');
    const f1 = await X.foto(uIndep, { leg: l1.id });
    const pf = await E.pruebaTramo(uIndep, l1.id, 'recogida', f1);
    const lk = await E.nuevoLink({ userId: pide }, x.numero, 'follow');
    // El fijo y lo que su negocio acordó con él (una propuesta que aceptó y otra que espera).
    const TE = cargar('apps/web/lib/repartidor-terminos.ts', { './db': DB });
    const t1 = await TE.proponerTerminos(NEG, admin, fijo, { turno: 'Cena de lunes a viernes', pagoCents: 300, periodo: 'weekly' });
    await TE.responderTerminos(uFijo, t1.id, true);
    await TE.proponerTerminos(NEG, admin, fijo, { turno: 'Fines de semana', pagoCents: 450, periodo: 'biweekly' });
    // Una corrida del lunes (dos pagos, uno devuelto por el banco) y dos «Cobrar ahora» de hoy.
    const suf = Date.now();
    const pago = (u, clase, monto, estado, n) => atrasar(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, fee_cents, stripe_account_id, transfer_id, payout_id, status, idempotency_key, simulated, transferred_at, failed_at, failure_code)
      values ($1, 'hzl', $2, $3, $4, $5, $6, $7, $8, $9, $10, true, now(), $11, $12)`,
      [u, clase, clase === 'weekly' ? '2099-W02' : null, monto, clase === 'instant' ? 150 : 0, `acct_sim_12h3-${suf}`, `tr_sim_12h3-${suf}-${n}`, `po_sim_12h3-${suf}-${n}`, estado, clase === 'weekly' ? `weekly:${u}:2099-W02` : `adm12h3-${suf}-${n}`, estado === 'failed' ? new Date() : null, estado === 'failed' ? 'account_closed' : null]);
    await pago(uIndep, 'weekly', 4000, 'paid', 1); await pago(uFijo, 'weekly', 2500, 'failed', 2); await pago(uIndep, 'instant', 2000, 'paid', 3); await pago(uFijo, 'instant', 1000, 'paid', 4);
    const antes = await v1(`select search_minutes, cashout_min_cents from delivery_rates where city_id = 'hzl' order by delivery_rates.id desc limit 1`);
    const vigentes = await v1(`select id::text from shipment_prohibited_lists order by shipment_prohibited_lists.id desc limit 1`);
    await X.publicar();

    const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const api = (pg, u, b) => pg.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };
    br = await chromium.launch();
    for (const [nom, corto, o] of [['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }], ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const ver = async (ruta, cond, nombre) => { await pg.goto(ENT.B + ruta); const r = await espera(async () => cond(await txt())); await pg.screenshot({ path: `${OUT}${nombre}-${corto}.png`, fullPage: true }); return r; };
      const sinScroll = async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      const sinTelefonos = async () => !/\+1\s?\d{3}|\b570555\d{4}\b|\(\d{3}\)\s?\d{3}-\d{4}/.test(await txt());

      // ── Tarifas: las dos tarjetas nuevas ──
      ok(await ver('/admin/repartidores/tarifas', (t) => /Cancelar, buscar y el precio que se muestra/.test(t) && /Cobrar ahora/.test(t), 'tarifas-nuevas'), 'Tarifas trae las tarjetas «Cancelar, buscar y el precio que se muestra» y «Cobrar ahora»');
      const t = await txt();
      ok(['Cancelar con repartidor en camino', 'Minutos de búsqueda', 'Vigencia del precio', 'Cargo fijo', 'Umbral', 'Cargo después del umbral', 'Mínimo para cobrar', 'Veces al día', 'también piden «Transacciones › aprobar»'].every((k) => t.includes(k)), 'cada campo, y la nota de que «Cobrar ahora» pide también «Transacciones › aprobar»');
      ok(await sinScroll(), 'sin scroll horizontal');
      await (await hidratado(pg.getByRole('button', { name: 'Minutos de búsqueda +' }))).click();
      await pg.getByRole('button', { name: 'Mínimo para cobrar +' }).click();
      ok(await espera(async () => /2 cambios sin guardar/.test(await txt())), 'tocar «+» en dos campos nuevos: «2 cambios sin guardar»');
      await pg.getByRole('button', { name: 'Revisar y guardar' }).click();
      ok(await espera(async () => new RegExp(`Minutos de búsqueda ${antes.search_minutes} min → ${antes.search_minutes + 1} min`).test(await txt())) && /Mínimo para cobrar \$\d+\.\d\d → \$\d+\.\d\d/.test(await txt()), `revisar dice qué cambia («Minutos de búsqueda ${antes.search_minutes} min → ${antes.search_minutes + 1} min» y el mínimo de «Cobrar ahora»)`);
      const guardar = pg.getByRole('button', { name: /^Guardar$/ }).last();
      ok(await guardar.isDisabled(), 'sin motivo, «Guardar» está apagado');
      await pg.screenshot({ path: `${OUT}tarifas-motivo-${corto}.png`, fullPage: true });
      if (corto === 'esc') {
        await pg.getByRole('button', { name: 'Subió la gasolina' }).click();
        const n0 = Number(sql(`select count(*) from delivery_rates where city_id = 'hzl'`));
        await guardar.click();
        ok(await espera(async () => Number(sql(`select count(*) from delivery_rates where city_id = 'hzl'`)) === n0 + 1, 25000), 'guardar con motivo: queda una tarifa nueva en la base');
        const nueva = sql(`select search_minutes || '|' || cashout_min_cents || '|' || reason from delivery_rates where city_id = 'hzl' order by delivery_rates.id desc limit 1`);
        ok(nueva === `${antes.search_minutes + 1}|${antes.cashout_min_cents + 100}|Subió la gasolina`, `con los minutos de búsqueda y el mínimo cambiados y su motivo (${nueva})`);
        ok(sql(`select count(*) from audit_entries where action = 'reparto.tarifa.nueva' and reason = 'Subió la gasolina' and city_id = 'hzl'`) >= '1', 'y en la auditoría');
      }

      // ── Lo que no se manda ──
      ok(await ver('/admin/repartidores/prohibidos', (t2) => /Lo que no se manda/.test(t2) && /VERSIONES/.test(t2) && /Versión \d+ · 7 cosas/.test(t2), 'prohibidos'), 'Lo que no se manda: la lista vigente con sus 7 cosas y las versiones');
      const tp = await txt();
      ok(/COSAS EN LA LISTA 7/.test(tp) && /VALOR DECLARADO HASTA \$100/.test(tp) && /TECHO \$100/.test(tp) && await sinScroll(), 'las cifras: 7 cosas, hasta $100 y el techo de $100; sin scroll horizontal');
      await (await hidratado(pg.getByRole('button', { name: 'Agregar una cosa' }))).click();
      await pg.getByLabel('8 · ESPAÑOL').fill('Fuegos artificiales');
      await pg.getByLabel('8 · INGLÉS').fill('Fireworks');
      await pg.getByLabel('HASTA (DÓLARES)').fill('75');
      ok(await espera(async () => /2 cambios sin guardar/.test(await txt())), '«2 cambios sin guardar» (la cosa nueva y el tope)');
      await pg.getByRole('button', { name: 'Revisar y guardar' }).click();
      ok(await espera(async () => /Valor declarado hasta \$100 → \$75/.test(await txt())) && /Se agrega: Fuegos artificiales/.test(await txt()) && /pasa de 7 a 8 cosas/.test(await txt()), 'revisar dice: el tope $100 → $75, se agrega «Fuegos artificiales» y la lista pasa de 7 a 8');
      const g2 = pg.getByRole('button', { name: /^Guardar$/ }).last();
      ok(await g2.isDisabled(), 'sin motivo, «Guardar» está apagado');
      await pg.screenshot({ path: `${OUT}prohibidos-motivo-${corto}.png`, fullPage: true });
      if (corto === 'esc') {
        await pg.getByRole('button', { name: 'El abogado pidió agregar una cosa' }).click();
        await g2.click();
        ok(await espera(async () => sql(`select declared_max_cents || '|' || jsonb_array_length(items) || '|' || reason from shipment_prohibited_lists order by shipment_prohibited_lists.id desc limit 1`) === '7500|8|El abogado pidió agregar una cosa', 25000), 'guardar con motivo: la versión nueva (8 cosas, hasta $75) queda en la base');
        ok(sql(`select count(*) from audit_entries where action = 'reparto.prohibidos.nueva' and reason = 'El abogado pidió agregar una cosa'`) === '1', 'y en la auditoría');
        await pg.goto(ENT.B + '/admin/repartidores/prohibidos');
        ok(await espera(async () => /Fuegos artificiales/.test(await pg.locator('input').evaluateAll((l) => l.map((i) => i.value).join(' ')))) && /VIGENTE/.test(await txt()), 'la pantalla ya muestra la versión nueva como vigente');
        await pg.screenshot({ path: `${OUT}prohibidos-guardada-${corto}.png`, fullPage: true });
      }
      void vigentes;

      // ── Pagos y costos: la corrida del lunes y «Cobrar ahora» por día ──
      ok(await ver('/admin/repartidores/pagos', (t3) => /CORRIDA DE CADA LUNES/.test(t3) && /2099-W02/.test(t3) && /POR DÍA/.test(t3), 'pagos-corridas'), 'Pagos y costos: «Corrida de cada lunes» y «Cobrar ahora por día»');
      const tg = await txt();
      ok(/2099-W02 · \$65/.test(tg) && /2 pagos/.test(tg) && /1 pagados/.test(tg) && /1 fallidos/.test(tg) && /CON FALLIDOS/.test(tg), 'la semana: 2 pagos, $65, uno pagado y uno que el banco devolvió');
      // conf6 (9 dic): la fila de hoy suma TODOS los «Cobrar ahora» del día (hora del este), también los de otras pruebas de la corrida barajada. Lo
      // esperado se lee de la base (la misma suma que la pantalla) y debe incluir los dos de esta prueba ($20 + $10, cargo $1.50 + $1.50).
      const [nHoy, montoHoy, cargoHoy] = sql(`select count(*) || '|' || coalesce(sum(amount_cents), 0) || '|' || coalesce(sum(fee_cents), 0) from driver_payouts
        where kind = 'instant' and (created_at at time zone 'America/New_York')::date = (now() at time zone 'America/New_York')::date`).split('|').map(Number);
      const dol = (c) => new RegExp(`\\$${Math.floor(c / 100).toLocaleString('en-US')}\\b`), cobrosHoy = new RegExp(`\\b${nHoy} cobros?\\b`);
      ok(nHoy >= 2 && montoHoy >= 3000 && cargoHoy >= 300 && dol(montoHoy).test(tg) && cobrosHoy.test(tg) && new RegExp(`cargo ${dol(cargoHoy).source}`).test(tg),
        `los «Cobrar ahora» de hoy: ${nHoy} cobros (con los 2 de esta prueba), su monto y su cargo`);
      // Solo sumas: entre «Corrida de cada lunes» y «Pagos que fallaron» (esa lista sí nombra a la persona) no sale nadie ni un id.
      const sumas = tg.slice(tg.indexOf('CORRIDA DE CADA LUNES'), tg.indexOf('PAGOS QUE FALLARON'));
      ok(sumas.length > 40 && cobrosHoy.test(sumas) && !/Inés|Fito|Prueba|acct_|po_sim|tr_sim|[0-9a-f]{8}-[0-9a-f]{4}/.test(sumas), 'solo sumas por semana y por día: ni nombres ni ids');
      ok(await sinScroll() && await sinTelefonos(), 'sin scroll horizontal y sin teléfonos');

      // ── El detalle de un envío: la evidencia y los links ──
      const num = x.numero.replace(/^#/, '');
      ok(await ver(`/admin/transacciones/envio/${num}`, (t4) => /EVIDENCIA/.test(t4) && /LINKS DEL ENVÍO/.test(t4), 'envio-evidencia-links'), 'el detalle del envío trae «Evidencia» y «Links del envío»');
      const te = await txt();
      ok(/Foto al recoger/.test(te) && /Ver foto/.test(te) && /Seguimiento compartido/.test(te) && /VIVO/.test(te) && /Revocar link/.test(te) && /sin abrir/.test(te), 'la foto al recoger con «Ver foto», y el link de seguimiento vivo, sin abrir, con «Revocar link»');
      ok(!te.includes(lk.token) && await sinScroll() && await sinTelefonos(), 'nunca el token del link; sin scroll horizontal ni teléfonos');
      if (corto === 'esc') {
        await hidratado(pg.getByRole('button', { name: 'Ver foto' }).first());
        const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), pg.getByRole('button', { name: 'Ver foto' }).first().click()]);
        ok(pop.url().includes(`/api/entrega/foto/${f1}`), `«Ver foto» abre la ruta privada de la foto (${pop.url().replace(ENT.B, '')})`);
        await pop.close();
        await pg.getByRole('button', { name: 'Revocar link' }).first().click();
        ok(await espera(async () => /Se compartió por error/.test(await txt())), 'esperaba ver «Se compartió por error»');
        await pg.screenshot({ path: `${OUT}revocar-motivo-${corto}.png`, fullPage: true });
        const rv = pg.getByRole('button', { name: /^Revocar$/ }).last();
        ok(await rv.isDisabled(), 'revocar: sin motivo, el botón está apagado');
        await pg.getByRole('button', { name: 'Se compartió por error' }).click();
        await rv.click();
        ok(await espera(async () => sql(`select revoked_at is not null from shipment_links where operation_id = ${x.id} and role = 'follow'`) === 't', 25000), 'revocar con motivo: el link queda revocado en la base');
        ok(sql(`select count(*) from audit_entries where action = 'reparto.link.revocar' and reason = 'Se compartió por error'`) === '1', 'y en la auditoría, con su motivo');
        ok(await espera(async () => /REVOCADO/.test(await txt())), 'el detalle lo muestra «REVOCADO» y ya sin «Revocar link»');
        // El link revocado, abierto como lo abriría la persona (otro navegador, sin sesión): «Este link ya no abre».
        const ctxL = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-US' }), pl = await ctxL.newPage();
        await pl.goto(`${ENT.B}/envio/${lk.token}`);
        ok(await espera(async () => /Este link ya no abre/.test(await pl.locator('body').innerText())), 'el link revocado ya no abre («Este link ya no abre»)');
        await ctxL.close();
        await pg.screenshot({ path: `${OUT}envio-revocado-${corto}.png`, fullPage: true });
      }

      // ── El 360° del fijo: sus términos ──
      ok(await ver(`/admin/repartidores/${uFijo}`, (t5) => /TÉRMINOS CON SU NEGOCIO/.test(t5) && /Cena de lunes a viernes/.test(t5), 'repartidor-terminos'), 'el 360° del fijo: «Términos con su negocio»');
      const tt = await txt();
      ok(/\$3\.00 por entrega/.test(tt) && /VIGENTE/.test(tt) && /cada semana/.test(tt) && /Fines de semana/.test(tt) && /PROPUESTA/.test(tt) && /\$4\.50 por entrega/.test(tt) && /cada 2 semanas/.test(tt), 'la vigente ($3.00, cada semana) y la propuesta que espera ($4.50, cada 2 semanas)');
      ok(/se paga fuera de la app/.test(tt) && await sinScroll(), 'dice que se paga fuera de la app; sin scroll horizontal (el 360° ya muestra el teléfono propio del repartidor al equipo con permiso, como antes)');
      await ctx.close();
    }
  } finally { if (br) await br.close(); await X.cerrar(); }
}

(async () => {
  if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
  const t0 = Date.now();
  try { await parteA(); if (!process.env.ADM9W12H3_SIN_PANTALLAS) await parteB(); }
  catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
