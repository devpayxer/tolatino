// DE, plan cta2 parte B · El servidor del traspaso de un negocio, con los archivos REALES (traspaso, negocio-cambios, acciones-colas, purgar) contra la base de pruebas, sin
// servidor ni pantallas. Cada comprobación lleva la regla del plan (T1–T22). Datos propios; corre dos veces seguidas. Uso: node pruebas/e2e/traspaso-regla.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp, cargar } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';

let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${x === undefined ? '' : ' · ' + JSON.stringify(x).slice(0, 300)}`); } };
process.on('beforeExit', () => { console.error(`✗ no terminó: se quedó esperando algo después de ${checks} comprobaciones`); process.exit(1); });
const RUN = crypto.randomBytes(4).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const avisados = [], alNegocio = []; let avisaBien = true, smsAviso = 'enviado', stop = false;
const avisos = new Proxy({ avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); if (tpl === 'traspaso_pedido' && avisaBien) await db.query(`insert into notifications (user_id, tpl, title, body, ref_kind, ref_id, sms_status, push_status) select $1, $2, 'x', 'x', 'business', t.business_id, $3, 'sin_app' from negocio_traspasos t where t.from_user = $1 and t.owner_notified_at is null order by t.id desc limit 1`, [u, tpl, smsAviso]); return avisaBien; },
  avisarNegocio: async (b, tpl) => { alNegocio.push({ b, tpl }); return true; }, enBajaSms: async () => stop }, { get: (o, k) => o[k] ?? (k === 'then' || typeof k !== 'string' ? undefined : async () => true) });
const CIF = cargar('apps/web/lib/cifrado.ts');
// El código del SMS: el doble guarda uno conocido en otp_codes con la huella de verdad (lib/cuenta.ts no se puede cargar sin una petición de Next).
const codigos = new Map();
class ErrorCuenta extends Error { constructor(c) { super(c); this.codigo = c; } }
const cuentaDoble = {
  ErrorCuenta, normalizarTelefono: (t) => { const d = String(t).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? `+1${d}` : null; }, mismoOrigen: async () => true, dispositivo: async () => null,
  pedirCodigo: async (tel, para, negocio) => { codigos.set(`${tel}|${para}`, '246810'); codigos.set('negocio', negocio); return { reenviarEn: 30 }; },
  consumirCodigo: async (c, tel, para, cod) => { const k = `${tel}|${para}`; if (!codigos.has(k)) return 'codigo_vencido'; if (codigos.get(k) !== cod) return 'codigo_incorrecto'; codigos.delete(k); return 'ok'; },
};
const sms = []; let smsFalla = false;
const SESION = { staff: null };
const STUBS = {
  'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/cuenta.ts': cuentaDoble,
  'apps/web/lib/sms/codigo.ts': { smsTraspaso: async (tel, enlace) => { sms.push({ tel, code: enlace.split('/').pop() }); if (smsFalla) throw new Error('proveedor caído'); } },
  'apps/web/lib/pagos-banco.ts': { aplicarPausaEnStripe: async () => true }, 'apps/web/lib/correo/recibos.ts': { reciboPro: async () => undefined },
  'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, requerir: async () => SESION.staff, auditar: async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]) },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const sin = (k) => { const x = { ...STUBS }; delete x[k]; return x; };
const equipo = (id, role = 'admin') => ({ id, role, roleName: role, cities: [], ciudadesRol: [], ciudadVista: null, colas: ['cambio'], puede: () => true });
const persona = async (n) => { const tel = await require('../lib/telefono-libre.cjs').telNuevo(q1); return { tel, id: (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Traspaso', 'hzl', true) returning id::text`, [tel, n])).id }; };
let nb = 0;
const negocio = async (u, st = 'active') => {
  const id = `trasp-${RUN}-${++nb}`;
  await db.query(`insert into businesses (id, city_id, category_id, name, status, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', $2, $3, $4)`, [id, `Traspaso ${RUN} ${nb}`, st, u.id]);
  await db.query(`insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access) values ($1, $2, 'owner', 'active', 'Dueña', $3, '{all}')`, [id, u.id, u.tel]);
  return id;
};
const portero = async (b, u, n) => { const id = (await q1(`insert into door_staff (business_id, city_id, display_name, phone_enc, phone_hash, phone_last4, scope, invite_code, invite_expires_at, invited_by, status) values ($1, 'hzl', $2, $3, $4, $5, 'all', $6, now() + interval '1 day', $7, 'invited') returning id`, [b, n, CIF.cifrar(u.tel), CIF.huella(u.tel), u.tel.slice(-4), Array.from({ length: 6 }, () => 'ABCDEFGHJK'[crypto.randomInt(10)]).join(''), u.id])).id; await db.query(`update door_staff set status = 'active', user_id = $2, accepted_at = now(), invite_code = null where id = $1`, [id, u.id]); };
// Una renovación de Pro que el banco de `u` pidió confirmar (la de verdad: su intención, su verificación y el intento del simulador en ese estado).
let nv = 0;
const verif = async (b, u, st) => {
  const pi = `pi_sim_v${RUN}${++nv}`, idem = `sub-${b}-v${nv}`, pm = 'pm_sim_visa_4242_x';
  await db.query(`insert into subscriptions (business_id, status, card_pm, payer_user_id, current_period_end) values ($1, 'active', $2, $3, now() + interval '20 days') on conflict (business_id) do update set status = 'active', card_pm = $2, payer_user_id = $3, current_period_end = now() + interval '20 days'`, [b, pm, u.id]);
  await db.query(`insert into subscription_charges (business_id, city_id, period_start, cycle, amount_cents, pm, payer_user_id, idem_key) values ($1, 'hzl', now(), 'month', 3000, $2, $3, $4)`, [b, pm, u.id, idem]);
  await db.query(`update subscription_charges set status = 'action', sent_at = now(), stripe_pi = $2 where idem_key = $1`, [idem, pi]);
  await db.query(`insert into sim_intents (id, amount_cents, captured_cents, destination, status, card) values ($1, 3000, $2, 'plataforma', $3, $4)`, [pi, st === 'succeeded' ? 3000 : 0, st, pm]);
  await db.query(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at) values ($1, $2, $2, $3, $4, 'hzl', 'renovacion', 3000, $5, now() + interval '3 days')`, [pi, idem, u.id, b, pm]);
  return pi;
};
const estadoPi = (pi) => q1(`select a.status as a, s.status as s, s.captured_cents as c, s.refunded_cents as r from payment_actions a join sim_intents s on s.id = a.pi where a.pi = $1`, [pi]);
const dueno = async (b) => (await q1(`select owner_user_id::text as d from businesses where id = $1`, [b])).d;
const fila = (b) => q1(`select * from negocio_traspasos where business_id = $1 order by id desc limit 1`, [b]);
const caso = async (cs) => (await q1(`select id::text from queue_items where subject_kind = 'sensitive_change' and subject_id = $1`, [cs]))?.id;

(async () => {
  try {
    const T = cargarApp('apps/web/lib/traspaso.ts', STUBS), AC = cargarApp('apps/web/app/admin/acciones-colas.ts', STUBS);
    const pedir = async (u, b, tel, cod = '246810') => { await T.pedirCodigoTraspaso(u.id, b); return T.pedirTraspaso(u.id, b, { telefono: tel }, cod); };
    const code = () => sms[sms.length - 1].code;
    const pasan72 = (b) => db.query(`update negocio_traspasos set owner_notified_at = now() - interval '73 hours' where business_id = $1 and status = 'accepted'`, [b]);
    const NC = cargarApp('apps/web/lib/negocio-cambios.ts', STUBS);
    const ADM = await persona('Admin');
    const DU = await persona('Dueña'), RE = await persona('Recibe'), OT = await persona('Otra'), B = await negocio(DU);

    console.log('1 · Pedir');
    const ajeno = await T.pedirCodigoTraspaso(OT.id, B), nada = await T.pedirCodigoTraspaso(OT.id, 'no-existe-nunca');
    ok(!ajeno.ok && JSON.stringify(ajeno) === JSON.stringify(nada), 'T1 · el negocio de otro contesta lo mismo que uno que no existe', { ajeno, nada });
    let r = await pedir(DU, B, DU.tel); ok(!r.ok && /tu teléfono/.test(r.mensaje.es), 'T6 · a su propio teléfono, no', r);
    r = await pedir(DU, B, RE.tel, '000000'); ok(!r.ok && !(await fila(B)), 'T4 · con el código malo no nace', r);
    await db.query(`update businesses set status = 'suspended' where id = $1`, [B]); r = await pedir(DU, B, RE.tel); ok(!r.ok, 'T2 · suspendido, no', r);
    await db.query(`update businesses set status = 'active' where id = $1`, [B]);
    await db.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'phone', 'a', 'b', 'user')`, [DU.id]);
    r = await pedir(DU, B, RE.tel); ok(!r.ok && /7 días/.test(r.mensaje.es), 'T18 · a los pocos días de cambiar su teléfono, no', r);
    await db.query(`update account_changes set at = now() - interval '8 days' where user_id = $1`, [DU.id]);
    r = await pedir(DU, B, RE.tel); const conCuenta = r;
    ok(r.ok && r.t.estado === 'offered' && r.t.quien === null && r.t.l4 === RE.tel.slice(-4), 'pide: el dueño solo ve los 4 últimos', r);
    const f0 = await fila(B);
    ok(f0.code_hash === CIF.huella(code()) && !JSON.stringify(f0).includes(code()) && !JSON.stringify(f0).includes(RE.tel) && codigos.get('negocio')?.startsWith('Traspaso'), 'T8, T16 · en la base, la huella del código y el teléfono cifrado; el SMS del código lleva el negocio');
    ok(!!f0.owner_notified_at && avisados.some((x) => x.u === DU.id && x.tpl === 'traspaso_pedido'), 'el dueño recibe su aviso y consta');
    r = await pedir(DU, B, OT.tel); ok(!r.ok, 'T3 · uno vivo por negocio', r);
    const B2 = await negocio(DU), sinTel = await require('../lib/telefono-libre.cjs').telNuevo(q1), n0 = sms.length;
    smsFalla = true; r = await pedir(DU, B2, sinTel); smsFalla = false;
    const forma = (x) => Object.keys(x.t).filter((k) => x.t[k] !== null).sort().join();
    ok(r.ok && forma(r) === forma(conCuenta) && sms.length === n0 + 1, 'T5 · sin cuenta, y con el SMS caído, la misma respuesta y los mismos pasos', r);

    console.log('2 · El enlace');
    await T.cancelarTraspaso(DU.id, B2);
    let k = sms.find((x) => x.tel === RE.tel).code;
    const v0 = await T.verTraspaso(OT.id, k), v1 = await T.verTraspaso(OT.id, 'AAAAAAAAAAAAAAAA');
    ok(!v0.ok && JSON.stringify(v0) === JSON.stringify(v1) && !JSON.stringify(v0).includes(RUN), 'T8 · con otra cuenta: lo mismo que si no existe, sin decir el negocio', v0);
    ok(!(await T.aceptarTraspaso(OT.id, k)).ok && (await fila(B)).status === 'offered', 'T8 · y no lo acepta');
    for (let i = 0; i < 6; i++) await T.verTraspaso(OT.id, 'BBBBBBBBBBBBBBBB');
    ok(/Muchos intentos/.test((await T.verTraspaso(OT.id, 'BBBBBBBBBBBBBBBB')).mensaje.es), 'T7 · a los 8 malos en una hora, espera');
    await portero(B, DU, 'Dueña Puerta'); await portero(B, OT, 'Pedro Puerta');
    r = await T.verTraspaso(RE.id, k); ok(r.ok && r.v.negocio.id === B && r.v.estado === 'offered' && r.v.de === 'Dueña T.' && r.v.gente.length === 0 && r.v.cuantos.puerta === 1 && r.v.cuantos.panel === 0 && !JSON.stringify(r.v).includes('Pedro'), '15 · quien recibe ve el negocio: antes de aceptar, cuántas personas y el dueño con su inicial', r);
    await db.query(`update users set delete_at = now() + interval '30 days' where id = $1`, [RE.id]); ok(!(await T.aceptarTraspaso(RE.id, k)).ok, 'T9 · con el borrado pedido, no acepta');
    await db.query(`update users set delete_at = null where id = $1`, [RE.id]);

    console.log('3 · Aceptar y aplicar');
    const dos = await Promise.all([T.aceptarTraspaso(RE.id, k), T.aceptarTraspaso(RE.id, k)]);
    ok(dos.filter((x) => x.ok).length === 1 && (await dueno(B)) === DU.id, 'T10, T11 · dos a la vez: acepta una; el dueño no cambia', dos);
    r = await T.verTraspaso(RE.id, k); ok(r.ok && r.v.de === 'Dueña Traspaso' && r.v.gente[0]?.nombre === 'Pedro Puerta' && r.v.cuantos.puerta === 1, '15 · y los nombres, al aceptar', r);
    let f = await fila(B), Q = await caso(f.change_id);
    const cs = await q1(`select payload, requested_by::text as por from sensitive_changes where id = $1`, [f.change_id]);
    ok(f.status === 'accepted' && cs.payload.to === RE.id && cs.payload.de === DU.id && cs.payload.traspaso === String(f.id) && cs.por === DU.id && !!Q, 'entra en Cambios sensibles con las dos personas', cs);
    const deciden = async (s, si, dicho) => { SESION.staff = s; await db.query(`update queue_items set assigned_to = $2 where id = $1::bigint`, [Q, s.id]); return AC.decidirCambio(Q, si, 'Revisado con las dos personas', dicho); };
    ok(!(await deciden(equipo(DU.id), true)).ok && !(await deciden(equipo(RE.id), true)).ok, 'T11 · ninguna de las dos lo aplica');
    ok(!(await deciden(equipo(ADM.id, 'soporte'), true)).ok, 'T11 · solo un Admin');
    r = await deciden(equipo(ADM.id), true); ok(!r.ok && (await dueno(B)) === DU.id, 'T18 · antes de 72 h, no', r);
    await db.query(`update negocio_traspasos set owner_notified_at = null where id = $1`, [f.id]); r = await deciden(equipo(ADM.id), true); ok(!r.ok, 'T18 · sin que conste el aviso, tampoco', r);
    await pasan72(B); await db.query(`update negocio_traspasos set owner_notified_at = now() - interval '73 hours' where id = $1`, [f.id]);
    await db.query(`insert into subscriptions (business_id, status, card_pm, payer_user_id) values ($1, 'active', 'pm_de_la_anterior', $2) on conflict (business_id) do update set status = 'active', card_pm = 'pm_de_la_anterior', payer_user_id = $2`, [B, DU.id]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, simulated) values ($1, $2, true)`, [B, `acct_sim_${RUN}`]);
    await db.query(`insert into business_members (business_id, kind, status, display_name, phone, invite_code, invite_expires_at) values ($1, 'staff', 'invited', 'Recibe', $2, $3, now() + interval '3 days'), ($1, 'staff', 'invited', 'Ajena', $4, $5, now() + interval '3 days')`, [B, RE.tel, `a${RUN}`.slice(0, 8), OT.tel, `b${RUN}`.slice(0, 8)]);
    r = await deciden(equipo(ADM.id), true); ok(!r.ok && /ya cobra por la app/.test(JSON.stringify(r)) && (await dueno(B)) === DU.id && (await fila(B)).status === 'accepted', 'T15b · con cuenta de cobro no se aplica, y nada cambia', r);
    await db.query(`delete from stripe_accounts where business_id = $1`, [B]);
    const vP = await verif(B, DU, 'requires_action');
    r = await deciden(equipo(ADM.id), true);
    ok((await estadoPi(vP)).a === 'vencida' && (await estadoPi(vP)).s === 'canceled' && (await q1(`select status from subscription_charges where stripe_pi = $1`, [vP])).status === 'failed', '1 · lo que esperaba al banco del dueño anterior se suelta en Stripe al aplicarse', await estadoPi(vP));
    ok((await q1(`select count(*)::int as n from door_staff where business_id = $1 and status = 'active'`, [B])).n === 1, '15 · la fila de la puerta del dueño anterior se cierra; las demás siguen');
    ok(r.ok && (await dueno(B)) === RE.id && (await fila(B)).status === 'applied', 'un Admin lo aplica: cambia el dueño y el traspaso queda aplicado', r);
    const s = await q1(`select card_pm, payer_user_id from subscriptions where business_id = $1`, [B]);
    ok(s.card_pm === null && s.payer_user_id === null, 'T14 · la tarjeta del anterior deja de pagar', s);
    const M = (await db.query(`select user_id::text as u, kind, status from business_members where business_id = $1`, [B])).rows;
    ok(M.filter((x) => x.status === 'active').length === 1 && M.some((x) => x.u === RE.id && x.kind === 'owner' && x.status === 'active') && !M.some((x) => x.status === 'invited'), 'T21 · su fila invitada es la suya y la otra venció', M);
    ok(avisados.some((x) => x.u === RE.id && x.tpl === 'traspaso_aplicado') && avisados.some((x) => x.u === DU.id && x.tpl === 'biz_transferido_antes'), 'T19 · lo saben las dos personas');
    f = await fila(B); ok(f.to_phone_enc === null && f.to_phone_hash === null, 'T16 · terminado, el teléfono completo sale de la fila');
    const au = (await db.query(`select after::text as a from audit_entries where target_id = $1`, [B])).rows.map((x) => x.a).join(); ok(!au.includes(RE.tel) && !au.includes(RE.tel.slice(2)), 'T16 · la auditoría no lleva el teléfono completo');

    console.log('4 · Cancelar, rechazar y otros caminos');
    const AX0 = cargarApp('apps/web/lib/acceso-db.ts', STUBS);
    const nuevo = async (b, d, a) => { const x = await pedir(d, b, a.tel); if (!x.ok) throw new Error(x.mensaje.es); const y = await T.aceptarTraspaso(a.id, code()); if (!y.ok) throw new Error(y.mensaje.es); return fila(b); };
    const D3 = await persona('Dueño3'), A3 = await persona('Acepta3'), B3 = await negocio(D3);
    f = await nuevo(B3, D3, A3); r = await T.cancelarTraspaso(D3.id, B3);
    const ce = await q1(`select (select status from sensitive_changes where id = $1) as cs, (select status from queue_items where subject_kind = 'sensitive_change' and subject_id = $1) as qi`, [f.change_id]);
    ok(r.ok && ce.cs === 'rejected' && ce.qi === 'decided' && (await fila(B3)).status === 'canceled', 'T13 · cancelar cierra su cambio y su caso', ce);
    f = await nuevo(B3, D3, A3); Q = await caso(f.change_id); r = await deciden(equipo(ADM.id), false, 'datos');
    ok(r.ok && (await fila(B3)).status === 'rejected' && [D3, A3].every((p) => avisados.some((x) => x.u === p.id && x.tpl === 'traspaso_rechazado')) && (await dueno(B3)) === D3.id, 'T19 · rechazar lo termina y lo saben los dos', r);
    f = await nuevo(B3, D3, A3); await pasan72(B3); Q = await caso(f.change_id);
    const [x1, x2] = await Promise.all([deciden(equipo(ADM.id), true), T.cancelarTraspaso(D3.id, B3)]);
    ok(x1.ok !== x2.ok && (await dueno(B3)) === (x1.ok ? A3.id : D3.id), 'T10 · aplicar y cancelar a la vez: gana uno solo', { x1, x2 });
    const Dc5 = await persona('Dueño5'), Ac5 = await persona('Acepta5'), Bc5 = await negocio(Dc5), cobra = async (si) => db.query(si ? `insert into stripe_accounts (business_id, stripe_account_id, simulated) values ($1, 'acct_sim_5' || $2, true)` : `delete from stripe_accounts where business_id = $1 and $2 <> ''`, [Bc5, RUN]);
    await cobra(true); r = await T.pedirCodigoTraspaso(Dc5.id, Bc5); const rc5 = await T.estadoTraspaso(Dc5.id, Bc5);
    ok(!r.ok && /ya cobra por la app/.test(r.mensaje.es) && !!r.mensaje.en && rc5.ok && /ya cobra por la app/.test(rc5.freno?.es ?? ''), 'T15b · con cuenta de cobro ni se pide, y la pantalla dice por qué', { r, rc5 });
    await cobra(false); r = await pedir(Dc5, Bc5, Ac5.tel); if (!r.ok) throw new Error(r.mensaje.es); const kc5 = code(); await cobra(true); r = await T.aceptarTraspaso(Ac5.id, kc5);
    ok(!r.ok && /ya cobra por la app/.test(r.mensaje.es) && (await fila(Bc5)).status === 'offered' && !(await fila(Bc5)).change_id, 'T15b · si empezó a cobrar después de ofrecerlo, no se acepta', r);
    await cobra(false); ok((await T.aceptarTraspaso(Ac5.id, kc5)).ok, 'T15b · y sin cuenta de cobro, sí');
    await T.cancelarTraspaso(Dc5.id, Bc5); await cobra(true); r = await D.tx(async (c) => { await AX0.ponerAcceso(c, { equipo: ADM.id }); return NC.aplicarTransferencia(c, { id: Bc5, a: Ac5.id, aprobo: ADM.id }); });
    ok(!r.ok && /ya cobra por la app/.test(r.msg) && (await dueno(Bc5)) === Dc5.id, 'T15b · la transferencia que pide el equipo, tampoco', r);
    // Con el papel de la app (el que obedece los permisos de la base) y sin que quien llama declare nada: el freno la ve igual y no deja nada declarado.
    const rol = await D.tx(async (c) => { await c.query('set local role tolatino_app'); const sinVer = (await c.query(`select 1 from stripe_accounts where business_id = $1`, [Bc5])).rowCount; return { sinVer, cobra: await NC.cobraPorLaApp(c, Bc5), otro: await NC.cobraPorLaApp(c, B3), queda: (await c.query(`select 1 from stripe_accounts where business_id = $1`, [Bc5])).rowCount }; });
    ok(rol.sinVer === 0 && rol.cobra === true && rol.otro === false && rol.queda === 0, 'T15b · el freno mira como el sistema, llame quien llame', rol);
    // La cuenta de cobro que Stripe termina de crear cuando el negocio ya es de otra persona: no se guarda (y con el dueño de siempre, sí).
    const Dc6 = await persona('Dueño6c'), Ac6 = await persona('Acepta6c'), Bc6 = await negocio(Dc6); let enMedio = async () => undefined, nc = 0;
    const CB = cargarApp('apps/web/app/panel/acciones-cobros.ts', { ...STUBS, 'next/headers': { headers: async () => new Map([['host', 'x']]) }, 'apps/web/lib/cobros.ts': { actualizarCuenta: async () => undefined },
      'apps/web/lib/panel.ts': { accesoPanel: async () => ({ yo: { id: Dc6.id }, negocio: { id: Bc6, name: 'X', city_id: 'hzl' }, kind: 'owner', partes: ['all'] }) },
      'apps/web/lib/pagos/pasarela.ts': { pasarela: { modo: () => 'simulado', modoDe: () => 'simulado', cuentaCrear: async () => { await enMedio(); return `acct_sim_c${++nc}${RUN}`; }, cuentaEnlace: async (x) => `/enlace/${x}` } } });
    const cuentas = async () => (await q1(`select count(*)::int as n from stripe_accounts where business_id = $1`, [Bc6])).n;
    enMedio = async () => { await D.tx(async (c) => { await AX0.ponerAcceso(c, { equipo: ADM.id }); const z = await NC.aplicarTransferencia(c, { id: Bc6, a: Ac6.id, aprobo: ADM.id }); if (!z.ok) throw new Error(z.msg); }); };
    r = await CB.cobrosConectar(Bc6); ok(!r.ok && !r.url && (await cuentas()) === 0 && (await dueno(Bc6)) === Ac6.id, 'T15b · si el negocio cambió de dueño mientras Stripe creaba la cuenta, esa cuenta no se guarda ni da enlace', r);
    await db.query(`update businesses set owner_user_id = $2 where id = $1`, [Bc6, Dc6.id]); enMedio = async () => undefined;
    r = await CB.cobrosConectar(Bc6); ok(r.ok && !!r.url && (await cuentas()) === 1, 'T15b · con quien maneja sus cobros, sí', r);
    const D4 = await persona('Dueño4'), A4 = await persona('Acepta4'), C4 = await persona('Reclama4'), B4 = await negocio(D4);
    f = await nuevo(B4, D4, A4);
    await D.tx(async (c) => { await NC.tomarTraspasos(c, [B4]); await NC.ponerDueno(c, B4, C4.id, 'claim', ADM.id); });
    ok((await fila(B4)).status === 'canceled' && (await q1(`select status from sensitive_changes where id = $1`, [f.change_id])).status === 'rejected' && (await dueno(B4)) === C4.id, 'T19 · un cambio de dueño por otro camino cierra el traspaso y su cambio');

    const rec = avisados.find((x) => x.u === D3.id && x.tpl === 'traspaso_rechazado').v.motivo, aud = await q1(`select string_agg(reason, ' ') as r from audit_entries where target_id = $1 or target_id in (select change_id from negocio_traspasos where business_id = $1)`, [B3]);
    ok(/datos del negocio/.test(rec.es) && !!rec.en && /Revisado con las dos/.test(aud.r), '11 · las dos personas leen un motivo de la lista; el texto del equipo, solo en la auditoría', { rec, aud });

    r = await T.estadoTraspaso(DU.id, B); ok(r.ok && r.terminado?.a === 'Recibe T.' && !!r.terminado.fecha && r.t === null && r.confirmarCuenta === null && !/Traspaso/.test(JSON.stringify(r.terminado)), 'quien lo dio lo ve terminado: el negocio, a quién con su inicial y cuándo', r);
    ok(!(await T.estadoTraspaso(OT.id, B)).ok, 'otra persona, lo mismo que si no existe');
    const L36 = await T.traspasosDelNegocio(equipo(ADM.id), B), a36 = L36.find((x) => x.estado === 'applied'), l3 = (await T.traspasosDelNegocio(equipo(ADM.id), B3)).find((x) => x.estado === 'rejected');
    ok(a36?.de === 'Dueña Traspaso' && a36.a === 'Recibe Traspaso' && a36.decidio.quien === 'equipo' && a36.decidio.nombre === 'Admin Traspaso' && !!a36.termino && l3?.decidio.nombre === 'Admin Traspaso' && !JSON.stringify(L36).includes(RE.tel.slice(-4) + '"'), 'la ficha 360 dice los dos, las fechas y quién decidió, sin teléfono', { a36, l3 });
    ok(!(await T.traspasosDelNegocio({ ...equipo(ADM.id), puede: () => false }, B)).length && !(await T.traspasosDelNegocio({ ...equipo(ADM.id), cities: ['otra'] }, B)).length, 'sin ver Negocios, o en otra ciudad, nada');

    console.log('4b · Dinero: lo que esperaba al banco, las pausas y quién paga');
    const SU = cargarApp('apps/web/lib/suscripcion.ts', STUBS), VE = cargarApp('apps/web/lib/pagos/verificacion.ts', STUBS), PB = cargarApp('apps/web/lib/pagos-banco.ts', sin('apps/web/lib/pagos-banco.ts')), AD = cargarApp('apps/web/app/admin/acciones-dinero.ts', STUBS), AX = cargarApp('apps/web/lib/acceso-db.ts', STUBS);
    const D6 = await persona('Dueño6'), N6 = await persona('Nuevo6'), S6 = await persona('Silla6'), B6 = await negocio(D6);
    // La cuenta del que se va se guarda con él (1144) y no hay nada que pausar; la pausa es para la que ya es de quien llega.
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, simulated, owner_user_id) values ($1, $2, true, $3)`, [B6, `acct_sim_6${RUN}`, N6.id]);
    const m6 = (await q1(`insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access) values ($1, $2, 'staff', 'active', 'Silla', $3, '{pay}') returning id::text`, [B6, S6.id, S6.tel])).id;
    await db.query(`insert into member_payout_accounts (member_id, business_id, stripe_account_id, simulated) values ($1, $2, $3, true)`, [m6, B6, `acct_sim_s${RUN}`]);
    const vb1 = await verif(B6, D6, 'requires_action');
    ok(!!(await VE.verificacionDe(D6.id, vb1)) && await SU.puedeConfirmarPro(B6, S6.id) && !(await SU.puedeConfirmarPro(B6, OT.id)), '1, 4 · paga el dueño o quien tiene el permiso de cobros; nadie más');
    const deDueno = [], cambia = (b, a) => D.tx(async (c) => { await AX.ponerAcceso(c, { equipo: ADM.id }); await NC.tomarTraspasos(c, [b]); deDueno.push(...await NC.ponerDueno(c, b, a.id, 'claim', ADM.id)); return (await c.query(`select acceso_texto() as t`)).rows[0].t; });
    ok((await cambia(B6, N6)) === `equipo:${ADM.id}`, '7 · ponerDueno devuelve la declaración de quien llama');
    ok(!(await VE.verificacionDe(D6.id, vb1)) && !(await VE.confirmarVerificacion(D6.id, vb1)).ok && !(await VE.simularBanco(D6.id, vb1, true)).ok && (await estadoPi(vb1)).s === 'requires_action', '1 · el dueño anterior ya no la ve ni la confirma');
    await SU.barrerVerificacionesDelAnterior(B6);
    ok((await estadoPi(vb1)).a === 'vencida' && (await estadoPi(vb1)).s === 'canceled', '1 · si aquello falló, el barrido la suelta', await estadoPi(vb1));
    const vb2 = await verif(B6, D6, 'succeeded'); await db.query(`update subscriptions set payer_user_id = null, card_pm = null, status = 'past_due', next_attempt_at = now() - interval '1 minute', current_period_end = now() - interval '1 day' where business_id = $1`, [B6]);
    await SU.procesar(B6);
    const e2 = await estadoPi(vb2), g2 = await q1(`select status, review_id from gateway_refunds where stripe_id = $1`, [vb2]), s2 = await q1(`select status, failed_attempts as n from subscriptions where business_id = $1`, [B6]);
    ok(e2.a === 'vencida' && e2.r === e2.c && g2?.status === 'done' && g2.review_id === null && !!(await q1(`select 1 from money_alerts where kind = 'charge_unapplied' and business_id = $1`, [B6])), '1 · lo que Stripe ya le cobró se devuelve, una vez, con su alerta', { e2, g2 });
    ok(s2.status === 'past_due' && s2.n === 1, '1 · y no da ni un día de Pro: el intento cuenta como fallido', s2);
    await SU.completarRenovacion(B6, vb2); ok((await estadoPi(vb2)).r === e2.r, '1 · el webhook que llega después no devuelve otra vez');
    const idp = (await q1(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, auto_renew) values ($1, 'NEG-FOOD', 'hzl', now() - interval '8 days', now() - interval '1 hour', 'week', 'activo', 1500, $2, false) returning id::text`, [B6, D6.id])).id;
    const kp = `pat-negocio-renov-${idp}`, pp = `pi_sim_p${RUN}`;
    await db.query(`insert into offsession_charges (kind, ref_id, purpose, business_id, city_id, payer_user_id, amount_cents, pm, idem_key, detail) values ('patrocinio_negocio', $1, 'renovacion', $2, 'hzl', $3, 1500, 'pm_sim_visa_4242_x', $4, '{}')`, [idp, B6, D6.id, kp]);
    await db.query(`update offsession_charges set sent_at = now() where idem_key = $1`, [kp]);
    await db.query(`insert into sim_intents (id, amount_cents, captured_cents, destination, status, card) values ($1, 1500, 1500, 'plataforma', 'succeeded', 'pm_sim_visa_4242_x')`, [pp]);
    await db.query(`insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at) values ($1, $2, $2, $3, $4, 'hzl', 'patrocinio', 1500, 'pm_sim_visa_4242_x', now() + interval '5 hours')`, [pp, `${kp}-cobro`, D6.id, B6]);
    await SU.soltarVerificacionesDelAnterior(B6, N6.id);
    const sp = await q1(`select status, (select count(*)::int from sponsorships n where n.renewed_from = s.id) as n from sponsorships s where id = $1::bigint`, [idp]);
    ok(sp.status === 'terminado' && sp.n === 0 && (await q1(`select status from gateway_refunds where stripe_id = $1`, [pp]))?.status === 'done' && (await q1(`select last_error as e from offsession_charges where idem_key = $1`, [kp])).e === 'devuelto', '1 · la renovación de un patrocinio que confirmó el anterior no se aplica: se devuelve', sp);

    const pausa = async () => q1(`select (select payouts_paused from stripe_accounts where business_id = $1) as neg, (select payouts_paused from member_payout_accounts where business_id = $1) as silla`, [B6]);
    ok(deDueno.some((x) => x.uid === N6.id && x.tpl === 'traspaso_cuenta_cobro'), 'T19 · el nuevo dueño sabe que su cuenta de cobro lo espera');
    let p6 = await pausa(); ok(p6.neg === true && p6.silla === false, '3 · la pausa por cambio de dueño no toca las sillas', p6);
    await db.query(`update businesses set status = 'suspended', status_reason = 'x' where id = $1`, [B6]); await PB.pausaPorEstado(B6); p6 = await pausa();
    ok(p6.silla === true && !alNegocio.some((x) => x.b === B6 && x.tpl === 'pay_hold'), '3, 5 · la suspensión sí; y no se avisa otra vez de una pausa que ya había', p6);
    await db.query(`update businesses set status = 'active' where id = $1`, [B6]); const pe = await PB.pausaPorEstado(B6); p6 = await pausa();
    ok(pe.pausados && p6.neg && !p6.silla && !alNegocio.some((x) => x.b === B6 && x.tpl === 'pay_resume'), '5 · al restaurar sigue en pausa por el cambio de dueño y no se dice «reanudados»', { pe, p6 });
    SESION.staff = equipo(ADM.id); const mp = await AD.pagosPausar(B6, false, 'Probando'); ok(!mp.ok && /cambió el dueño/.test(mp.mensaje) && !/suspendido/.test(mp.mensaje), '2 · el mensaje dice la causa verdadera', mp);
    SESION.staff = { ...equipo(ADM.id), puede: () => false }; const m0 = await AD.pausaTraspasoQuitar(B6, 'Confirmado por teléfono'); SESION.staff = equipo(ADM.id);
    ok(!m0.ok && !(await AD.pausaTraspasoQuitar(B6, '')).ok && (await AD.pausaTraspasoQuitar(B6, 'Confirmado por teléfono')).ok && !(await pausa()).neg && alNegocio.some((x) => x.b === B6 && x.tpl === 'pay_resume'), '2 · el equipo la quita con permiso y motivo');
    await db.query(`insert into payout_holds (business_id, cause, reason) values ($1, 'traspaso', 'prueba')`, [B6]);
    // S-96 · Con una devolución a un cliente sin terminar no la quita ni el dueño nuevo ni el equipo (un Admin, solo en dos pasos y con sus cifras delante).
    const op6 = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, pay_mode, details, client_key) select $3, 'appointment', city_id, id, $2::uuid, 'cancelled', 'app', '{}', gen_random_uuid() from businesses where id = $1 returning id::text`, [B6, D6.id, `C-${crypto.randomInt(1e8, 1e9)}`])).id;
    const pg6 = (await q1(`insert into payments (operation_id, business_id, user_id, city_id, kind, method, status, amount_cents, fee_cents, captured_at, stripe_payment_intent) select $4::bigint, id, $2::uuid, city_id, 'full', 'card', 'captured', 2000, 0, now(), $3 from businesses where id = $1 returning id::text`, [B6, D6.id, `pi_sim_s96${RUN}`, op6])).id;
    const rf6 = (await q1(`insert into refunds (payment_id, amount_cents, initiated_by, status, reason, idem_key) values ($1::bigint, 2000, 'business', 'pending', 'prueba', $2) returning id::text`, [pg6, `prueba-s96-${RUN}`])).id;
    const n6 = await T.confirmarCuentaCobro(N6.id, B6), a6 = await AD.pausaTraspasoQuitar(B6, 'Confirmado por teléfono');
    ok(!n6.ok && /devoluci/.test(n6.mensaje.es) && /refund/.test(n6.mensaje.en) && !a6.ok && a6.segunda?.n === 1 && (await pausa()).neg, 'S-96 · con una devolución sin terminar, la pausa por cambio de dueño se queda', { n6, a6 });
    await db.query(`update refunds set status = 'done' where id = $1::bigint`, [rf6]);
    ok((await pausa()).neg && !(await T.confirmarCuentaCobro(D6.id, B6)).ok && (await T.confirmarCuentaCobro(N6.id, B6)).ok && !(await pausa()).neg, 'T15 · solo el nuevo dueño la confirma, y los envíos siguen');
    const pm6 = `pm_sim_visa_4242_${RUN}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '4242', '12/30', true, true)`, [S6.id, pm6]);
    await db.query(`update subscriptions set status = 'ended', ended_at = now() - interval '1 day', next_attempt_at = null where business_id = $1`, [B6]);
    await db.query(`update business_members set panel_access = '{page}' where id = $1`, [m6]); r = await SU.seguirConPro(B6, S6.id, pm6, 'year', { total: 99999 }); ok(!r.ok && /ya no maneja los cobros/.test(r.msg.es), '4 · del equipo sin el permiso de cobros, no paga', r);
    await db.query(`update business_members set panel_access = '{pay}' where id = $1`, [m6]);
    r = await SU.seguirConPro(B6, S6.id, pm6, 'month', { total: 99999 }); ok(r.ok && (await q1(`select status from subscriptions where business_id = $1`, [B6])).status === 'active', '4 · con el permiso de cobros paga Pro', r);

    console.log('4b2 · Dinero: Stripe contesta tarde, antes y después del cambio de dueño');
    const PAT = cargarApp('apps/web/lib/patrocinio.ts', STUBS), PEV = cargarApp('apps/web/lib/patrocinio-evento.ts', STUBS), CF = cargarApp('apps/web/lib/cobro-fuera.ts', STUBS), RS = cargarApp('apps/web/lib/revision-pasarela.ts', STUBS);
    const crudo = async (f) => { const k = await db.connect(); try { await k.query('begin'); await k.query('set local session_replication_role = replica'); const x = await f(k); await k.query('commit'); return x; } catch (e) { await k.query('rollback'); throw e; } finally { k.release(); } };
    const tarj = async (u, l4) => { const pm = `pm_sim_visa_${l4}_${crypto.randomBytes(4).toString('hex')}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, simulated) values ($1, $2, 'visa', $3, '12/30', true)`, [u.id, pm, l4]); return pm; };
    const ultimo = (b) => q1(`select id::text, status, last_error as err, idem_key as k, sent_at is not null as mandada from subscription_charges where business_id = $1 order by subscription_charges.id desc limit 1`, [b]);
    const sim = (k) => q1(`select id, captured_cents as c, refunded_cents as r from sim_intents where id = $1`, [`pi_sim_${k}`]);
    const otraVez = (t, id) => crudo((k) => k.query(`update gateway_checks set at = at - interval '20 minutes' where subject_kind = $1 and subject_id = $2::bigint`, [t, id]));
    const planDe = (b) => q1(`select status, failed_attempts as n from subscriptions where business_id = $1`, [b]);
    {
      const A = await persona('Antes9'), b = await negocio(A), pm = await tarj(A, '0408');
      r = await SU.seguirConPro(b, A.id, pm, 'month', { total: 99999 }); const c1 = await ultimo(b);
      ok(!r.ok && c1.status === 'pending' && c1.mandada, 'Pro: Stripe cobró y no contestó, en camino', { r, c1 });
      r = await SU.seguirConPro(b, A.id, pm, 'month', { total: 99999 }); ok((await planDe(b))?.status === 'active' && (await ultimo(b)).status === 'done' && (await sim(c1.k)).r === 0, 'antes del cambio de dueño: se termina con su llave y se aplica', r);
    }
    {
      const A = await persona('Antes10'), N = await persona('Nuevo10'), b = await negocio(A), pm = await tarj(A, '0408'), buena = await tarj(N, '4242');
      await SU.seguirConPro(b, A.id, pm, 'month', { total: 99999 }); const c1 = await ultimo(b); await cambia(b, N);
      process.env.TOLATINO_SIM_CONSULTA = 'caida'; r = await SU.seguirConPro(b, N.id, buena, 'month', { total: 99999 }); delete process.env.TOLATINO_SIM_CONSULTA;
      ok(!r.ok && (await ultimo(b)).status === 'pending' && (await planDe(b))?.status !== 'active' && (await sim(c1.k)).r === 0, 'después: si Stripe tampoco contesta la consulta, se espera sin aplicar ni cobrar otra vez', r);
      await otraVez('subscription_charges', c1.id); r = await SU.seguirConPro(b, N.id, buena, 'month', { total: 99999 });
      const c2 = await ultimo(b), s1 = await sim(c1.k);
      ok(!r.ok && c2.id === c1.id && c2.status === 'failed' && c2.err === 'devuelto' && s1.r === s1.c && (await planDe(b))?.status !== 'active' && !(await q1(`select 1 as x from subscription_events where business_id = $1 and kind = 'charged'`, [b])), 'cuando contesta que cobró: se devuelve entero, sin un día de Pro', { r, c2, s1 });
      r = await SU.seguirConPro(b, N.id, buena, 'month', { total: 99999 }); ok(r.ok && (await planDe(b)).status === 'active' && (await ultimo(b)).status === 'done', 'y el dueño nuevo paga con la suya', r);
    }
    {
      const A = await persona('Antes11'), N = await persona('Nuevo11'), b = await negocio(A), pm = await tarj(A, '0404'), buena = await tarj(N, '4242');
      await SU.seguirConPro(b, A.id, pm, 'month', { total: 99999 }); const c1 = await ultimo(b); await cambia(b, N); await SU.seguirConPro(b, N.id, buena, 'month', { total: 99999 });
      ok((await ultimo(b)).status === 'pending' && !(await sim(c1.k)), 'uno que no aparece en Stripe todavía no se da por perdido ni se vuelve a mandar');
      await crudo((k) => k.query(`update subscription_charges set created_at = created_at - interval '25 hours', sent_at = sent_at - interval '25 hours' where id = $1::bigint`, [c1.id]));
      const q = await SU.resolverCobroPro(c1.id, { origen: 'barrido' }); ok(q.quedo === 'no_llego' && !(await planDe(b))?.n && !(await sim(c1.k)), 'pasado el día, nunca llegó: queda fallida y no cuenta como un rechazo de quien paga ahora', q);
    }
    const patDe = async (b, u, pm) => (await crudo((k) => k.query(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew) values ($1, 'NEG-FOOD', 'hzl', now() - interval '7 days 1 minute', now() - interval '1 minute', 'week', 'activo', 1500, $2, $3, true) returning id::text`, [b, u.id, pm]))).rows[0].id;
    const evtDe = (b, u, pm) => crudo(async (k) => {
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ($1, 'hzl', $2, 'noche', '{"es":"Prueba traspaso","en":"Test handover"}'::jsonb, current_date + 30, 1200, 1320, 'free', 'live', now()) returning id::text`, [`tr-${crypto.randomBytes(5).toString('hex')}`, b])).rows[0].id;
      await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, listable, status) values ($1::bigint, 'hzl', now() + interval '30 days', now() + interval '30 days 2 hours', now() + interval '30 days', current_date + 30, true, 'scheduled')`, [e]);
      return (await k.query(`insert into event_sponsorships (event_id, business_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew) values ($1::bigint, $2, 'hzl', now() - interval '7 days 1 minute', now() - interval '1 minute', 'week', 'activo', 2000, $3, $4, true) returning id::text`, [e, b, u.id, pm])).rows[0].id;
    });
    for (const [que, kind, T1, crea, sigue] of [['patrocinio', 'patrocinio_negocio', 'sponsorships', patDe, PAT.renovacionConsultada], ['patrocinio de un evento', 'patrocinio_evento', 'event_sponsorships', evtDe, PEV.renovacionConsultadaEvt]]) {
      const inten = (id) => q1(`select id::text, status, last_error as err, idem_key as k from offsession_charges where kind = $1 and ref_id = $2 order by offsession_charges.id desc limit 1`, [kind, id]);
      const patro = (id) => q1(`select status, (select count(*)::int from ${T1} n where n.renewed_from = s.id) as n from ${T1} s where id = $1::bigint`, [id]);
      const A = await persona('AntesP'), N = await persona('NuevoP'), b = await negocio(A), id = await crea(b, A, await tarj(A, '0408'));
      await sigue(id); const i1 = await inten(id); ok(i1?.status === 'pending' && (await patro(id)).status === 'activo', `${que}: la renovación en camino`, i1);
      await cambia(b, N); process.env.TOLATINO_SIM_CONSULTA = 'caida'; await sigue(id); delete process.env.TOLATINO_SIM_CONSULTA;
      ok((await inten(id)).status === 'pending' && (await patro(id)).n === 0, `${que}: cambió el dueño y no se sabe: se espera`);
      await otraVez('offsession_charges', i1.id); await sigue(id);
      const i2 = await inten(id), p2 = await patro(id), s2p = await sim(i1.k); ok(i2.status === 'failed' && i2.err === 'devuelto' && p2.status === 'terminado' && p2.n === 0 && s2p.r === s2p.c, `${que}: Stripe la había cobrado: se devuelve y no renueva`, { i2, p2, s2p });
      // Pagó alguien del equipo que después pierde el permiso de cobros (el dueño es el mismo): igual, se devuelve.
      const D3 = await persona('DuenaR'), E3 = await persona('EquipoR'), b3 = await negocio(D3);
      await db.query(`insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access) values ($1, $2, 'staff', 'active', 'Cobros', $3, '{pay}')`, [b3, E3.id, E3.tel]);
      const id3 = await crea(b3, E3, await tarj(E3, '0408')); await sigue(id3); const j1 = await inten(id3);
      await db.query(`update business_members set panel_access = '{page}' where business_id = $1 and user_id = $2`, [b3, E3.id]); await sigue(id3);
      const j2 = await inten(id3), s3r = await sim(j1.k); ok(j1.status === 'pending' && j2.status === 'failed' && j2.err === 'devuelto' && (await patro(id3)).n === 0 && s3r.r === s3r.c, `${que}: quien pagó perdió el permiso de cobros: se devuelve y no renueva`, { j1, j2, s3r });
      // El patrocinio ya terminó cuando cambia el dueño: tampoco se vuelve a mandar.
      const A2 = await persona('AntesQ'), b2 = await negocio(A2), id2 = await crea(b2, A2, await tarj(A2, '0404'));
      await sigue(id2); await crudo((k) => k.query(`update ${T1} set status = 'terminado', end_kind = 'vencio', ended_at = now() where id = $1::bigint`, [id2])); await cambia(b2, N);
      const i3 = await inten(id2); await PAT.terminarRenovacionSuelta(await CF.intencion(i3.id));
      ok((await inten(id2)).status === 'pending' && !!(await q1(`select 1 as x from gateway_checks where subject_kind = 'offsession_charges' and subject_id = $1::bigint`, [i3.id])) && !(await sim(i3.k)), `${que} ya terminado: se pregunta, no se manda otra vez`);
    }
    {
      // La verificación de quien puede pagar no se suelta; la de quien perdió el permiso al cambiar el dueño, sí.
      const A = await persona('Antes12'), E = await persona('Equipo12'), b = await negocio(A);
      await db.query(`insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access) values ($1, $2, 'staff', 'active', 'Cobros', $3, '{pay}')`, [b, E.id, E.tel]);
      const suya = await verif(b, E, 'requires_action'), N = await persona('Nuevo12'); await SU.barrerVerificacionesDelAnterior(b);
      ok((await estadoPi(suya)).a === 'pendiente' && (await estadoPi(suya)).s === 'requires_action', 'la de alguien del equipo con el permiso de cobros sigue', await estadoPi(suya));
      await cambia(b, N); await SU.soltarVerificacionesDelAnterior(b, N.id); // S-71 (1246): al cambiar el dueño, las partes de los demás quedan vacías hasta que él decida
      ok((await estadoPi(suya)).a === 'vencida' && (await estadoPi(suya)).s === 'canceled', 'al cambiar el dueño pierde el permiso, y la suya también se suelta', await estadoPi(suya));
      const b2 = await negocio(A); await db.query(`insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access) values ($1, $2, 'staff', 'active', 'Cobros', $3, '{pay}')`, [b2, E.id, E.tel]);
      const s3 = await verif(b2, E, 'requires_action'); await cambia(b2, E); await SU.soltarVerificacionesDelAnterior(b2, E.id); await SU.barrerVerificacionesDelAnterior(b2);
      ok((await estadoPi(s3)).a === 'pendiente', 'y la del dueño nuevo también', await estadoPi(s3));
      await db.query(`update business_members set panel_access = '{page}' where business_id = $1 and user_id = $2`, [b, E.id]); await SU.barrerVerificacionesDelAnterior(b);
      ok((await estadoPi(suya)).a === 'vencida' && (await estadoPi(suya)).s === 'canceled', 'cuando pierde el permiso, el barrido la suelta', await estadoPi(suya));
      // La devolución que Stripe rechazó: la siguiente va con otra llave, y nunca dos vivas.
      const pv = await verif(b, N, 'succeeded'), cg = await ultimo(b), an = () => D.tx((c) => RS.anotarDevolucionSinAplicar(c, { t: 'subscription_charges', id: cg.id, pi: pv, monto: 3000, negocio: b, ciudad: 'hzl' }));
      const [d1, d1b] = await Promise.all([an(), an()]); ok(!!d1 !== !!d1b, 'dos a la vez: una sola devolución viva', { d1, d1b });
      await db.query(`update gateway_refunds set status = 'failed', last_error = 'rechazada' where id = $1::bigint`, [d1 ?? d1b]);
      const d2 = await an(), d3 = await an(), L2 = (await db.query(`select status, idem_key as k from gateway_refunds where stripe_id = $1 order by id`, [pv])).rows;
      ok(!!d2 && d3 === null && L2.length === 2 && L2[1].k === `${L2[0].k}-r1` && (await RS.ejecutarDevolucionSobra(d2)) === 'done' && (await an()) === null && (await estadoPi(pv)).r === 3000, 'si Stripe dijo que no, el reintento avanza con otra llave y devuelve una vez', L2);
      await db.query(`update payment_actions set status = 'vencida' where pi = $1`, [pv]);
    }

    console.log('4c · Candados, avisos, STOP, vencidos y cuentas');
    const D7 = await persona('Dueño7'), A7 = await persona('Acepta7'), B7 = await negocio(D7);
    smsAviso = 'baja'; r = await pedir(D7, B7, A7.tel); ok(r.ok && !(await fila(B7)).owner_notified_at, '13 · un aviso que solo quedó en la campana no empieza las 72 h', r);
    const k7 = await db.connect(); let cancela;
    try {
      await k7.query('begin'); await k7.query(`select 1 from businesses where id = $1 for update`, [B7]);
      cancela = T.cancelarTraspaso(D7.id, B7); await new Promise((z) => setTimeout(z, 600));
      const c7 = (await k7.query(`insert into sensitive_changes (type, target_kind, target_id, city_id, payload, reason, requested_by) values ('transferOwner', 'business', $1, 'hzl', '{}', 'prueba', $2) returning id`, [B7, D7.id])).rows[0].id;
      await k7.query(`update negocio_traspasos set status = 'accepted', to_user = $2, change_id = $3, accepted_at = now() where business_id = $1 and status = 'offered'`, [B7, A7.id, c7]); await k7.query('commit');
      r = await cancela; ok(r.ok && (await fila(B7)).status === 'canceled' && (await q1(`select status from sensitive_changes where id = $1`, [c7])).status === 'rejected', '6 · un cambio que nació mientras se esperaba: empieza otra vez y lo cierra también', r);
    } finally { await k7.query('rollback').catch(() => undefined); k7.release(); }
    f = await nuevo(B7, D7, A7); await db.query(`update users set status = 'suspended', status_until = now() + interval '5 days' where id = $1`, [D7.id]);
    const COL7 = cargarApp('apps/web/lib/admin-colas.ts', STUBS), t7 = (await COL7.caso(equipo(ADM.id), await caso(f.change_id))).cambioNeg.traspaso;
    ok(t7.sinAviso === true && t7.cuentaDe === 'suspended' && t7.cuentaA === 'active', '12, 13 · la cola dice que no salió aviso y cómo está cada cuenta', t7);
    smsAviso = 'enviado'; await pasan72(B7); Q = await caso(f.change_id); r = await deciden(equipo(ADM.id), true); ok(!r.ok && /suspendida/.test(r.mensaje) && (await dueno(B7)) === D7.id, '12 · con la cuenta del dueño suspendida no se aplica', r);
    await db.query(`update users set status = 'active', status_until = null where id = $1`, [D7.id]); await T.cancelarTraspaso(D7.id, B7);
    const D8 = await persona('Dueño8'), A8 = await persona('Acepta8'), B8 = await negocio(D8);
    await pedir(D8, B8, A8.tel); await db.query(`update users set status = 'banned' where id = $1`, [D8.id]); ok(!(await T.aceptarTraspaso(A8.id, code())).ok, '12 · ni se acepta el de una cuenta bloqueada'); await db.query(`update users set status = 'active' where id = $1`, [D8.id]);
    await db.query(`update negocio_traspasos set expires_at = now() - interval '1 minute' where business_id = $1`, [B8]); await T.barrerTraspasos(B8); f = await fila(B8);
    ok(f.status === 'expired' && f.to_phone_enc === null && f.to_phone_hash === null && f.code_hash === null, '9 · lo que nadie aceptó vence en el barrido y suelta el teléfono y las huellas', f);
    await pedir(D8, B8, A8.tel); await db.query(`update users set delete_at = now() - interval '1 minute' where id = $1`, [A8.id]); await cargarApp('apps/web/lib/datos/purgar.ts', STUBS).purgarCuenta(A8.id); f = await fila(B8);
    ok(f.status === 'expired' && f.to_phone_hash === null && !avisados.some((x) => x.u === D8.id && x.tpl === 'traspaso_cerrado'), '9 · al purgar una cuenta vence lo ofrecido a su teléfono, sin decirle al dueño que ahí había una', f);
    const F9 = await persona('Doble9'), A9 = await persona('Acepta9'); f = await nuevo(B8, D8, A9);
    const FU = cargarApp('apps/web/lib/datos/fusionar.ts', STUBS), fu = await D.tx((c) => FU.fusionar(c, { desde: A9.id, hacia: F9.id, pidio: OT.id, aprobo: ADM.id, motivo: 'Es la misma persona', cambio: null }));
    ok(fu.ok && (await fila(B8)).status === 'canceled' && (await fila(B8)).end_reason === 'cuenta_fusionada' && fu.avisos.some((x) => x.uid === F9.id) && fu.avisos.some((x) => x.uid === D8.id), '16 · fusionar la cuenta de una de las dos cierra el traspaso y lo saben', fu.ok ? fu.avisos : fu);
    const mandados = [], SC = cargarApp('apps/web/lib/sms/codigo.ts', { ...sin('apps/web/lib/sms/codigo.ts'), 'apps/web/lib/sms/index.ts': { enviarSms: async (x) => { mandados.push(x); return null; } } });
    stop = true; await SC.smsTraspaso(A7.tel, '/traspaso/x', 'es'); stop = false; const n10 = mandados.length; await SC.smsTraspaso(A7.tel, '/traspaso/x', 'es'); ok(n10 === 0 && mandados.length === 1, '10 · a un teléfono que pidió STOP no le sale; a los demás, sí');

    console.log('5 · La cuenta que se borra');
    const D5 = await persona('Dueño5'), A5 = await persona('Acepta5'), B5 = await negocio(D5);
    f = await nuevo(B5, D5, A5);
    await db.query(`update users set delete_at = now() + interval '10 days' where id = $1`, [D5.id]);
    ok((await fila(B5)).status === 'accepted', 'T17 · pedir el borrado no lo cancela');
    const COL = cargarApp('apps/web/lib/admin-colas.ts', STUBS), cq = await COL.caso(equipo(ADM.id), await caso(f.change_id));
    ok(cq?.cambioNeg?.traspaso?.pidio === 'dueno' && !!cq.cambioNeg.traspaso.seBorra && cq.cambioNeg.traspaso.ya === false, 'T20, T22 · la cola dice que lo pidió el dueño y qué día se borra', cq?.cambioNeg?.traspaso);
    await db.query(`update users set delete_at = now() - interval '1 minute' where id = $1`, [D5.id]);
    await cargarApp('apps/web/lib/datos/purgar.ts', STUBS).purgarCuenta(D5.id);
    f = await fila(B5);
    ok(f.status === 'canceled' && f.to_phone_last4 === null && f.code_hash === null && !!f.accepted_at && avisados.some((x) => x.u === A5.id && x.tpl === 'traspaso_cerrado'), 'T20 · al purgarse, se cierra, avisa a quien aceptó y suelta el teléfono', f);
  } catch (e) { fallas++; console.error(e); } finally {
    await db.query(`update businesses set status = 'closed' where id like $1`, [`trasp-${RUN}-%`]).catch((e) => console.log(e.message));
    // Nada vivo se queda en la base: ni un plan que el barrido cobre, ni un traspaso, ni una alerta abierta.
    const mios = `trasp-${RUN}-%`;
    try {
      await db.query(`update subscriptions set status = 'ended', ended_at = now(), card_pm = null, payer_user_id = null, next_attempt_at = null where business_id like $1`, [mios]);
      await db.query(`update subscription_charges set status = 'failed', last_error = 'prueba' where business_id like $1 and status in ('pending', 'action')`, [mios]);
      await db.query(`update offsession_charges set status = 'failed', last_error = 'prueba' where business_id like $1 and status in ('pending', 'action')`, [mios]);
      await db.query(`update payment_actions set status = 'vencida' where business_id like $1 and status = 'pendiente'`, [mios]);
      await db.query(`update sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba', ended_at = now(), auto_renew = false where business_id like $1 and status in ('activo', 'reservado')`, [mios]);
      await db.query(`update event_sponsorships set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba', ended_at = now(), auto_renew = false where business_id like $1 and status in ('activo', 'reservado')`, [mios]);
      await db.query(`update events set status = 'cancelled' where business_id like $1`, [mios]);
      const NF = cargarApp('apps/web/lib/negocio-cambios.ts', STUBS), DA = cargarApp('apps/web/lib/dinero-alertas.ts', STUBS);
      for (const x of (await db.query(`select id::text, business_id as b from negocio_traspasos where business_id like $1 and status in ('offered', 'accepted')`, [mios])).rows)
        await D.tx(async (c) => { await NF.tomarTraspasos(c, [x.b]); await NF.cerrarTraspaso(c, { id: x.id, estado: 'canceled', actor: { kind: 'system', id: null }, razon: 'prueba' }); });
      for (const x of (await db.query(`select kind, subject_id as s from money_alerts where business_id like $1`, [mios])).rows) await DA.cerrarAlertaSola(x.kind, x.s, { es: 'Prueba terminada.', en: 'Test finished.' });
    } catch (e) { fallas++; console.log('✗ limpieza', e.message); }
    await db.query(`update users set phone = '+1999' || lpad(floor(random() * 10000000)::int::text, 7, '0') where last_name = 'Traspaso' and phone like '+1570555%'`).catch((e) => console.log(e.message));
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} fallas` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
