// Al revés del guardián traspasoConDosFirmas (guardianes/fragmentos/traspaso-con-dos-firmas.mjs): se siembra cada defecto y el guardián tiene que caer; después, el archivo
// vuelve a como estaba. Uso: node pruebas/alreves/alrevesTraspaso.cjs
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const R = path.resolve(__dirname, '../..');
const G = 'traspasoConDosFirmas', TR = 'apps/web/lib/traspaso.ts', NC = 'apps/web/lib/negocio-cambios.ts', AC = 'apps/web/app/admin/acciones-colas.ts', SU = 'apps/web/lib/suscripcion.ts', M = 'packages/db/migrations/1124_traspaso_de_negocio.sql';
const M3 = require('../lib/ultima-fn.cjs').archivoUltimaFn('payout_holds_aplicar'); // la última definición de las pausas
const casos = [
  // [qué regla, archivo, texto a cambiar, por qué]
  ['T4', TR, 'consumirCodigo(c, b.tel, "biz_transfer",', 'consumirCodigo(c, b.tel, "account_delete",'],
  ['T4', TR, '    if (v !== "ok") return v ===', '    if (v === "demasiados") return v ==='],
  ['T5', TR, '  if (!r.ok) return r;\n  // Los mismos pasos haya', "  if (!r.ok) return r;\n  await db().query(`select 1 from users where phone = $1`, [r.tel]);\n  // Los mismos pasos haya"],
  ['T5', TR, 'lang).catch((e) => console.error("[traspaso] el SMS', 'lang).then(undefined, (e) => console.error("[traspaso] el SMS'],
  ['T8', TR, 'tel.slice(-4), huella(k)]', 'tel.slice(-4), k]'],
  ['T8', TR, 'where code_hash = $1 and to_phone_hash = $2 and', 'where code_hash = $1 and $2 <> \'\' and'],
  ['T8', TR, 'if (!m) { await anotarMalo(userId); return NO_SIRVE(); }', 'if (!m) return NO_SIRVE();'],
  ['T8', TR, 'where id = $1::uuid and phone_verified_at is not null`', 'where id = $1::uuid`'],
  ['T8', TR, 'if (!u?.tel || huella(u.tel) !== t.tel) return NO_SIRVE();', 'if (!u?.tel) return NO_SIRVE();'],
  ['T9', TR, 'if (u.status !== "active" || !u.ok || u.borrandose) return', 'if (u.status !== "active" || !u.ok) return'],
  ['T9', NC, 'if (!u || u.status !== "active" || !u.ok || u.borrandose) return', 'if (!u || u.status !== "active" || !u.ok) return'],
  ['T11', TR, 'JSON.stringify({ to: userId, traspaso: e.m.id, de: t.de })', 'JSON.stringify({ to: userId, traspaso: e.m.id })'],
  ['T11', AC, " || array[payload->>'de']", ''],
  ['T11', AC, 'if (sc.type === "transferOwner" && s.role !== "admin" && p.traspaso) return', 'if (sc.type === "transferOwner" && s.role === "lectura" && p.traspaso) return'],
  ['T11', require('../lib/ultima-fn.cjs').archivoUltimaFn('caso_partes'), " || uuid_o_nulo(x.payload->>'de')", ''],
  ['T12', AC, 'a: p.to, de: p.de, traspaso: p.traspaso, aprobo: s.id }', 'a: p.to, aprobo: s.id }'],
  ['T12', NC, 'if (!t || t.st !== "accepted" || t.a !== x.a) return', 'if (!t || t.st !== "accepted") return'],
  ['T12', NC, 'if (b.owner !== t.de || x.de !== t.de) return', 'if (x.de !== t.de) return'],
  ['T14', NC, 'update subscriptions set card_pm = null, payer_user_id = null,', 'update subscriptions set'],
  ['T14', 'apps/web/lib/patrocinio.ts', 'update sponsorships set auto_renew = false, card_pm = null,', 'update sponsorships set'],
  ['T14', 'apps/web/lib/patrocinio-evento.ts', 'update event_sponsorships set auto_renew = false, card_pm = null,', 'update event_sponsorships set'],
  ['T14', AC, 'await NC.ponerDueno(c, q.business_id!, cl.user_id, "claim", s.id)', '(await c.query(`update businesses set owner_user_id = $2 where id = $1`, [q.business_id, cl.user_id]), [])'],
  ['T14', SU, 'if (!(await c.query(PAGA_HOY, [s.business_id, s.payer_user_id])).rowCount) return {', 'if (!s.card_pm) return {'],
  ['T14', SU, 'if (!(await db().query(PAGA_HOY, [s.business_id, a.payer])).rowCount', 'if (a.vieja'],
  ['T15', NC, "select a.business_id, 'traspaso', 'Cambió", "select a.business_id, 'equipo', 'Cambió"],
  ['T18', TR, 'DIAS_TELEFONO = 7;', 'DIAS_TELEFONO = 0;'],
  ['T18', NC, 'export const HORAS_AVISO = 72;', 'export const HORAS_AVISO = 1;'],
  ['T18', NC, 'if (t.faltan === null) return', 'if (t.faltan === -1) return'],
  ['T18', TR, 'if (v === true) await qAcceso(SISTEMA', 'await qAcceso(SISTEMA'],
  ['T19', NC, "`update queue_items set status = 'decided', decision = 'canceled'", "`update queue_items set status = status"],
  ['T19', NC, '  await cerrarVivos(c, bid, aprobo, avisos);\n', ''],
  ['T19', AC, 'estado: "rejected", actor: { kind: "staff", id: s.id }', 'estado: "canceled", actor: { kind: "staff", id: s.id }'],
  ['uno vivo', M, 'create unique index if not exists negocio_traspasos_vivo_uq', 'create index if not exists negocio_traspasos_vivo_uq'],
  ['teléfono', M, 'then new.to_phone_enc := null; new.to_phone_hash := null; new.code_hash := null; end if;', 'then new.to_phone_enc := null; new.to_phone_hash := null; end if;'],
  // Lo de la revisión del 23 dic.
  ['R1', AC, 'soltarVerificacionesDelAnterior(negocio, dueno).catch(', 'barrerVerificacionesDelAnterior().catch('],
  ['R1', AC, 'if (duenoCambiado) await despuesDeCambiarDueno(duenoCambiado, avisosNeg);', 'if (duenoCambiado) void 0;'],
  ['R1', SU, '  await (await import("./patrocinio")).soltarRenovDelAnterior(negocio);\n', ''],
  ['R1', SU, '!(await c.query(PAGA_HOY, [negocio, paga])).rowCount', 'false'],
  ['R1', SU, '  if (ajena) await devolverDelAnterior(negocio, pi);\n', ''],
  ['R1', SU, 'if (await aplicada(x.idem)) { cobrado = true; return; }', 'cobrado = true;'],
  ['R1', SU, '  if (await soltarVerificaciones(s.business_id)) return { ok: true };\n  if (!s.card_pm || !s.payer_user_id) return', '  if (!s.card_pm || !s.payer_user_id) return'],
  ['R1', 'apps/web/lib/pagos/verificacion.ts', '  if (!(await aunPuede(a, userId))) return null;\n', ''],
  ['R1', 'apps/web/lib/patrocinio.ts', 'if (q.e === "hecho" && sinDueno) {', 'if (q.e === "no" && x.sinDueno) {'],
  ['R1', 'apps/web/lib/barrido.ts', '["verificacionesDelAnterior", ', '["otra", '],
  ['R1b', SU, '    return cerrarDelAnterior(s, a);\n', ''],
  ['R1b', SU, "    if (!(await c.query(PAGA_HOY, [s.business_id, a.payer])).rowCount) {\n      const u =", "    if (!a.payer) {\n      const u ="],
  ['R1b', 'apps/web/lib/patrocinio.ts', 'if (sinDueno && a.st === "pending") {', 'if (sinDueno && a.vieja) {'],
  ['R1b', 'apps/web/lib/patrocinio.ts', 'const sinDueno = x.sinDueno || !(await puedePagarNegocio(a.negocio, a.payer));', 'const sinDueno = x.sinDueno;'],
  ['R1b', 'apps/web/lib/patrocinio.ts', 'if (a.enviada && !(await puedePagarNegocio(a.negocio, a.payer))) {', 'if (a.vieja) {'],
  ['R1b', 'apps/web/lib/cobro-fuera.ts', 'if (q.e === "hecho") { await devolverSinAplicar(a, q.pi); return "devuelta"; }', 'if (q.e === "hecho") return false;'],
  ['R1c', SU, '(a.user_id <> $2::uuid and not ${PUEDE_PAGAR("a.business_id", "a.user_id")})', 'a.user_id <> $2::uuid'],
  ['R1c', SU, 'where a.kind = \'renovacion\' and (a.status = \'pendiente\' or (a.status = \'verificada\' and a.created_at', 'where s.payer_user_id is null and a.kind = \'renovacion\' and (a.status = \'pendiente\' or (a.status = \'verificada\' and a.created_at'],
  ['R2', 'apps/web/app/admin/acciones-dinero.ts', 'F.quitarPausa(c, s, id, "traspaso", m, igualA, E2)', 'F.quitarPausa(c, s, id, "equipo", m, igualA, E2)'],
  ['R2', 'apps/web/app/admin/acciones-dinero.ts', 'const sig = SIGUEN(a.causas);', 'const sig = SIGUEN(["suspension"]);'],
  ['R3', M3, "silla := exists (select 1 from payout_holds s where s.business_id = p_negocio and s.released_at is null and s.cause <> 'traspaso')", 'silla := h.id is not null'],
  ['R3', M3, "(tg_table_name = 'stripe_accounts' or s.cause <> 'traspaso')", 'true'],
  ['R3', M3, " and h.cause <> 'traspaso')", ')'],
  ['R4', 'apps/web/lib/partes-vivas.ts', "array['pay']", "array['cat']"],
  ['R4', NC, '  if (b.owner !== uid) {\n    await c.query(`update subscriptions', '  if (b.owner !== uid && b.status === "active") {\n    await c.query(`update subscriptions'],
  ['R5', 'apps/web/lib/pagos-banco.ts', "e.cause <> 'suspension' and e.released_at is null) as otra", "e.cause = 'equipo' and e.released_at is null) as otra"],
  ['R6', NC, '  if ((await cambiosVivos(c, negocios)).some((x) => !T.includes(x))) throw new TraspasoCambio();\n', ''],
  ['R6', AC, 'conTraspasos(() => tx(', 'uno(() => tx('],
  ['R7', NC, '  await volverAcceso(c, antes);\n  return avisos;', '  return avisos;'],
  ['R9', 'apps/web/lib/barrido.ts', '["traspasos", ', '["otra", '],
  ['R9', 'apps/web/lib/datos/purgar.ts', 'and t.to_phone_hash = $1', 'and t.to_phone_last4 = $1'],
  ['R10', 'apps/web/lib/sms/codigo.ts', '  if (await (await import("../avisos")).enBajaSms(tel)) return;\n', ''],
  ['R11', AC, 'motivo: dicho }', 'motivo: m }'],
  ['R13', TR, 'gente: suyo ? v.gente : []', 'gente: v.gente'],
  ['R13', TR, "t.from_user = $2::uuid and t.status = 'applied'", "t.status = 'applied'"],
  ['R13', TR, 'if (!s.puede("neg", "ver") || ', 'if ('],
  ['R12', TR, ' || !(await daActiva(c, t.de))', ''],
  ['R12', NC, 'if (!(await daActiva(c, t.de))) return', 'if (t.faltan === -2) return'],
  ['T18', TR, "(n.sms_status in ('pruebas', 'pendiente', 'enviado', 'respaldo') or", '(true or'],
  ['T15b', NC, 'select 1 from stripe_accounts where business_id = $1`, [negocio]', "select 1 from stripe_accounts where business_id = $1 and status = 'enabled'`, [negocio]"],
  ['T15b', TR, '  if (await cobraPorLaApp(c, b.id)) return COBRA();\n', ''],
  ['T15b', TR, '    if (await cobraPorLaApp(c, e.m.negocio)) return COBRA();\n', ''],
  ['T15b', NC, '  if (await cobraPorLaApp(c, x.id)) return', '  if (x.traspaso && await cobraPorLaApp(c, x.id)) return'],
  ['T15b', NC, 'if (!q.owner && d.owner && await cobraPorLaApp(c, q.id)) return', 'if (false) return'],
  ['T15b', AC, 'if (aprobar && b.owner !== cl.user_id && await NC.cobraPorLaApp(', 'if (aprobar && s.role !== "admin" && await NC.cobraPorLaApp('],
  ['T15b', 'apps/web/app/admin/acciones-negocios.ts', '    if (await NC.cobraPorLaApp(c, b.id)) return', '    if (false) return'],
  ['T15b', TR, 'const COBRA = () =>', 'export const otro = async (c: PoolClient) => (await import("./negocio-cambios")).ponerDueno(c, "x", "y", "claim", null);\nconst COBRA = () =>'],
  ['T15b', 'apps/web/app/panel/acciones-cobros.ts', '        await c.query(`select 1 from businesses where id = $1 for update`, [a.negocio.id]);\n', ''],
  ['T15b', 'apps/web/app/panel/acciones-cobros.ts', '[a.negocio.id, a.yo.id])).rowCount) return null;', '[a.negocio.id, a.yo.id])).rowCount) console.warn("x");'],
  ['T15b', NC, '  await ponerAcceso(c, { sistema: "traspaso" });\n  const cobra', '  const cobra'],
];
let bien = 0;
for (const [regla, f, a, b] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${regla}: no encontré el texto a cambiar en ${f}: ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${regla} · ${path.basename(f)}: ${a.trim().replace(/\s+/g, ' ').slice(0, 50)})${l ? ' → ' + l.trim().slice(0, 150) : ''}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
