// Seguridad · S-45 · Lo que se contesta es igual tenga o no cuenta el teléfono escrito; cambiar el correo tiene tope; y una búsqueda del Super Admin sin resultado queda
// en la auditoría con el dato tapado. Las funciones reales contra la base de pruebas, sin servidor (como sqlpanel9b-panel); solo son de mentira la petición y la salida del SMS.
// Datos propios (vale dos veces seguidas); el día y la noche se prueban en una transacción que se deshace: el huso de la ciudad no cambia para nadie más. Guardián: respuestaIgualConOSinCuenta. Uso: node pruebas/e2e/s45-respuestas.cjs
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
  const stubs = { 'next/headers': { cookies: async () => ({ get: (k) => (P.jar[k] ? { value: P.jar[k] } : undefined), set(k, v) { if (k === 'tl_dev') P.jar[k] = v; }, delete() {} }), headers: async () => P.cabeceras },
    'apps/web/lib/db.ts': P.D,
    'apps/web/lib/sms/codigo.ts': { smsCodigo: async () => ({ id: null, estado: 'enviado' }) } };
  const perfil = cargarApp('apps/web/lib/perfil.ts', stubs), rastro = cargarApp('apps/web/lib/admin-busqueda-rastro.ts', stubs), usuarios = cargarApp('apps/web/lib/admin-usuarios.ts', stubs);
  const buscador = cargarApp('apps/web/lib/admin-buscar.ts', stubs), promotores = cargarApp('apps/web/lib/crecimiento/promotores.ts', stubs);
  const dormir = (ms) => new Promise((x) => setTimeout(x, ms));
  // Con otra persona a mitad de guardar el mismo dato (sin confirmar), la nuestra espera; al confirmar la otra, choca con la columna única.
  const aLaVez = async (previa, vals, nuestra) => {
    const c = await db.connect();
    try {
      await c.query('begin'); await c.query(previa, vals);
      const pid = (await c.query('select pg_backend_pid() as p')).rows[0].p, va = nuestra();
      let espera = false; for (let i = 0; i < 100 && !espera; i++) { await dormir(50); espera = (await q1(`select exists (select 1 from pg_stat_activity where $1 = any(pg_blocking_pids(pid))) as x`, [pid])).x; }
      await c.query('commit'); ok(espera, 'las dos se cruzan de verdad'); return await va;
    } finally { await c.query('rollback').catch(() => undefined); c.release(); }
  };
  // Un huso en el que ahora es la hora pedida (Etc/GMT+N está N horas detrás de UTC).
  const aLas = (h) => { let d = (new Date().getUTCHours() - h + 24) % 24; if (d > 12) d -= 24; return d >= 0 ? `Etc/GMT+${d}` : `Etc/GMT-${-d}`; };
  try {
    const dueno = await P.persona('Dora'), otra = await P.persona('Olga'), libre = telLibre();
    const telDe = async (id) => (await q1(`select phone from users where id = $1`, [id])).phone;
    const telOtra = await telDe(otra), telDueno = await telDe(dueno);
    await P.sesion(dueno);
    P.jar.tl_dev = crypto.randomUUID(); // S-94 · el código solo vale en el aparato que lo pidió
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
    const cruzado = telLibre(), cc = await perfil.codigoTelNuevo(yo, cruzado);
    const rc = await aLaVez(`insert into users (phone, first_name, last_name) values ($1, 'Cruzada', 'S45')`, [`+1${cruzado}`], () => perfil.cambiarTelefono(yo, cruzado, cc.codigoPrueba));
    ok(!rc.ok && rc.campo === 'ph' && /ya tiene una cuenta/.test(rc.msg.es), 'dos cuentas confirman el mismo número a la vez: la segunda recibe el mismo mensaje', rc);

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
    // El tope del día (10), de uno en uno: con 9 hechos, de dos a la vez entra una.
    const diaria = await P.persona('Delia'); await P.sesion(diaria);
    const yd = { id: diaria, phone: await telDe(diaria), lang: 'es' }, gd = (email) => perfil.guardarPerfilTodo(yd, { first: 'Delia', last: 'Peña', email });
    const intentos = async () => (await q1(`select count(*)::int as n from audit_entries where actor_id = $1 and action = 'cuenta.correo_intento'`, [diaria])).n;
    r = await gd(ocupado); ok(!r.ok && /otra cuenta/.test(r.msg.es) && (await intentos()) === 1, 'un cambio que no se guarda también cuenta en el día', r);
    await db.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id) select 'user', $1::text, 'cuenta.correo_intento', 'user', $1::text from generate_series(1, 8)`, [diaria]);
    const dos = await Promise.all([gd(`s45-c-${RUN}@example.com`), gd(`s45-d-${RUN}@example.com`)]);
    ok(dos.filter((x) => x.ok).length === 1 && dos.some((x) => !x.ok && /Prueba mañana/.test(x.msg.es)) && (await intentos()) === 10, 'al llegar a 10 en el día, espera a mañana (dos a la vez no se cuelan)', dos);
    ok(!(await q1(`select 1 as x from audit_entries where actor_id = $1 and action = 'cuenta.correo_intento' and concat(before, after, reason, meta) like '%@%'`, [diaria])), 'la cuenta del día no guarda el correo');
    const cruza = await P.persona('Celia'); await P.sesion(cruza); const cx = `s45-x-${RUN}@example.com`;
    r = await aLaVez(`update users set email = $2 where id = $1`, [otra, cx], () => perfil.guardarPerfilTodo({ id: cruza, phone: '', lang: 'es' }, { first: 'Celia', last: 'Peña', email: cx }));
    ok(!r.ok && /otra cuenta/.test(r.msg.es), 'dos cuentas guardan el mismo correo a la vez: la segunda recibe el mismo mensaje', r);
    await P.sesion(dueno);

    // 3 · Invitar al equipo: de día y de noche
    const N = (await P.negocio('NEG-BELL', dueno)).id, D = P.D, real = { db: D.db, tx: D.tx };
    const conSms = (modo) => cargarApp('apps/web/lib/avisos.ts', { ...stubs, 'apps/web/lib/entorno.ts': { MODO_SMS: modo, ENTORNO: 'local', entornoActual: () => 'local' } });
    for (const [cuando, h, sms] of [['de día', 13, true], ['de noche', 2, false]]) {
      const con = await telDe(await P.persona('Con cuenta')), sin = `+1${telLibre()}`, R = [], c = await db.connect();
      try {
        await c.query('begin');
        // Todo lo de aquí va por esta conexión (cada tx, un punto de guardado) y al final se deshace.
        D.db = () => ({ query: (...a) => c.query(...a) });
        D.tx = async (fn) => { await c.query('savepoint s45'); try { const x = await fn(c); await c.query('release savepoint s45'); return x; } catch (e) { await c.query('rollback to savepoint s45'); throw e; } };
        await c.query(`update cities set timezone = $1 where id = 'hzl'`, [aLas(h)]);
        // Quien tiene cuenta eligió recibir también de noche: lo que contesta el panel no cambia.
        await c.query(`update users set home_city_id = 'hzl', notif_prefs = notif_prefs || '{"quiet": false}' where phone = $1`, [con]);
        for (const t of [con, sin]) {
          const i = await P.equipo.equipoInvitar(N, { kind: 'staff', name: 'Persona S45', phone: t.slice(2), role: 'Barbera' });
          const m = (await c.query(`select id::text from business_members where business_id = $1 and phone = $2`, [N, t])).rows[0].id;
          R.push([i, await P.equipo.equipoReenviar(N, m)]);
        }
        const av = (await c.query(`select (select count(*)::int from notifications n join users u on u.id = n.user_id where u.phone = $1 and n.tpl = 'equipo_invitado') as con, (select count(*)::int from phone_messages where tpl = 'equipo_invitado' and ref_id = $2) as sin`, [con, N])).rows[0];
        igual(R[0], R[1], `${cuando}: invitar y reenviar responden igual tenga o no cuenta`);
        igual(R[1], [{ ok: true, sms }, { ok: true, sms }], `${cuando}: sms = ${sms}`);
        ok(av.con === 2, `${cuando}: a la persona con cuenta le quedan sus dos avisos`, av);
        igual([await conSms('pruebas').smsLlegaAhora(sin, 'hzl'), await conSms('telnyx').smsLlegaAhora(sin, 'hzl'), await conSms('telnyx').smsLlegaAhora(con, 'hzl')], [sms, false, false], `${cuando}: sin proveedor de SMS configurado, no se dice que sale, tenga o no cuenta`);
      } finally { Object.assign(D, real); await c.query('rollback').catch(() => undefined); c.release(); }
    }

    // 4 · El rastro del Super Admin
    const equipo = await P.persona('Equipo'), s = { id: equipo, cities: [], puede: () => true };
    const filas = async (donde) => (await db.query(`select action, target_kind, city_id, after from audit_entries where actor_kind = 'staff' and actor_id = $1 and target_id = $2 order by id`, [equipo, donde])).rows;
    const nadie = telLibre(), ult = `…${nadie.slice(-4)}`;
    // Un número del que no hay ni los primeros 7 dígitos en la base (ni de una persona ni de un negocio).
    let raro; do raro = `98${String(crypto.randomInt(1e8)).padStart(8, '0')}`; while ((await q1(`select exists (select 1 from users where phone like '%' || $1 || '%') or exists (select 1 from businesses where phone like '%' || $1 || '%') as x`, [raro.slice(0, 7)])).x);
    const f = { q: raro, quien: [], est: [], mas: [], rk: null, orden: 'new', pag: 1 }, lista = (q, x = {}) => usuarios.listaUsuarios(s, { ...f, q, ...x });
    const dichos4 = async (donde) => (await filas(donde)).map((x) => x.after), u4 = (q) => ({ telefono: `…${q.slice(-4)}` });
    await lista(raro); await lista(raro);
    let L = await filas('usuarios.lista');
    ok(L.length >= 1 && L.length <= 2 && L[0].action === 'busqueda.sin_resultado', 'Usuarios: la misma búsqueda sin resultado se anota una vez por ventana', L);
    igual(L[0].after, u4(raro), 'el teléfono va con sus últimos 4');
    const base = L.length; await lista(telOtra.slice(2)); await lista(raro.slice(0, 6)); await lista('Zzyzx Marisol');
    igual((await filas('usuarios.lista')).length, base, 'con resultado, con menos de 7 dígitos o por un nombre no se anota');
    // Cada una empieza distinto: ninguna es otra a medio escribir.
    const p7 = raro.slice(0, 7), otro = (n) => (Number(raro[7]) + n) % 10, medias = `${p7}${otro(1)}`, formato = `${p7}${otro(2)}5`;
    await Promise.all([lista(medias), lista(`${raro}77`), lista(`(${formato.slice(0, 3)}) ${formato.slice(3, 6)}-${formato.slice(6)}`, { pag: 9 }), lista('ana@'), lista(`${p7}@`)]);
    const plano = (L) => L.map((x) => `${x.telefono ?? ''}|${x.correo ?? ''}`).sort();
    igual(plano((await dichos4('usuarios.lista')).slice(base)), plano([u4(medias), u4(`${raro}77`), u4(formato), { correo: 'a***@***' }, { ...u4(p7), correo: `${raro[0]}***@***` }]), 'un número a medias, con dígitos de más o con formato, y un correo a medias, se anotan');
    // Escribir tecla a tecla (la caja busca con cada pausa): una sola fila, la de lo que terminó de escribir.
    const teclear = async (x) => { const va = []; for (let i = 1; i <= x.length; i++) { va.push(buscador.buscarTodo(s, x.slice(0, i))); await dormir(40); } await Promise.all(va); };
    await teclear(raro); igual(await dichos4('buscador'), [u4(raro)], 'el buscador: escribir el número tecla a tecla deja una sola fila');
    // Con 8 dígitos antes de la «@»: tampoco queda la fila de esos dígitos a medio escribir.
    const correo = `zz${raro.slice(0, 7)}${(Number(raro[7]) + 3) % 10}@example.com`; await teclear(correo);
    igual(plano((await dichos4('buscador')).slice(1)), plano([{ telefono: `…${correo.replace(/\D/g, '').slice(-4)}`, correo: 'z***@***.com' }]), 'y un correo también, con el dominio tapado');
    // Una acción: la fila queda aunque la transacción se deshaga.
    const x = await promotores.nombrarPromotor(s, { telefono: nadie, ciudad: 'hzl', motivo: 'Prueba S45' }); ok(!x.ok, 'nombrar promotor a un número sin cuenta: no', x);
    igual((await filas('crecimiento.promotor')).map((y) => [y.city_id, y.after]), [['hzl', { telefono: ult }]], 'y queda anotado con su ciudad');
    await P.D.tx(async (c) => { await c.query('select 1'); throw new Error('se deshace'); }).finally(() => rastro.rastroSinResultado(s, { tel: `+1${nadie}` }, 's45.prueba', { ciudad: 'hzl' })).catch(() => undefined);
    igual((await filas('s45.prueba')).map((x) => [x.city_id, x.after]), [['hzl', { telefono: ult }]], `la fila queda aunque la transacción se deshaga`);
    const crudo = (await q1(`select count(*)::int as n from audit_entries where actor_id = $1 and (after::text like '%' || $2 || '%' or after::text like '%' || $3 || '%' or after::text like '%example%')`, [equipo, nadie, raro])).n;
    igual(crudo, 0, 'ninguna fila lleva el teléfono ni el correo entero');
    console.log(`✓ s45-respuestas: ${n} comprobaciones`);
  } finally {
    await P.cerrarSesiones().catch(() => undefined);
    await db.end().catch(() => undefined);
  }
})().then(() => process.exit(0), (e) => { console.error('✗', e.stack); process.exit(1); });
