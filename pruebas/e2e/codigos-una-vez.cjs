// 24 dic (Seguridad · S-94) · Los códigos que salen a un teléfono, por la función única (apps/web/lib/codigos.ts) y por las rutas de entrar.
//   1 · Pedir otro anula el anterior; usar uno no deja ninguno; cada uno, solo para su fin.
//   2 · A la vez: dos usos del mismo código, uno solo entra; dos pedidos, un solo vivo.
//   3 · Los topes de intentos, por código y por teléfono.
//   4 · Para todos los fines, el de reclamar un negocio incluido.
//   5 · Entrar, por las rutas de verdad: el primer código ya no abre, el segundo abre una vez.
// Uso: node pruebas/e2e/codigos-una-vez.cjs
const ENT = require('../lib/entorno.cjs');
process.env.AUTH_SECRET = ENT.sec('AUTH_SECRET');
const { cargar } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const D = cargar('apps/web/lib/db.ts'), db = D.db(), K = cargar('apps/web/lib/codigos.ts', { './db': D });
const q = async (s, v = []) => (await db.query(s, v)).rows;
const suyos = []; const tel = () => { const t = '+1' + telLibre(); suyos.push(t); return t; };
const emite = (t, fin, codigo) => K.emitirCodigo({ tel: t, fin, huella: K.huellaCodigo(t, codigo), ip: null, canal: 'pruebas' });
const envejece = (t) => q(`update otp_codes set created_at = created_at - interval '40 seconds' where phone = $1`, [t]); // entre códigos hay una espera
const usa = (t, fin, codigo) => D.tx((c) => K.consumirCodigo(c, t, fin, codigo));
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
    const v = tel(); // dos vivos puestos a mano
    for (const [x, m] of [['444444', 5], ['555555', 1]]) await q(`insert into otp_codes (phone, purpose, code_hash, channel, created_at, expires_at) values ($1, 'login', $2, 'pruebas', now() - make_interval(mins => $3), now() + interval '5 minutes')`, [v, K.huellaCodigo(v, x), m]);
    ok(await vivos(v) === 2 && await usa(v, 'login', '555555') === 'ok' && await vivos(v) === 0 && await usa(v, 'login', '444444') === 'codigo_vencido', 'con dos vivos, usar uno apaga los dos');

    console.log('2 · A la vez');
    const c = tel(); await emite(c, 'bank_change', '666666');
    const R = await Promise.all(Array.from({ length: 6 }, () => usa(c, 'bank_change', '666666')));
    ok(R.filter((x) => x === 'ok').length === 1 && R.filter((x) => x === 'codigo_vencido').length === 5, 'seis usos a la vez del mismo código: entra uno');
    const e = tel(), P = await Promise.all(['100001', '100002', '100003'].map((x) => emite(e, 'login', x)));
    ok(P.filter((x) => x === null).length === 1 && await vivos(e) === 1, 'tres pedidos a la vez: sale uno y queda uno vivo');

    console.log('3 · Los topes');
    const g = tel(); await emite(g, 'login', '777777');
    const T = await Promise.all(Array.from({ length: 9 }, (_, i) => usa(g, 'login', `00000${i}`)));
    ok(T.filter((x) => x === 'codigo_incorrecto').length === K.MAX_INTENTOS_CODIGO && T.filter((x) => x === 'demasiados').length === 4, `nueve intentos a la vez: cuentan ${K.MAX_INTENTOS_CODIGO} y los demás no pasan`);
    ok(await usa(g, 'login', '777777') === 'demasiados', 'después, ni el bueno');
    const j = tel(); for (const [i, fin] of ['data_export', 'account_delete', 'bank_change', 'phone_change'].entries()) { await envejece(j); await emite(j, fin, '888888'); if (i < 3) for (let k = 0; k < 5; k++) await usa(j, fin, '000000'); }
    ok(await usa(j, 'phone_change', '888888') === 'demasiados', `con ${K.MAX_INTENTOS_TELEFONO_HORA} fallos en una hora, ese teléfono espera aunque el código sea nuevo y de otro fin`);

    const w = tel(); for (let i = 0; i < 3; i++) { await envejece(w); await emite(w, 'claim_call', '888888'); for (let k = 0; k < 5; k++) await usa(w, 'claim_call', '000000'); }
    await envejece(w); await emite(w, 'login', '999999'); ok(await usa(w, 'login', '999999') === 'ok', 'los fallos de quien reclama un negocio no dejan a la persona sin entrar');
    console.log('4 · Todos los fines');
    for (const fin of ['login', 'phone_change', 'account_delete', 'llavero', 'data_export', 'bank_change', 'claim_call']) {
      const t = tel(); await emite(t, fin, '123456'); await envejece(t); await emite(t, fin, '654321');
      ok(await usa(t, fin, '123456') === 'codigo_incorrecto' && await usa(t, fin, '654321') === 'ok' && await usa(t, fin, '654321') === 'codigo_vencido', `${fin}: el viejo no, el nuevo una vez`);
    }

    console.log('5 · Entrar');
    const h = tel(), api = async (ruta, b) => { const r = await fetch(ENT.B + ruta, { method: 'POST', headers: { 'content-type': 'application/json', origin: ENT.B }, body: JSON.stringify(b) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
    const c1 = (await api('/api/cuenta/codigo', { telefono: h.slice(2) })).j.codigoPrueba; await envejece(h); const c2 = (await api('/api/cuenta/codigo', { telefono: h.slice(2) })).j.codigoPrueba;
    ok(/^\d{6}$/.test(c1) && /^\d{6}$/.test(c2), 'pide dos códigos');
    const e1 = c1 === c2 ? { s: 400 } : await api('/api/cuenta/verificar', { telefono: h.slice(2), codigo: c1 }); ok(e1.s >= 400, 'con el primero no entra');
    const E = await Promise.all([1, 2].map(() => api('/api/cuenta/verificar', { telefono: h.slice(2), codigo: c2 })));
    ok(E.filter((x) => x.s === 200).length === 1, 'con el segundo, dos veces a la vez: entra una');
    ok((await q(`select count(*)::int as n from sessions s join users u on u.id = s.user_id where u.phone = $1`, [h]))[0].n === 1, 'y se abre una sola sesión');
    console.log(`\n${n} comprobaciones en verde`);
  } finally { await q(`delete from otp_codes where phone = any($1)`, [suyos]).catch(() => undefined); await db.end().catch(() => undefined); }
})().then(() => process.exit(0)).catch((e) => { console.error('✗ ' + (e.stack || e.message).slice(0, 700)); process.exit(1); });
