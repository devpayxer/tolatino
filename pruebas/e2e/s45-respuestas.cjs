// Seguridad · S-45 · Lo que se contesta es igual tenga o no cuenta el teléfono escrito; cambiar el correo tiene tope; y una búsqueda del Super Admin sin resultado queda
// en la auditoría con el dato tapado. Las funciones reales contra la base de pruebas, sin servidor (como sqlpanel9b-panel); solo son de mentira la petición y la salida del SMS.
// Datos propios (vale dos veces seguidas); el huso de la ciudad queda como estaba. Guardián: respuestaIgualConOSinCuenta. Uso: node pruebas/e2e/s45-respuestas.cjs
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const RUN = crypto.randomBytes(4).toString('hex');
let n = 0; const ok = (c, m, x) => { if (!c) throw new Error('ASSERT ' + m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); n++; console.log('  ✓', m); };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, [a, b]);

(async () => {
  const P = panelAcciones(), { q1, db } = P;
  const stubs = { 'next/headers': { cookies: async () => ({ get: (k) => (P.jar[k] ? { value: P.jar[k] } : undefined), set() {}, delete() {} }), headers: async () => P.cabeceras },
    'apps/web/lib/db.ts': P.D, 'apps/web/lib/app-nativa-comun.ts': { leerRotulo: () => null },
    'apps/web/lib/sms/codigo.ts': { smsCodigo: async () => ({ id: null, estado: 'enviado' }) } };
  const perfil = cargarApp('apps/web/lib/perfil.ts', stubs), rastro = cargarApp('apps/web/lib/admin-busqueda-rastro.ts', stubs), usuarios = cargarApp('apps/web/lib/admin-usuarios.ts', stubs);
  const buscador = cargarApp('apps/web/lib/admin-buscar.ts', stubs), promotores = cargarApp('apps/web/lib/crecimiento/promotores.ts', stubs);
  const tz0 = (await q1(`select timezone from cities where id = 'hzl'`)).timezone;
  // Un huso en el que ahora es la hora pedida (Etc/GMT+N está N horas detrás de UTC).
  const aLas = (h) => { let d = (new Date().getUTCHours() - h + 24) % 24; if (d > 12) d -= 24; return d >= 0 ? `Etc/GMT+${d}` : `Etc/GMT-${-d}`; };
  try {
    const dueno = await P.persona('Dora'), otra = await P.persona('Olga'), libre = telLibre();
    const telDe = async (id) => (await q1(`select phone from users where id = $1`, [id])).phone;
    const telOtra = await telDe(otra), telDueno = await telDe(dueno);
    await P.sesion(dueno);
    const yo = { id: dueno, phone: telDueno, lang: 'es' };

    // 1 · Cambiar el teléfono
    const forma = (r) => ({ ok: r.ok, llaves: Object.keys(r).sort(), msg: r.msg ?? null });
    await db.query(`delete from otp_codes where phone = any($1::text[])`, [[telOtra, `+1${libre}`]]);
    const a = await perfil.codigoTelNuevo(yo, telOtra), b = await perfil.codigoTelNuevo(yo, libre);
    ok(a.ok, 'pedir el código para un número nuevo', a);
    igual(forma(a), forma(b), 'pedir el código responde igual tenga o no cuenta');
    igual(forma(await perfil.codigoTelNuevo(yo, telOtra)), forma(await perfil.codigoTelNuevo(yo, libre)), 'pedirlo otra vez enseguida también responde igual');
    const cuantos = async (t) => (await q1(`select count(*)::int as n from otp_codes where phone = $1 and purpose = 'phone_change'`, [t])).n;
    igual([await cuantos(telOtra), await cuantos(`+1${libre}`)], [1, 1], 'los dos números tienen su código');
    if (a.codigoPrueba) {
      const malo = await perfil.cambiarTelefono(yo, telOtra, a.codigoPrueba === '000000' ? '111111' : '000000');
      ok(!malo.ok && malo.campo === 'code', 'con un código malo solo dice que el código no es', malo);
      const r = await perfil.cambiarTelefono(yo, telOtra, a.codigoPrueba);
      ok(!r.ok && /ya tiene una cuenta/.test(r.msg.es), 'con el código correcto dice que ese número ya tiene cuenta', r);
    } else ok(false, 'el modo de pruebas entrega el código');
    igual(await telDe(dueno), telDueno, 'y el teléfono no cambia');

    // 2 · El correo: el tope cuenta también los que no se guardan
    const ocupado = `s45-${RUN}@example.com`; await db.query(`update users set email = $2 where id = $1`, [otra, ocupado]);
    const guarda = (email) => perfil.guardarPerfilTodo(yo, { first: 'Dora', last: 'Peña', email });
    let r = await guarda(ocupado); ok(!r.ok && /otra cuenta/.test(r.msg.es), 'un correo de otra cuenta no se guarda', r);
    r = await guarda(`s45-a-${RUN}@example.com`); ok(r.ok, 'uno libre sí', r);
    for (let i = 0; i < 5; i++) ok((await guarda(`s45-a-${RUN}@example.com`)).ok, `guardar el perfil sin cambiar el correo no cuenta (${i + 1})`);
    // La ventana del tope es de reloj: si justo cambia en medio, hacen falta más; nunca más de dos ventanas.
    const dichos = []; for (let i = 0; i < 12; i++) { r = await guarda(ocupado); dichos.push(r.msg.es); if (/muchas veces/.test(r.msg.es)) break; }
    ok(dichos.length > 1 && /muchas veces/.test(dichos.at(-1)), 'después de varios cambios, espera (los que no se guardan también cuentan)', dichos);
    const ld = await guarda(`s45-b-${RUN}@example.com`); igual(ld.msg, r.msg, 'con el tope lleno responde lo mismo para un correo libre que para uno usado');
    r = await guarda(''); ok(r.ok, 'quitar el correo se puede siempre', r);

    // 3 · Invitar al equipo: de día y de noche
    const N = (await P.negocio('NEG-BELL', dueno)).id;
    for (const [cuando, h, sms] of [['de día', 13, true], ['de noche', 2, false]]) {
      await db.query(`update cities set timezone = $1 where id = 'hzl'`, [aLas(h)]);
      const con = await telDe(await P.persona('Con cuenta')), sin = `+1${telLibre()}`, R = [];
      // Quien tiene cuenta eligió recibir también de noche: lo que contesta el panel no cambia.
      await db.query(`update users set home_city_id = 'hzl', notif_prefs = notif_prefs || '{"quiet": false}' where phone = $1`, [con]);
      for (const t of [con, sin]) {
        const i = await P.equipo.equipoInvitar(N, { kind: 'staff', name: 'Persona S45', phone: t.slice(2), role: 'Barbera' });
        const m = (await q1(`select id::text from business_members where business_id = $1 and phone = $2`, [N, t])).id;
        R.push([i, await P.equipo.equipoReenviar(N, m)]);
      }
      igual(R[0], R[1], `${cuando}: invitar y reenviar responden igual tenga o no cuenta`);
      igual(R[1], [{ ok: true, sms }, { ok: true, sms }], `${cuando}: sms = ${sms}`);
    }

    // 4 · El rastro del Super Admin
    const equipo = await P.persona('Equipo'), s = { id: equipo, cities: [], puede: () => true };
    const filas = async (donde) => (await db.query(`select action, target_kind, city_id, after from audit_entries where actor_kind = 'staff' and actor_id = $1 and target_id = $2 order by id`, [equipo, donde])).rows;
    const nadie = telLibre(), ult = `…${nadie.slice(-4)}`;
    const f = { q: nadie, quien: [], est: [], mas: [], rk: null, orden: 'new', pag: 1 };
    await usuarios.listaUsuarios(s, f); await usuarios.listaUsuarios(s, f);
    let L = await filas('usuarios.lista');
    ok(L.length >= 1 && L.length <= 2 && L[0].action === 'busqueda.sin_resultado', 'Usuarios: la misma búsqueda sin resultado se anota una vez por ventana', L);
    igual(L[0].after, { telefono: ult }, 'el teléfono va con sus últimos 4');
    await usuarios.listaUsuarios(s, { ...f, q: telOtra.slice(2) }); igual((await filas('usuarios.lista')).length, L.length, 'una búsqueda con resultado no se anota');
    for (let i = 1; i <= nadie.length; i++) await buscador.buscarTodo(s, nadie.slice(0, i));
    L = await filas('buscador'); igual(L.map((x) => x.after), [{ telefono: ult }], 'el buscador: escribir el número tecla a tecla deja una sola fila');
    const correo = `zz-${RUN}@example.com`; for (let i = 1; i <= correo.length; i++) await buscador.buscarTodo(s, correo.slice(0, i));
    L = (await filas('buscador')).slice(1); ok(L.length >= 1 && L.length <= 2 && L.every((x) => /^z\*\*\*@example\.com?$/.test(x.after.correo)), 'y un correo también, tapado', L);
    // Una acción: la fila queda aunque la transacción se deshaga.
    const x = await promotores.nombrarPromotor(s, { telefono: nadie, ciudad: 'hzl', motivo: 'Prueba S45' }); ok(!x.ok, 'nombrar promotor a un número sin cuenta: no', x);
    igual((await filas('crecimiento.promotor')).map((y) => [y.city_id, y.after]), [['hzl', { telefono: ult }]], 'y queda anotado con su ciudad');
    await P.D.tx(async (c) => { await c.query('select 1'); throw new Error('se deshace'); }).finally(() => rastro.rastroSinResultado(s, nadie, 's45.prueba', { ciudad: 'hzl' })).catch(() => undefined);
    igual((await filas('s45.prueba')).map((x) => [x.city_id, x.after]), [['hzl', { telefono: ult }]], `la fila queda aunque la transacción se deshaga`);
    await rastro.rastroSinResultado(s, 'Marisol', 's45.nombre'); igual(await filas('s45.nombre'), [], 'un nombre no es un dato exacto: no se anota');
    const crudo = (await q1(`select count(*)::int as n from audit_entries where actor_id = $1 and (after::text like '%' || $2 || '%' or after::text like '%' || $3 || '%')`, [equipo, nadie, correo])).n;
    igual(crudo, 0, 'ninguna fila lleva el teléfono ni el correo entero');
    console.log(`✓ s45-respuestas: ${n} comprobaciones`);
  } finally {
    await db.query(`update cities set timezone = $1 where id = 'hzl'`, [tz0]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined);
    await db.end().catch(() => undefined);
  }
})().then(() => process.exit(0), (e) => { console.error('✗', e.message); process.exit(1); });
