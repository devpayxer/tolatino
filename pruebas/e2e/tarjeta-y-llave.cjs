// 24 dic (ADM-50 con S-65) · Las dos reglas juntas: la llave del envío la da el servidor (lib/llave-servidor.ts) y los intentos con tarjeta los cuenta la pasarela (lib/pagos/intento-tarjeta.ts).
// Un pago deja UNA sola retención viva pase lo que pase: tarjeta rechazada y luego otra, doble toque, y monto y tarjeta cambiados a la vez, sin respuesta o con el banco verificando.
// Con los archivos reales y el simulador de pagos, y los motores con el rol de la app (RLS). Cuenta retenciones, no textos. Uso: node pruebas/e2e/tarjeta-y-llave.cjs
const ENT = require('../lib/entorno.cjs'), crypto = require('crypto');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre, sql } = require('../lib/negocio-nuevo.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`); } };
const DA = cargar('apps/web/lib/db.ts'); DA.db().on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => process.exit(1)); });
const nada = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : k === '__esModule' ? true : async () => undefined) });
const STUBS = { 'apps/web/lib/db.ts': DA, 'apps/web/lib/avisos.ts': nada, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
const K = cargarApp('apps/web/lib/llave-servidor.ts', STUBS), P = cargarApp('apps/web/lib/pagos/pasarela.ts', STUBS).pasarela;
const NEG = 'boxeo-el-campeon';
// Una pantalla de pago: pide su llave, paga con ella y la cambia cuando cambia lo que se manda (llave.otra()).
function pantalla() {
  const tel = telLibre(); sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), 'Llave', 'Tarjeta', 'hzl', true)`);
  const u = sql(`select id from users where phone = '+1${tel}'`), S = { u, clave: null };
  S.abre = async () => (S.clave = (await K.darLlave(u, 'comida', NEG)).clave);
  S.otra = async () => (S.clave = (await K.darLlave(u, 'comida', NEG, { no: S.clave })).clave);
  S.paga = (l4, centavos) => { const pm = `pm_sim_visa_${l4}`; return P.retener({ centavos, comision: 100, destino: `acct_sim_${NEG}`, pm, idem: `ord-${S.clave}-${pm.slice(-24)}`, usuario: { id: u, negocio: NEG, ciudad: 'hzl' }, meta: { order: `T-${crypto.randomBytes(3).toString('hex')}` } }); };
  // La retención salió y la respuesta se perdió.
  S.corte = async (l4, c) => { await S.paga(l4, c); sql(`update card_attempts set status = 'sin_respuesta', payment_intent = null where user_id = '${u}' and status = 'retenido'`); };
  // Las retenciones de esta persona, vivas (o que el banco todavía puede dejar vivas).
  S.vivas = () => sql(`select coalesce(string_agg(s.status || ':' || s.amount_cents || ':' || right(s.card, 4), ',' order by s.created_at), '') from sim_intents s where s.status in ('requires_capture', 'requires_action')
    and (s.id in (select payment_intent from card_attempts where user_id = '${u}') or s.id in (select pi from payment_actions where user_id = '${u}') or exists (select 1 from card_attempts a where a.user_id = '${u}' and strpos(s.id, a.base_idem) > 0))`);
  return S;
}
(async () => {
  try {
    console.log('1 · Rechazada y luego otra');
    { const S = pantalla(); await S.abre(); const a = await S.paga('0002', 1500), k = S.clave, b = await S.paga('4242', 1500); ok(!a.ok && b.ok && S.vivas() === 'requires_capture:1500:4242', 'la misma llave, otra tarjeta: una retención', { a, v: S.vivas() });
      const T = pantalla(); await T.abre(); await T.paga('0002', 1500); const k1 = T.clave; await T.otra(); const c = await T.paga('4242', 1800); ok(c.ok && T.clave !== k1 && T.vivas() === 'requires_capture:1800:4242' && !!k, 'tras un «no» contestado y otro total, llave nueva: una retención', T.vivas()); }
    console.log('2 · Doble toque');
    { const S = pantalla(); await S.abre(); const r = await Promise.all([S.paga('4242', 1500), S.paga('4242', 1500), S.paga('4242', 1500)]); ok(r.some((x) => x.ok) && S.vivas() === 'requires_capture:1500:4242', 'tres toques a la vez: una retención', S.vivas());
      const T = pantalla(); await T.abre(); await Promise.all([T.paga('4242', 1500), T.abre()]); const s = await T.paga('4242', 1500); ok(s.ok && T.vivas() === 'requires_capture:1500:4242', 'y con la pantalla recargada en medio', T.vivas()); }
    console.log('3 · Sin respuesta, y cambian el monto y la tarjeta a la vez');
    { const S = pantalla(); await S.abre(); await S.corte('4242', 1500); await S.otra(); const b = await S.paga('1111', 1800); ok(b.ok && S.vivas() === 'requires_capture:1800:1111', 'se pregunta por el primero, se suelta y queda uno, por el monto nuevo', { b, v: S.vivas() });
      const T = pantalla(); await T.abre(); await T.corte('4242', 1500); await T.otra(); const d = await T.paga('4242', 1800); ok(d.ok && T.vivas() === 'requires_capture:1800:4242', 'la misma tarjeta por otro monto: uno', { d, v: T.vivas() }); }
    { const S = pantalla(); await S.abre(); await S.paga('4242', 1500); await S.otra(); const b = await S.paga('1111', 1800); ok(b.ok && S.vivas() === 'requires_capture:1800:1111', 'retenido, la compra no se guardó, y cambian los dos: uno', { b, v: S.vivas() }); }
    console.log('4 · El banco verificando, y cambian el monto y la tarjeta a la vez');
    { const S = pantalla(); await S.abre(); const a = await S.paga('3184', 1500), k = S.clave; await S.otra(); const b = await S.paga('4242', 1800); ok(a.estado === 'accion' && S.clave === k && b.ok && S.vivas() === 'requires_capture:1800:4242', 'la verificación de antes se cancela: queda uno', { b, v: S.vivas() });
      await P.simBanco(a.pi, true).catch(() => null); ok(S.vivas() === 'requires_capture:1800:4242', 'y si la persona la aprueba después en su banco, no retiene nada', S.vivas()); }
    { const S = pantalla(); await S.abre(); const a = await S.paga('3184', 1500); await P.simBanco(a.pi, true); await S.otra(); const b = await S.paga('4242', 1800); ok(b.ok && S.vivas() === 'requires_capture:1800:4242', 'ya aprobada en el banco, y cambian los dos: queda uno', { b, v: S.vivas() }); }
    { const S = pantalla(); await S.abre(); const a = await S.paga('3184', 1500); const r = await Promise.all([S.paga('4242', 1800), P.simBanco(a.pi, true)]); const z = r[0].ok ? r[0] : await S.paga('4242', 1800); ok(z.ok && S.vivas() === 'requires_capture:1800:4242', 'el banco aprueba en el mismo instante: queda uno', { r, v: S.vivas() }); }
    { const S = pantalla(); await S.abre(); const a = await S.paga('3184', 1500), b = await S.paga('3184', 1800), v = S.vivas(); ok(a.pi !== b.pi && v === 'requires_action:1800:3184', 'la misma tarjeta por otro monto: el banco verifica el nuevo y nada más', v); }
    console.log('5 · Otra persona');
    { const S = pantalla(), O = pantalla(); await S.abre(); await S.corte('4242', 1500); O.clave = S.clave; const r = await O.paga('4242', 1500); ok(!r.ok && S.vivas() === 'requires_capture:1500:4242', 'con la llave ajena no se toca ni se reusa lo de nadie', r); }
  } catch (e) { fallas++; console.log('✗', String(e.stack ?? e).slice(0, 900)); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${fallas ? 'FALLA' : 'OK'}`); process.exit(fallas ? 1 : 0);
})();
