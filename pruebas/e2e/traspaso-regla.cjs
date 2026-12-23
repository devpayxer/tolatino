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
const avisados = []; let avisaBien = true;
const avisos = new Proxy({ avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return avisaBien; } }, { get: (o, k) => o[k] ?? (k === 'then' || typeof k !== 'string' ? undefined : async () => true) });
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
  'apps/web/lib/pagos-banco.ts': { aplicarPausaEnStripe: async () => true },
  'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/admin.ts': { staff: async () => SESION.staff, requerir: async () => SESION.staff, auditar: async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]) },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const equipo = (id, role = 'admin') => ({ id, role, roleName: role, cities: [], ciudadesRol: [], ciudadVista: null, colas: ['cambio'], puede: () => true });
const persona = async (n) => { const tel = await require('../lib/telefono-libre.cjs').telNuevo(q1); return { tel, id: (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Traspaso', 'hzl', true) returning id::text`, [tel, n])).id }; };
let nb = 0;
const negocio = async (u, st = 'active') => {
  const id = `trasp-${RUN}-${++nb}`;
  await db.query(`insert into businesses (id, city_id, category_id, name, status, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', $2, $3, $4)`, [id, `Traspaso ${RUN} ${nb}`, st, u.id]);
  await db.query(`insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access) values ($1, $2, 'owner', 'active', 'Dueña', $3, '{all}')`, [id, u.id, u.tel]);
  return id;
};
const dueno = async (b) => (await q1(`select owner_user_id::text as d from businesses where id = $1`, [b])).d;
const fila = (b) => q1(`select * from negocio_traspasos where business_id = $1 order by id desc limit 1`, [b]);
const caso = async (cs) => (await q1(`select id::text from queue_items where subject_kind = 'sensitive_change' and subject_id = $1`, [cs]))?.id;

(async () => {
  try {
    const T = cargarApp('apps/web/lib/traspaso.ts', STUBS), AC = cargarApp('apps/web/app/admin/acciones-colas.ts', STUBS);
    const pedir = async (u, b, tel, cod = '246810') => { await T.pedirCodigoTraspaso(u.id, b); return T.pedirTraspaso(u.id, b, { telefono: tel }, cod); };
    const code = () => sms[sms.length - 1].code;
    const pasan72 = (b) => db.query(`update negocio_traspasos set owner_notified_at = now() - interval '73 hours' where business_id = $1 and status = 'accepted'`, [b]);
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
    r = await T.verTraspaso(RE.id, k); ok(r.ok && r.v.negocio.id === B && r.v.estado === 'offered', 'quien recibe ve el negocio', r);
    await db.query(`update users set delete_at = now() + interval '30 days' where id = $1`, [RE.id]); ok(!(await T.aceptarTraspaso(RE.id, k)).ok, 'T9 · con el borrado pedido, no acepta');
    await db.query(`update users set delete_at = null where id = $1`, [RE.id]);

    console.log('3 · Aceptar y aplicar');
    const dos = await Promise.all([T.aceptarTraspaso(RE.id, k), T.aceptarTraspaso(RE.id, k)]);
    ok(dos.filter((x) => x.ok).length === 1 && (await dueno(B)) === DU.id, 'T10, T11 · dos a la vez: acepta una; el dueño no cambia', dos);
    let f = await fila(B), Q = await caso(f.change_id);
    const cs = await q1(`select payload, requested_by::text as por from sensitive_changes where id = $1`, [f.change_id]);
    ok(f.status === 'accepted' && cs.payload.to === RE.id && cs.payload.de === DU.id && cs.payload.traspaso === String(f.id) && cs.por === DU.id && !!Q, 'entra en Cambios sensibles con las dos personas', cs);
    const deciden = async (s, si) => { SESION.staff = s; await db.query(`update queue_items set assigned_to = $2 where id = $1::bigint`, [Q, s.id]); return AC.decidirCambio(Q, si, 'Revisado con las dos personas'); };
    ok(!(await deciden(equipo(DU.id), true)).ok && !(await deciden(equipo(RE.id), true)).ok, 'T11 · ninguna de las dos lo aplica');
    ok(!(await deciden(equipo(ADM.id, 'soporte'), true)).ok, 'T11 · solo un Admin');
    r = await deciden(equipo(ADM.id), true); ok(!r.ok && (await dueno(B)) === DU.id, 'T18 · antes de 72 h, no', r);
    await db.query(`update negocio_traspasos set owner_notified_at = null where id = $1`, [f.id]); r = await deciden(equipo(ADM.id), true); ok(!r.ok, 'T18 · sin que conste el aviso, tampoco', r);
    await pasan72(B); await db.query(`update negocio_traspasos set owner_notified_at = now() - interval '73 hours' where id = $1`, [f.id]);
    await db.query(`insert into subscriptions (business_id, status, plan, card_pm, payer_user_id) values ($1, 'active', 'pro', 'pm_de_la_anterior', $2) on conflict (business_id) do update set status = 'active', plan = 'pro', card_pm = 'pm_de_la_anterior', payer_user_id = $2`, [B, DU.id]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, simulated) values ($1, $2, true)`, [B, `acct_sim_${RUN}`]);
    await db.query(`insert into business_members (business_id, kind, status, display_name, phone, invite_code, invite_expires_at) values ($1, 'staff', 'invited', 'Recibe', $2, $3, now() + interval '3 days'), ($1, 'staff', 'invited', 'Ajena', $4, $5, now() + interval '3 days')`, [B, RE.tel, `a${RUN}`.slice(0, 8), OT.tel, `b${RUN}`.slice(0, 8)]);
    r = await deciden(equipo(ADM.id), true);
    ok(r.ok && (await dueno(B)) === RE.id && (await fila(B)).status === 'applied', 'un Admin lo aplica: cambia el dueño y el traspaso queda aplicado', r);
    const s = await q1(`select card_pm, payer_user_id from subscriptions where business_id = $1`, [B]);
    ok(s.card_pm === null && s.payer_user_id === null, 'T14 · la tarjeta del anterior deja de pagar', s);
    ok((await q1(`select payouts_paused as p from stripe_accounts where business_id = $1`, [B])).p === true, 'T15 · los envíos al banco quedan en pausa');
    const M = (await db.query(`select user_id::text as u, kind, status from business_members where business_id = $1`, [B])).rows;
    ok(M.filter((x) => x.status === 'active').length === 1 && M.some((x) => x.u === RE.id && x.kind === 'owner' && x.status === 'active') && !M.some((x) => x.status === 'invited'), 'T21 · su fila invitada es la suya y la otra venció', M);
    ok(['traspaso_aplicado', 'traspaso_cuenta_cobro'].every((t) => avisados.some((x) => x.u === RE.id && x.tpl === t)) && avisados.some((x) => x.u === DU.id && x.tpl === 'biz_transferido_antes'), 'T19 · lo saben las dos personas');
    ok(!(await T.confirmarCuentaCobro(DU.id, B)).ok && (await T.confirmarCuentaCobro(RE.id, B)).ok && (await q1(`select payouts_paused as p from stripe_accounts where business_id = $1`, [B])).p === false, 'T15 · solo el nuevo dueño la confirma, y los envíos siguen');
    f = await fila(B); ok(f.to_phone_enc === null && f.to_phone_hash === null, 'T16 · terminado, el teléfono completo sale de la fila');
    const au = (await db.query(`select after::text as a from audit_entries where target_id = $1`, [B])).rows.map((x) => x.a).join(); ok(!au.includes(RE.tel) && !au.includes(RE.tel.slice(2)), 'T16 · la auditoría no lleva el teléfono completo');

    console.log('4 · Cancelar, rechazar y otros caminos');
    const nuevo = async (b, d, a) => { const x = await pedir(d, b, a.tel); if (!x.ok) throw new Error(x.mensaje.es); const y = await T.aceptarTraspaso(a.id, code()); if (!y.ok) throw new Error(y.mensaje.es); return fila(b); };
    const D3 = await persona('Dueño3'), A3 = await persona('Acepta3'), B3 = await negocio(D3);
    f = await nuevo(B3, D3, A3); r = await T.cancelarTraspaso(D3.id, B3);
    const ce = await q1(`select (select status from sensitive_changes where id = $1) as cs, (select status from queue_items where subject_kind = 'sensitive_change' and subject_id = $1) as qi`, [f.change_id]);
    ok(r.ok && ce.cs === 'rejected' && ce.qi === 'decided' && (await fila(B3)).status === 'canceled', 'T13 · cancelar cierra su cambio y su caso', ce);
    f = await nuevo(B3, D3, A3); Q = await caso(f.change_id); r = await deciden(equipo(ADM.id), false);
    ok(r.ok && (await fila(B3)).status === 'rejected' && [D3, A3].every((p) => avisados.some((x) => x.u === p.id && x.tpl === 'traspaso_rechazado')) && (await dueno(B3)) === D3.id, 'T19 · rechazar lo termina y lo saben los dos', r);
    f = await nuevo(B3, D3, A3); await pasan72(B3); Q = await caso(f.change_id);
    const [x1, x2] = await Promise.all([deciden(equipo(ADM.id), true), T.cancelarTraspaso(D3.id, B3)]);
    ok(x1.ok !== x2.ok && (await dueno(B3)) === (x1.ok ? A3.id : D3.id), 'T10 · aplicar y cancelar a la vez: gana uno solo', { x1, x2 });
    const D4 = await persona('Dueño4'), A4 = await persona('Acepta4'), C4 = await persona('Reclama4'), B4 = await negocio(D4);
    f = await nuevo(B4, D4, A4);
    const NC = cargarApp('apps/web/lib/negocio-cambios.ts', STUBS);
    await D.tx(async (c) => { await NC.tomarTraspasos(c, [B4]); await NC.ponerDueno(c, B4, C4.id, 'claim', ADM.id); });
    ok((await fila(B4)).status === 'canceled' && (await q1(`select status from sensitive_changes where id = $1`, [f.change_id])).status === 'rejected' && (await dueno(B4)) === C4.id, 'T19 · un cambio de dueño por otro camino cierra el traspaso y su cambio');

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
    await db.query(`update users set phone = '+1999' || lpad(floor(random() * 10000000)::int::text, 7, '0') where last_name = 'Traspaso' and phone like '+1570555%'`).catch((e) => console.log(e.message));
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} fallas` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
