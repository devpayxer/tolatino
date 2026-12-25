// 24 dic (Seguridad · S-94) · Los códigos que salen a un teléfono, por la función única (apps/web/lib/codigos.ts) y por las rutas de entrar.
//   1 · Pedir otro anula el anterior del mismo aparato; usar uno no deja ninguno de esa cuenta; cada uno, solo para su fin.
//   2 · A la vez: dos usos del mismo código, uno solo entra; dos pedidos, un solo vivo.
//   3 · Los topes de intentos: por código, por aparato, por red y el techo del teléfono.
//   4 · Para todos los fines, el de reclamar un negocio incluido.
//   5 · Entrar, por las rutas de verdad: el primer código ya no abre, el segundo abre una vez.
//   6 · Dos aparatos a la vez: otro gasta intentos y envíos con el número de la persona, y ella entra igual.
// Uso: node pruebas/e2e/codigos-una-vez.cjs
const ENT = require('../lib/entorno.cjs');
process.env.AUTH_SECRET = ENT.sec('AUTH_SECRET');
const { randomUUID } = require('crypto');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const D = cargar('apps/web/lib/db.ts'), TP = cargar('apps/web/lib/topes.ts', { './db': D, './cifrado': cargar('apps/web/lib/cifrado.ts') }), db = D.db(), K = cargar('apps/web/lib/codigos.ts', { './db': D }), perfil = cargar('apps/web/lib/perfil.ts', { './db': D, './topes': TP, './cuenta': {} });
const q = async (s, v = []) => (await db.query(s, v)).rows;
const suyos = [], bloqueados = []; const tel = () => { const t = '+1' + telLibre(); suyos.push(t); return t; };
const A1 = randomUUID(); // un aparato cualquiera; las que prueban dos ponen el suyo
const emite = (t, fin, codigo, aparato = A1, ip = null) => K.emitirCodigo({ tel: t, fin, huella: K.huellaCodigo(t, codigo), aparato, ip, canal: 'pruebas' });
const envejece = (t) => q(`update otp_codes set created_at = created_at - interval '40 seconds' where phone = $1`, [t]); // entre códigos hay una espera
const usa = (t, fin, codigo, aparato = A1, ip = null) => D.tx((c) => K.gastarCodigo(c, t, fin, codigo, { aparato, ip }));
// Lo que pidieron antes ya venció: libera las plazas de vivos sin tocar los cupos ni los intentos.
const vence = (t) => q(`update otp_codes set expires_at = clock_timestamp() where phone = $1 and used_at is null`, [t]);
const vivos = async (t) => (await q(`select count(*)::int as n from otp_codes where phone = $1 and used_at is null and expires_at > now()`, [t]))[0].n;

(async () => {
  try {
    console.log('1 · Uno vivo, un uso, un fin');
    const a = tel(); await emite(a, 'login', '111111');
    ok((await emite(a, 'login', '333333'))?.codigo === 'espera' && await vivos(a) === 1, 'antes de tiempo no sale otro, y el que había sigue valiendo');
    await envejece(a); await emite(a, 'login', '222222');
    ok(await vivos(a) === 1 && await usa(a, 'login', '111111') === 'codigo_incorrecto', 'con otro pedido, el anterior deja de valer');
    ok(await usa(a, 'bank_change', '222222') === 'codigo_vencido', 'el de entrar no sirve para cambiar el banco');
    ok(await usa(a, 'login', '222222') === 'ok' && await usa(a, 'login', '222222') === 'codigo_vencido', 'el bueno sirve una vez');
    // Un solo código vivo entre los aparatos nuevos de un teléfono: el segundo espera y no le quita nada al primero.
    const v = tel(), v2 = randomUUID(); await emite(v, 'login', '444444'); await envejece(v); const nuevoV = await emite(v, 'login', '555555', v2);
    ok(nuevoV?.codigo === 'espera' && nuevoV.vivo === true && nuevoV.seg > 30 && nuevoV.seg <= 600 && await vivos(v) === 1, 'con el de un aparato nuevo vivo, otro aparato nuevo espera: el primero no se apaga');
    ok(await usa(v, 'login', '444444', randomUUID()) === 'codigo_vencido' && await usa(v, 'login', '444444', null) === 'codigo_vencido', 'el código solo vale en el aparato que lo pidió');
    ok((await emite(v, 'bank_change', '555555', v2)) === null && await vivos(v) === 2, 'otro fin tiene su plaza aparte');
    for (let k = 0; k < 5; k++) await usa(v, 'login', '000000'); await envejece(v);
    ok((await emite(v, 'login', '555555', v2)) === null && await usa(v, 'login', '555555') === 'demasiados' && await usa(v, 'login', '555555', v2) === 'ok', 'uno con sus cinco intentos gastados ya no ocupa plaza');
    ok(await usa(v, 'login', '444444') === 'codigo_vencido', 'usar uno apaga también el del otro aparato');

    console.log('2 · A la vez');
    const c = tel(); await emite(c, 'bank_change', '666666');
    const R = await Promise.all(Array.from({ length: 6 }, () => usa(c, 'bank_change', '666666')));
    ok(R.filter((x) => x === 'ok').length === 1 && R.filter((x) => x === 'codigo_vencido').length === 5, 'seis usos a la vez del mismo código: entra uno');
    const e = tel(), P = await Promise.all(['100001', '100002', '100003'].map((x) => emite(e, 'login', x)));
    ok(P.filter((x) => x === null).length === 1 && await vivos(e) === 1, 'tres pedidos a la vez: sale uno y queda uno vivo');

    const e2 = tel(), P2 = await Promise.all(['login', 'phone_change', 'account_delete', 'bank_change'].map((f) => emite(e2, f, '100004', randomUUID())));
    ok(P2.filter((x) => x === null).length === 1 && await vivos(e2) === 1, 'cuatro fines y cuatro aparatos a la vez con el mismo teléfono: sale uno');
    const red0 = '203.0.113.' + (1 + require('crypto').randomInt(250)), T0 = Array.from({ length: 26 }, () => tel()), P3 = await Promise.all(T0.map((t) => emite(t, 'login', '100005', randomUUID(), red0)));
    ok(P3.filter((x) => x === null).length === 20 && P3.filter((x) => x?.codigo === 'demasiados').length === 6, '26 teléfonos a la vez desde una red: salen 20');
    const d0 = randomUUID(), T1 = Array.from({ length: 5 }, () => tel()); for (const t of T1) await emite(t, 'login', '100006', d0);
    const P4 = await Promise.all(T1.flatMap((t) => [1, 2, 3, 4, 5].map(() => usa(t, 'login', '000000', d0))));
    ok(P4.filter((x) => x === 'codigo_incorrecto').length === K.MAX_INTENTOS_APARATO_HORA && P4.filter((x) => x === 'demasiados').length === 10, '25 intentos a la vez de un aparato en cinco teléfonos: cuentan 15');

    console.log('3 · Los topes');
    const g = tel(); await emite(g, 'login', '777777');
    const T = await Promise.all(Array.from({ length: 9 }, (_, i) => usa(g, 'login', `00000${i}`)));
    ok(T.filter((x) => x === 'codigo_incorrecto').length === K.MAX_INTENTOS_CODIGO && T.filter((x) => x === 'demasiados').length === 4, `nueve intentos a la vez: cuentan ${K.MAX_INTENTOS_CODIGO} y los demás no pasan`);
    ok(await usa(g, 'login', '777777') === 'demasiados', 'después, ni el bueno');
    // El aparato: 15 fallos entre tres teléfonos y ya no puede con el cuarto; otro aparato sí.
    const d = randomUUID(); for (let i = 0; i < 3; i++) { const t = tel(); await emite(t, 'login', '888888', d); for (let k = 0; k < 5; k++) await usa(t, 'login', '000000', d); }
    const j = tel(), d2 = randomUUID(); await emite(j, 'login', '888888', d); ok(await usa(j, 'login', '888888', d) === 'demasiados', `con ${K.MAX_INTENTOS_APARATO_HORA} fallos en una hora, ese aparato espera aunque cambie de teléfono`);
    await vence(j); await envejece(j); await emite(j, 'login', '888888', d2); ok(await usa(j, 'login', '888888', d2) === 'ok', 'y otro aparato entra con ese mismo teléfono');
    // La red: 30 fallos desde la misma dirección, con aparatos distintos.
    const red = '198.51.100.' + (1 + require('crypto').randomInt(250)); for (let i = 0; i < 6; i++) { const t = tel(), x = randomUUID(); await emite(t, 'login', '888888', x, red); for (let k = 0; k < 5; k++) await usa(t, 'login', '000000', x, red); }
    const r7 = tel(), x7 = randomUUID(); await emite(r7, 'login', '888888', x7, red); ok(await usa(r7, 'login', '888888', x7, red) === 'demasiados', `con ${K.MAX_INTENTOS_RED_HORA} fallos desde una red, un aparato nuevo de esa red espera`);
    // Pedir desde una red y adivinar desde otra no la salta.
    const x8 = randomUUID(), r8 = tel(); await emite(r8, 'login', '888888', x8, red); ok(await usa(r8, 'login', '888888', x8, '192.0.2.7') === 'demasiados', 'y probarlo desde otra red no lo cambia');
    // Una sola red no se lleva los códigos de un teléfono: 3, y desde otra red todavía sale.
    const s3 = tel(), rA = '198.18.0.' + (1 + require('crypto').randomInt(250)), rB = '198.19.0.' + (1 + require('crypto').randomInt(250)); let deRed = 0;
    for (let i = 0; i < 5; i++) { await vence(s3); await envejece(s3); if (!(await emite(s3, 'login', '888888', randomUUID(), rA))) deRed++; }
    await vence(s3); await envejece(s3); ok(deRed === 3 && (await emite(s3, 'login', '888888', randomUUID(), rB)) === null, 'desde una red salen 3 códigos por teléfono; desde otra, todavía sale');
    const s6 = tel(), blo = '2001:db8:' + require('crypto').randomInt(1, 65535).toString(16); let de6 = 0;
    for (let i = 1; i < 6; i++) { await vence(s6); await envejece(s6); if (!(await emite(s6, 'login', '888888', randomUUID(), `${blo}:7::${i}`))) de6++; }
    await vence(s6); await envejece(s6); ok(de6 === 3 && (await emite(s6, 'login', '888888', randomUUID(), `${blo}:8::1`)) === null, 'en IPv6 la red es el bloque /64: cambiar de dirección dentro de él no da más');
    // Todo lo que pueden hacer otros en una hora no llega al techo.
    const w = tel(); let fallosW = 0; for (const f of [...Array(7).fill('login'), ...Array(5).fill('claim_call')]) { const x = randomUUID(); await envejece(w); if (await emite(w, f, '888888', x)) continue; for (let k = 0; k < 6; k++) if (await usa(w, f, '000000', x) === 'codigo_incorrecto') fallosW++; }
    ok(fallosW === 40, `otros aparatos, pidiendo todo lo que pueden, fallan ${fallosW}: el teléfono sigue abierto`);
    // El techo del teléfono, puesto a mano: con los topes de pedir, otros aparatos solos no lo alcanzan.
    const z = tel(); await q(`insert into otp_codes (phone, purpose, code_hash, attempts, channel, aparato, created_at, expires_at) select $1, 'login', repeat('0', 64), 5, 'pruebas', 'x' || g, now() - interval '20 minutes', now() - interval '10 minutes' from generate_series(1, 10) g`, [z]);
    await q(`insert into otp_codes (phone, purpose, code_hash, channel, aparato, created_at, expires_at) select $1, 'login', $2, 'pruebas', aparato, now(), now() + interval '5 minutes' from otp_codes where phone = $3 order by id desc limit 1`, [z, K.huellaCodigo(z, '888888'), j]);
    ok(await usa(z, 'login', '888888', d2) === 'demasiados', `con ${K.MAX_INTENTOS_TELEFONO_HORA} fallos en una hora entre todos, ese teléfono espera`);

    console.log('4 · Todos los fines');
    for (const fin of ['login', 'phone_change', 'account_delete', 'llavero', 'data_export', 'bank_change', 'claim_call']) {
      const t = tel(), y = randomUUID(); await emite(t, fin, '123456', y); await envejece(t); await emite(t, fin, '654321', y);
      ok(await usa(t, fin, '123456', y) === 'codigo_incorrecto' && await usa(t, fin, '654321', y) === 'ok' && await usa(t, fin, '654321', y) === 'codigo_vencido', `${fin}: el viejo no, el nuevo una vez`);
    }

    console.log('5 · Entrar');
    const h = tel(), GH = randomUUID(), api = async (ruta, b, dev = GH) => { const r = await fetch(ENT.B + ruta, { method: 'POST', headers: { 'content-type': 'application/json', origin: ENT.B, ...(dev ? { cookie: `tl_dev=${dev}` } : {}) }, body: JSON.stringify(b) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
    const c1 = (await api('/api/cuenta/codigo', { telefono: h.slice(2) })).j.codigoPrueba; await envejece(h); const c2 = (await api('/api/cuenta/codigo', { telefono: h.slice(2) })).j.codigoPrueba;
    ok(/^\d{6}$/.test(c1) && /^\d{6}$/.test(c2), 'pide dos códigos');
    const e1 = c1 === c2 ? { s: 400 } : await api('/api/cuenta/verificar', { telefono: h.slice(2), codigo: c1 }); ok(e1.s >= 400, 'con el primero no entra');
    const E = await Promise.all([1, 2].map(() => api('/api/cuenta/verificar', { telefono: h.slice(2), codigo: c2 })));
    ok(E.filter((x) => x.s === 200).length === 1, 'con el segundo, dos veces a la vez: entra una');
    ok((await q(`select count(*)::int as n from sessions s join users u on u.id = s.user_id where u.phone = $1`, [h]))[0].n === 1, 'y se abre una sola sesión');

    console.log('6 · Dos aparatos con el mismo número');
    // Esa persona ya entró desde GH (paso 5). Otro aparato pide y falla con su número hasta que se le acaba.
    const otro = [1, 2, 3, 4].map(() => randomUUID()), pide = (d, t = h) => api('/api/cuenta/codigo', { telefono: t.slice(2) }, d), entra = (d, codigo, t = h) => api('/api/cuenta/verificar', { telefono: t.slice(2), codigo }, d);
    await envejece(h); const mio = await pide(GH); ok(mio.s === 200, 'la persona pide su código donde ya había entrado');
    let salidos = 0, fallos = 0, tope = 0;
    for (let i = 0; i < 7; i++) {
      await q(`update otp_codes set created_at = created_at - interval '40 seconds' where phone = $1 and not conocido`, [h]);
      const d = otro[i % 4], p = await pide(d); if (p.s !== 200) { if (p.j.error === 'demasiados') tope++; continue; }
      salidos++; const malo = p.j.codigoPrueba === '000000' ? '000001' : '000000'; const F = await Promise.all(Array.from({ length: 6 }, () => entra(d, malo))); fallos += F.filter((x) => x.j.error === 'codigo_incorrecto').length;
    }
    ok(tope >= 2 && salidos <= 5 && fallos >= 15, `otros aparatos llegan a su tope (${salidos} códigos, ${fallos} fallos)`);
    const mal = await pide(otro[0]); ok(mal.j.error === 'demasiados' && /llave de acceso/.test(mal.j.mensaje.es) && /Ayuda/.test(mal.j.mensaje.es) && /passkey/.test(mal.j.mensaje.en), 'al llegar al tope dice qué hacer, en los dos idiomas');
    ok((await entra(otro[1], mio.j.codigoPrueba)).j.ok !== true, 'el código de la persona no abre desde el otro aparato');
    ok((await entra(GH, mio.j.codigoPrueba)).s === 200, 'y ella entra con el suyo, que sigue vivo');
    await envejece(h); const mio2 = await pide(GH); ok(mio2.s === 200 && (await entra(GH, mio2.j.codigoPrueba)).s === 200, 'y puede pedir otro aunque los envíos de los demás se acabaron');
    // A la vez de verdad: el otro fallando mientras ella entra.
    await envejece(h); const mio3 = await pide(GH); const Z = await Promise.all([entra(GH, mio3.j.codigoPrueba), ...otro.map((d) => entra(d, '000000')), ...otro.map((d) => entra(d, '000001'))]);
    ok(Z[0].s === 200 && Z.slice(1).every((x) => x.s !== 200), 'a la vez: entra ella y nadie más');
    // Varios aparatos de la misma cuenta: cada uno su cupo, 10 a la hora entre todos; ni entre ellos ni uno de fuera se quitan el código.
    const [uh] = await q(`select id::text from users where phone = $1`, [h]), mios = [1, 2, 3].map(() => randomUUID());
    for (const d of mios) await q(`insert into sessions (user_id, token_hash, expires_at, device) values ($1, $2, now() + interval '1 day', $3)`, [uh.id, require('crypto').createHash('sha256').update(d).digest('hex'), d]);
    await q(`delete from otp_codes where phone = $1`, [h]);
    const V3 = await Promise.all([...mios, randomUUID(), randomUUID()].map((d, i) => emite(h, 'login', `90000${i}`, d))); await envejece(h);
    const V4 = []; for (const [i, d] of [...mios, randomUUID(), randomUUID()].entries()) { V4.push(await emite(h, 'login', `90001${i}`, d)); await envejece(h); }
    const [vv] = await q(`select count(*) filter (where conocido)::int as si, count(*) filter (where not conocido)::int as no from otp_codes where phone = $1 and used_at is null and expires_at > now()`, [h]);
    ok(V3.some((x) => x === null) && vv.si === 2 && vv.no === 1 && V4.some((x) => x?.vivo), `vivos a la vez, 3: 2 de sus aparatos y 1 de fuera (${vv.si} y ${vv.no}); los demás esperan`);
    const antes = (await q(`select id::text from otp_codes where phone = $1 and used_at is null order by otp_codes.id`, [h])).map((x) => x.id).join(), lleva = await emite(h, 'login', '900019', mios.find((_, i) => V4[i]?.vivo));
    ok(lleva?.vivo && (await q(`select id::text from otp_codes where phone = $1 and used_at is null order by otp_codes.id`, [h])).map((x) => x.id).join() === antes, 'S-116 · con las plazas llenas no se apaga el de nadie');
    await q(`delete from otp_codes where phone = $1`, [h]);
    let sal = 0; for (let i = 0; i < 15; i++) { await vence(h); await envejece(h); if (!(await emite(h, 'login', '900010', mios[i % 3]))) sal++; }
    ok(sal === 8, `entre todos los aparatos de la cuenta salen 8 a la hora del común (${sal})`);
    // La vía garantizada: con el cupo común acabado, a cada aparato conocido le queda uno por hora y 3 al día; uno solo no gasta más de la mitad del común.
    const cuarto = randomUUID(); await q(`insert into sessions (user_id, token_hash, expires_at, device) values ($1, $2, now() + interval '1 day', $3)`, [uh.id, require('crypto').createHash('sha256').update(cuarto).digest('hex'), cuarto]);
    const pasa = async (d) => { await vence(h); await envejece(h); return await emite(h, 'login', '900011', d); }, hora = (x = 61) => q(`update otp_codes set created_at = created_at - make_interval(mins => $2) where phone = $1`, [h, x]), gar = async () => (await q(`select count(*)::int as n from otp_codes where phone = $1 and garantizado`, [h]))[0].n;
    ok((await pasa(cuarto)) === null && await gar() === 1 && await usa(h, 'login', '900011', cuarto) === 'ok', 'con los 8 comunes de la hora gastados por otros, el que no ha pedido recibe el suyo, y sirve');
    ok((await pasa(cuarto))?.codigo === 'demasiados', 'en esa hora, solo uno');
    await q(`insert into otp_codes (phone, purpose, code_hash, channel, aparato, conocido, created_at, expires_at) select $1, 'login', repeat('0', 64), 'pruebas', 'z' || (g % 3), true, now() - interval '5 hours', now() - interval '4 hours' from generate_series(1, 24) g`, [h]);
    let porDia = 1; for (let i = 0; i < 5; i++) { await hora(); if (!(await pasa(cuarto))) porDia++; }
    ok(porDia === 3 && await gar() === 3, 'con los 24 comunes del día gastados, uno por hora y 3 al día por esa vía');
    await q(`delete from otp_codes where phone = $1`, [h]); let solo = 0; for (let i = 0; i < 20; i++) { if (i % 4 === 0) await hora(); if (!(await pasa(mios[0]))) solo++; }
    const [g1] = await q(`select count(*) filter (where not garantizado)::int as comun, count(*) filter (where garantizado)::int as gar from otp_codes where phone = $1`, [h]);
    ok(g1.comun === 12 && g1.gar <= 3 && solo === g1.comun + g1.gar, `un solo aparato gasta 12 de los 24 comunes del día (${g1.comun}), y luego los suyos garantizados (${g1.gar})`);
    ok((await pasa(mios[1])) === null && (await q(`select garantizado as g from otp_codes where phone = $1 order by id desc limit 1`, [h]))[0].g === false, 'y a otro de la misma cuenta le queda su parte del común');
    await q(`delete from sessions where device = $1`, [cuarto]);
    // S-116 · La vía garantizada, solo para los 5 aparatos usados más recientemente, y 6 al día entre todos los de la cuenta.
    { const D7 = Array.from({ length: 7 }, () => randomUUID()), lleno = async () => { await q(`delete from otp_codes where phone = $1`, [h]); await q(`insert into otp_codes (phone, purpose, code_hash, channel, aparato, conocido, created_at, expires_at) select $1, 'login', repeat('0', 64), 'pruebas', 'z' || (g % 3), true, now() - interval '5 hours', now() - interval '4 hours' from generate_series(1, 24) g`, [h]); };
      for (const [i, d] of D7.entries()) await q(`insert into sessions (user_id, token_hash, expires_at, device, last_seen_at) values ($1, $2, now() + interval '1 day', $3, now() + make_interval(mins => $4))`, [uh.id, require('crypto').createHash('sha256').update(d).digest('hex'), d, 10 - i]);
      await lleno(); const R = []; for (const [i, d] of D7.entries()) { if (i && i % 2 === 0) await hora(); R.push((await pasa(d)) === null); } ok(R.join() === 'true,true,true,true,true,false,false', `solo los 5 más recientes reciben el garantizado (${R.map(Number)})`);
      await q(`update sessions set signed_out_at = now(), salio_solo = false where device = $1`, [D7[0]]); ok((await pasa(D7[5])) === null && await gar() === 6, 'si se olvida uno de los 5, el siguiente entra en su lugar; y van 6');
      await hora(); ok((await pasa(D7[1]))?.codigo === 'demasiados' && await gar() === 6, 'con 6 en el día entre todos, ninguno más, aunque a ese aparato le quedaran');
      ok((await q(`select count(*)::int as n from otp_codes where phone = $1 and conocido and created_at > now() - interval '1 day'`, [h]))[0].n === 30, 'en el día, 30 en total: 24 comunes y 6 garantizados');
      await lleno(); const S = []; for (const d of D7.slice(1, 6)) S.push((await pasa(d)) === null); ok(S.filter(Boolean).length === 2, `por la vía garantizada, 2 por hora entre todos (${S.map(Number)})`);
      await lleno(); const S2 = await Promise.all(D7.slice(1, 6).map((d) => emite(h, 'login', '900012', d))); ok(S2.filter((x) => x === null).length === 2 && await vivos(h) === 2, 'cinco a la vez: salen dos, y los dos siguen vivos');
      const DV = D7.slice(1, 6).filter((_, i) => S2[i] === null);
      // Los fallos cuentan también por cuenta: 50 en la hora entre sus aparatos conocidos.
      await q(`update otp_codes set attempts = 0 where phone = $1`, [h]); await q(`insert into otp_codes (phone, purpose, code_hash, channel, aparato, conocido, attempts, used_at, created_at, expires_at) select $1, 'login', repeat('0', 64), 'pruebas', 'y' || g, true, 7, now(), now() - interval '20 minutes', now() - interval '10 minutes' from generate_series(1, 7) g`, [h]);
      ok(await usa(h, 'login', '000000', DV[0]) === 'codigo_incorrecto' && await usa(h, 'login', '900012', DV[1]) === 'demasiados', 'al llegar la cuenta a 50 fallos en la hora, otro aparato conocido con su código vivo tampoco prueba más');
      const nu = randomUUID(); await emite(h, 'login', '900013', nu); ok(await usa(h, 'login', '000000', nu) === 'codigo_incorrecto', 'y ese tope no se mezcla con el de los aparatos nuevos');
      await q(`delete from sessions where device = any($1::uuid[])`, [D7]); }
    await q(`delete from otp_codes where phone = $1`, [h]);
    // Cerrar la sesión: en su aparato sigue siendo suyo; a distancia, deja de serlo en ese momento, y el código que ya había pedido no le guarda nada.
    const conoce = async (d) => { await q(`delete from otp_codes where phone = $1`, [h]); await emite(h, 'login', '900020', d); return (await q(`select conocido from otp_codes where phone = $1`, [h]))[0].conocido; };
    const hs = await fetch(ENT.B + '/api/cuenta/codigo', { method: 'POST', headers: { 'content-type': 'application/json', origin: ENT.B, cookie: `tl_dev=${GH}` }, body: JSON.stringify({ telefono: h.slice(2) }) }).then((r) => r.json());
    const en = await fetch(ENT.B + '/api/cuenta/verificar', { method: 'POST', headers: { 'content-type': 'application/json', origin: ENT.B, cookie: `tl_dev=${GH}` }, body: JSON.stringify({ telefono: h.slice(2), codigo: hs.codigoPrueba }) });
    const gal = en.headers.getSetCookie().map((x) => x.split(';')[0]).join('; ');
    await fetch(ENT.B + '/api/cuenta/salir', { method: 'POST', headers: { origin: ENT.B, cookie: `tl_dev=${GH}; ${gal}` } });
    ok((await q(`select salio_solo from sessions where user_id = $1 and device = $2 and signed_out_at is not null order by signed_out_at desc limit 1`, [uh.id, GH]))[0]?.salio_solo === true && await conoce(GH), 'quien cierra sesión en su aparato lo conserva como conocido');
    ok(await conoce(mios[0]), 'otro aparato con la sesión abierta es conocido');
    // Desde Privacidad: una sesión vieja de ESTE aparato no le quita su trato; la de otro aparato cierra las dos que tenía y se lo quita.
    const ses = async (d) => { const th = require('crypto').randomBytes(32).toString('hex'); return { th, id: (await q(`insert into sessions (user_id, token_hash, expires_at, device) values ($1, $2, now() + interval '1 day', $3) returning id::text`, [uh.id, th, d]))[0].id }; };
    const vieja = await ses(mios[1]), aqui = await ses(mios[1]), otra = await ses(mios[0]);
    ok((await perfil.cerrarSesionOtra(uh.id, vieja.id, aqui.th)).ok && await conoce(mios[1]), 'cerrar una sesión vieja de este mismo aparato no lo vuelve nuevo');
    await conoce(mios[0]); ok((await perfil.cerrarSesionOtra(uh.id, otra.id, aqui.th)).ok && !(await q(`select 1 from sessions where user_id = $1 and device = $2 and signed_out_at is null`, [uh.id, mios[0]])).length, 'cerrar la de otro aparato cierra todas las suyas');
    await q(`insert into otp_codes (phone, purpose, code_hash, attempts, channel, aparato, created_at, expires_at) select $1, 'login', repeat('0', 64), 5, 'pruebas', 'x' || g, now() - interval '3 hours', now() - interval '2 hours' from generate_series(1, 20) g`, [h]);
    ok(await usa(h, 'login', '900020', mios[0]) === 'demasiados', 'con la sesión cerrada a distancia, el código que ya tenía pierde el trato de conocido');
    ok(!(await conoce(mios[0])), 'y el siguiente ya no sale de su cupo');
    // El tope del día: 100 fallos de aparatos nuevos los frenan a ellos, avisan al dueño y al equipo una vez, y la persona sigue entrando donde ya entró.
    await q(`delete from otp_codes where phone = $1`, [h]);
    await q(`insert into otp_codes (phone, purpose, code_hash, attempts, channel, aparato, created_at, expires_at) select $1, 'login', repeat('0', 64), case g when 1 then 4 else 5 end, 'pruebas', 'x' || g, now() - interval '3 hours', now() - interval '2 hours' from generate_series(1, 20) g`, [h]);
    const nuevo = randomUUID(), pn = await pide(nuevo), otroMas = randomUUID(); ok(pn.s === 200, 'con 99 fallos en el día, un aparato nuevo todavía pide');
    ok((await entra(nuevo, pn.j.codigoPrueba === '000000' ? '000001' : '000000')).j.error === 'codigo_incorrecto' && await (async () => { const r = await entra(nuevo, pn.j.codigoPrueba); return r.j.error === 'demasiados' && /Por hoy/.test(r.j.mensaje.es); })(), 'con el fallo 100, ni el bueno entra en el aparato nuevo');
    await envejece(h); const pn2 = await pide(otroMas); ok(pn2.j.error === 'demasiados' && /Por hoy/.test(pn2.j.mensaje.es) && /For today/.test(pn2.j.mensaje.en), 'otro aparato nuevo lee que es por hoy, en los dos idiomas');
    const pg = await pide(GH); ok(pg.s === 200 && (await entra(GH, pg.j.codigoPrueba)).s === 200, 'y la persona entra donde ya había entrado');
    // Otros gastan los 50 de la hora y los 100 del día: al que ya entró solo lo frenan los suyos (15 en una hora), y los suyos no les cuentan a los demás.
    await q(`delete from otp_codes where phone = $1`, [h]);
    const fallados = (cuantos, hace) => q(`insert into otp_codes (phone, purpose, code_hash, attempts, channel, aparato, created_at, expires_at) select $1, 'login', repeat('0', 64), 5, 'pruebas', 'y' || g || $3, now() - $3::interval, now() - $3::interval + interval '10 minutes' from generate_series(1, $2::int) g`, [h, cuantos, hace]);
    const dN = randomUUID(); await envejece(h); await emite(h, 'login', '900030', dN); await fallados(10, '20 minutes');
    ok(await usa(h, 'login', '900030', dN) === 'demasiados', 'con 50 fallos de otros en la hora, un aparato nuevo espera');
    const p50 = await pide(GH); ok(p50.s === 200 && (await entra(GH, p50.j.codigoPrueba)).s === 200, 'y el que ya había entrado entra');
    await fallados(10, '15 minutes'); await envejece(h); const p100 = await pide(GH), malo = p100.j.codigoPrueba === '000000' ? '000001' : '000000';
    ok(p100.s === 200 && (await entra(GH, malo)).j.error === 'codigo_incorrecto' && (await entra(GH, p100.j.codigoPrueba)).s === 200, 'con 100 de otros en la hora y en el día, también, y aunque se equivoque una vez');
    await q(`delete from otp_codes where phone = $1`, [h]);
    let mal15 = 0; for (let i = 0; i < 3; i++) { await envejece(h); await emite(h, 'login', '900040', mios[1]); for (let k = 0; k < 5; k++) if (await usa(h, 'login', '000000', mios[1]) === 'codigo_incorrecto') mal15++; }
    await envejece(h); await emite(h, 'login', '900040', mios[1]); ok(mal15 === 15 && await usa(h, 'login', '900040', mios[1]) === 'demasiados', 'sus propios 15 fallos en una hora sí lo frenan');
    const pt = await pide(GH); ok(pt.s === 200 && (await entra(GH, pt.j.codigoPrueba)).s === 200, 'y no frenan a otro aparato de la misma persona');
    const avisos = async (t) => (await q(`select count(*)::int as n from notifications where tpl = $1 and created_at > now() - interval '5 minutes' and (($1 = 'cuenta_intentos' and user_id = $2) or ref_id = $3)`, [t, uh.id, h.slice(-4)]))[0].n;
    const admins = (await q(`select count(*)::int as n from staff_members where role = 'admin' and status = 'active'`))[0].n;
    for (let i = 0; i < 100 && await avisos('equipo_intentos') < admins; i++) await new Promise((r) => setTimeout(r, 100)); // salen de uno en uno, sin detener a quien entra
    ok(await avisos('cuenta_intentos') === 1 && await avisos('equipo_intentos') === admins && admins > 0, `aviso al dueño (1) y a los Admins (${admins}), una vez`);
    await q(`delete from otp_codes where phone = $1`, [h]);
    const [u] = await q(`select id::text from users where phone = $1`, [h]);
    // Echar un aparato del que ya se había salido: el equipo lo olvida (uno, todos o al bloquearlo), y cambiar de número también.
    const persona = (await q(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' limit 1`))[0].id, staff = { id: persona, role: 'admin', roleName: 'Admin', cities: [], ciudadesRol: [], ciudadVista: null, colas: [], puede: () => true };
    const AU = cargarApp('apps/web/app/admin/acciones-usuarios.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/admin.ts': { staff: async () => staff, requerir: async () => staff, auditar: async () => undefined }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
      'apps/web/lib/avisos.ts': new Proxy({}, { get: () => async () => undefined }), 'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } });
    const salida = async () => { const d = randomUUID(), s = await ses(d); await q(`update sessions set signed_out_at = now(), salio_solo = true where id = $1`, [s.id]); if (!(await conoce(d))) throw new Error('ASSERT la salida propia conserva el trato'); return { d, id: s.id }; };
    const una = await salida(), ro = await AU.dispositivoAccion(u.id, una.id, 'cerrar', 'Prueba S-94'); ok(ro.ok && !(await conoce(una.d)), 'el equipo olvida un aparato del que la persona ya había salido');
    ok(!(await AU.dispositivoAccion(u.id, una.id, 'cerrar', 'Prueba S-94')).ok, 'y olvidado, no queda nada que cerrar');
    const T9 = [await salida(), await salida()], rt = await AU.cerrarSesiones(u.id, 'Prueba S-94'); ok(rt.ok && !(await conoce(T9[0].d)) && !(await conoce(T9[1].d)) && !(await conoce(GH)), '«Cerrar todas» alcanza también a esos');
    // «Olvidar» en Privacidad: sale el aparato del que ya salió, una vez; olvidado, vuelve como nuevo; ni el de otra persona ni el de aquí.
    const ol = await salida(), masV = await ses(ol.d); await q(`update sessions set signed_out_at = now(), salio_solo = true where id = $1`, [masV.id]); const esta = await ses(randomUUID()), lista = async () => (await perfil.aparatosSalidos(uh.id)).filter((x) => [ol.id, masV.id].includes(x.id)).length;
    ok(await lista() === 1, 'dos salidas del mismo aparato salen en una sola línea');
    ok(!(await perfil.olvidarAparato(randomUUID(), ol.id, esta.th)).ok && await conoce(ol.d), 'desde otra cuenta no se olvida');
    const deAqui = await ses(ol.d); ok(await lista() === 0 && !(await perfil.olvidarAparato(uh.id, ol.id, deAqui.th)).ok && await conoce(ol.d), 'el aparato desde donde se pide no sale en la lista ni se olvida'); await q(`update sessions set signed_out_at = now(), salio_solo = true where id = $1`, [deAqui.id]);
    ok((await perfil.olvidarAparato(uh.id, ol.id, esta.th)).ok && !(await conoce(ol.d)) && await lista() === 0 && !(await perfil.olvidarAparato(uh.id, ol.id, esta.th)).ok, '«Olvidar»: vuelve como nuevo, ya no sale y no queda nada que olvidar');
    // En la pantalla: más de 20 salen con «Ver más», y «Olvidar» pide confirmar. Capturas en CAP_DIR.
    { const br = await require('playwright').chromium.launch(), OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; require('fs').mkdirSync(OUT, { recursive: true });
      try {
        const de = []; for (let i = 0; i < 22; i++) de.push(await salida()); await q(`update users set first_name = 'Prueba', last_name = 'Aparatos' where id = $1`, [uh.id]);
        const crudo = require('crypto').randomBytes(32).toString('base64url'), th = require('crypto').createHash('sha256').update(crudo).digest('hex'); await q(`insert into sessions (user_id, token_hash, expires_at, device) values ($1, $2, now() + interval '1 day', $3)`, [uh.id, th, randomUUID()]);
        for (const [lang, pc] of [['en', true], ['es', false]]) {
          const cx = await br.newContext(pc ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } : { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await cx.addCookies([{ name: 'tl_s', value: crudo, url: ENT.B }, { name: 'tl_lang', value: lang, url: ENT.B }]);
          const m = await cx.newPage(), v = (l) => l.filter({ visible: true }), T = lang === 'es' ? ['Dispositivos donde ya saliste', 'Olvidar', 'Ver más'] : ['Devices you signed out of', 'Forget', 'See more'];
          await m.goto(ENT.B + '/cuenta/ajustes/privacidad'); const h2 = v(m.getByText(T[0], { exact: true })).first(); await h2.waitFor({ timeout: 20000 }); const bs = v(m.getByRole('button', { name: T[1], exact: true }));
          ok(await bs.count() === 20, `${lang}: salen 20`); await h2.evaluate((e) => e.scrollIntoView({ block: 'start' })); await m.evaluate(() => scrollBy(0, -140)); await m.screenshot({ path: OUT + `aparatos-${lang}.png` });
          await v(m.getByText(T[2], { exact: true })).last().click(); const total = (await perfil.aparatosSalidos(uh.id)).length; for (let i = 0; i < 40 && await bs.count() < total; i++) await new Promise((r) => setTimeout(r, 100)); ok(await bs.count() === total && total > 20, `${lang}: «${T[2]}» enseña los ${total}`);
          if (lang === 'es') { await bs.first().click(); await v(m.getByText(/^¿Olvidar /)).first().waitFor({ timeout: 10000 }); await m.screenshot({ path: OUT + 'aparatos-olvidar.png' }); await bs.last().click();
            for (let i = 0; i < 60 && (await perfil.aparatosSalidos(uh.id)).length === total; i++) await new Promise((r) => setTimeout(r, 200)); ok((await perfil.aparatosSalidos(uh.id)).length === total - 1, '«Olvidar» quita uno'); }
        }
      } finally { await br.close(); } }
    const bl = await salida(); bloqueados.push(bl.d); ok((await AU.dispositivoAccion(u.id, bl.id, 'bloquear', 'Prueba S-94')).ok && (await AU.dispositivoAccion(u.id, bl.id, 'desbloquear', 'Prueba S-94')).ok && !(await conoce(bl.d)), 'bloqueado y desbloqueado, vuelve como nuevo');
    const nv = await salida(), aca = await salida(), h2 = tel(), PT = cargar('apps/web/lib/perfil.ts', { './db': D, './topes': TP, './avisos': { avisarTelefono: async () => undefined }, './cuenta': { normalizarTelefono: (t) => t, consumirCodigo: async () => 'ok', dispositivo: async () => aca.d } });
    const rc = await PT.cambiarTelefono({ id: u.id, phone: h, lang: 'es' }, h2, '000000'), con2 = async (d) => { await q(`delete from otp_codes where phone = $1`, [h2]); await emite(h2, 'login', '900050', d); return (await q(`select conocido from otp_codes where phone = $1`, [h2]))[0].conocido; };
    ok(rc.ok && !(await con2(nv.d)) && await con2(aca.d), 'al cambiar de número se olvidan los demás; el aparato desde donde lo cambia, no');
    await q(`update users set phone = $2 where id = $1`, [u.id, h]); await ses(GH);
    await q(`insert into blocked_devices (device, user_id, reason, by_staff) values ($1, $2, 'prueba S-94', $2)`, [GH, u.id]); bloqueados.push(GH);
    await envejece(h); ok((await pide(GH)).s === 200 && (await q(`select conocido from otp_codes where phone = $1 order by id desc limit 1`, [h]))[0].conocido === false, 'un aparato bloqueado deja de ser conocido: pierde su cupo propio');
    ok((await emite(h, 'claim_call', '111111', GH)) === null && (await q(`select conocido from otp_codes where phone = $1 order by id desc limit 1`, [h]))[0].conocido === false, 'para reclamar un negocio no hay aparato conocido');
    const s0 = tel(), sin = await api('/api/cuenta/codigo', { telefono: s0.slice(2) }, null); ok(sin.s === 200 && (await api('/api/cuenta/verificar', { telefono: s0.slice(2), codigo: sin.j.codigoPrueba }, null)).j.error === 'codigo_vencido', 'sin la llave del aparato, el código no vale');
    console.log(`\n${n} comprobaciones en verde`);
  } finally { await q(`delete from blocked_devices where device = any($1::uuid[])`, [bloqueados]).catch(() => undefined); await q(`delete from otp_codes where phone = any($1)`, [suyos]).catch(() => undefined); await db.end().catch(() => undefined); }
})().then(() => process.exit(0)).catch((e) => { console.error('✗ ' + (e.stack || e.message).slice(0, 700)); process.exit(1); });
