// Al revés del guardián traspasoConDosFirmas (guardianes/fragmentos/traspaso-con-dos-firmas.mjs): se siembra cada defecto y el guardián tiene que caer; después, el archivo
// vuelve a como estaba. Uso: node pruebas/alreves/alrevesTraspaso.cjs
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const R = path.resolve(__dirname, '../..');
const G = 'traspasoConDosFirmas', TR = 'apps/web/lib/traspaso.ts', NC = 'apps/web/lib/negocio-cambios.ts', AC = 'apps/web/app/admin/acciones-colas.ts', SU = 'apps/web/lib/suscripcion.ts', M = 'packages/db/migrations/1121_traspaso_de_negocio.sql';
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
  ['T11', M, " || uuid_o_nulo(x.payload->>'de')", ''],
  ['T12', AC, 'a: p.to, de: p.de, traspaso: p.traspaso, aprobo: s.id }', 'a: p.to, aprobo: s.id }'],
  ['T12', NC, 'if (!t || t.st !== "accepted" || t.a !== x.a) return', 'if (!t || t.st !== "accepted") return'],
  ['T12', NC, 'if (b.owner !== t.de || x.de !== t.de) return', 'if (x.de !== t.de) return'],
  ['T14', NC, 'update subscriptions set card_pm = null, payer_user_id = null,', 'update subscriptions set'],
  ['T14', 'apps/web/lib/patrocinio.ts', 'update sponsorships set auto_renew = false, card_pm = null,', 'update sponsorships set'],
  ['T14', 'apps/web/lib/patrocinio-evento.ts', 'update event_sponsorships set auto_renew = false, card_pm = null,', 'update event_sponsorships set'],
  ['T14', AC, 'await NC.ponerDueno(c, q.business_id!, cl.user_id, "claim", s.id)', '(await c.query(`update businesses set owner_user_id = $2 where id = $1`, [q.business_id, cl.user_id]), [])'],
  ['T14', SU, 'if (!(await c.query(PAGA_EL_DUENO, [s.business_id, s.payer_user_id])).rowCount) return {', 'if (!s.card_pm) return {'],
  ['T14', SU, 'if (!(await db().query(PAGA_EL_DUENO, [s.business_id, a.payer])).rowCount', 'if (a.vieja'],
  ['T15', NC, "select a.business_id, 'traspaso', 'Cambió", "select a.business_id, 'equipo', 'Cambió"],
  ['T18', TR, 'DIAS_TELEFONO = 7;', 'DIAS_TELEFONO = 0;'],
  ['T18', NC, 'export const HORAS_AVISO = 72;', 'export const HORAS_AVISO = 1;'],
  ['T18', NC, 'if (t.faltan === null) return', 'if (t.faltan === -1) return'],
  ['T18', TR, 'if (v === true) await qAcceso(SISTEMA', 'await qAcceso(SISTEMA'],
  ['T19', NC, "`update queue_items set status = 'decided', decision = 'canceled'", "`update queue_items set status = status"],
  ['T19', NC, '  await cerrarVivos(c, bid, aprobo, avisos);\n', ''],
  ['T19', AC, 'estado: "rejected", actor: { kind: "staff", id: s.id }', 'estado: "canceled", actor: { kind: "staff", id: s.id }'],
  ['uno vivo', M, 'create unique index if not exists negocio_traspasos_vivo_uq', 'create index if not exists negocio_traspasos_vivo_uq'],
  ['teléfono', M, 'then new.to_phone_enc := null; new.to_phone_hash := null; end if;', 'then new.to_phone_enc := null; end if;'],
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
