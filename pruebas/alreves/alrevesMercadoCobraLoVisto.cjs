// Prueba al revés de mercadoCobraLoVisto (24 dic, Seguridad · S-48; guardianes/fragmentos/mercado-cobra-lo-visto.mjs): un defecto por regla; el guardián tiene que
// fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/mer0-dinero.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'mercadoCobraLoVisto', ME = 'apps/web/lib/mercado.ts', P = 'apps/web/app/(app)/mercado/[num]/';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [ME, 'const v = montoVisto(visto, { total: t.real,', 'const v = montoVisto({ total: t.real, deposito: t.mas }, { total: t.real,', 'mira el pedido bloqueado'],
  [ME, "  await tomarCobros(c, o.id);\n  return opDe(c, numero, filtro, true);", '  return opDe(c, numero, filtro);', 'mira el pedido bloqueado'],
  [ME, "'approved_total', $2::int)", "'aprobado', $2::int)", 'mira el pedido bloqueado'],
  [ME, 'if (o.det.ok_mas_no) return para(', 'if (false) return para(', 'mira el pedido bloqueado'],
  [ME, 'if (retenido) suelta = await marcarSoltadas(c, o.id); return', 'return', 'lo de más se suelta'],
  [ME, '    m = await mirarYAprobar(userId, numero, visto, mas);\n', '', 'se vuelve a mirar'],
  [ME, 't.retenido + t.cobrado, tope ?? t.real)', 't.retenido + t.cobrado)', 'nunca se cobra más de lo que la persona aprobó'],
  [ME, "(details - 'ok_mas' - 'ok_mas_no' - 'weighed_at' - 'rec10')", "(details - 'rec10')", 'borra el OK de antes'],
  [ME, "p.status = 'held' and o.status = 'confirmed' and not (o.details ? 'approved_at')", "p.status = 'held' and o.status = 'confirmed'", 'solo se suelta lo retenido de más'],
  [ME, 'if (p.cambio) luego = await corregir(c, o, numero, { negocio });', '', 'pesarLinea: cambia un pedido'],
  [ME, 'luego = si ? await corregir(c, o, numero, { usuario: userId }) :', 'luego = si ? null :', 'decidirSustituto: cambia un pedido'],
  [ME, '    luego = await corregir(c, o, numero, { negocio });\n    return', '    return', 'noHay: cambia un pedido'],
  // 24 dic (segunda revisión) · Lo que se suelta, se espera; y lo que quedó a medias lo termina el barrido.
  [ME, 'soltada = vistaSoltada(D[0]); dice = {', 'dice = {', 'el pedido que se cierra sin nada suelta la tarjeta'],
  [ME, 'const D = await cierra(), n = dineroNegocio(D);', 'void cierra(); const D: DevCancelar[] = [], n = dineroNegocio(D);', 'el pedido que se cierra sin nada suelta la tarjeta'],
  [ME, '    if (luego) await luego();\n', '', 'vencerMercado: el pedido que se cierra solo'],
  [ME, '    if (luego) await luego();\n', '    if (luego) void luego();\n', 'vencerMercado: el pedido que se cierra solo'],
  [ME, 'return async () => { await soltarMarcadas(L); await', 'return async () => { await', 'borra el OK de antes'],
  [ME, 'await soltarVerificadas(o.uid, o.id, numero); await avisar', 'await avisar', 'borra el OK de antes'],
  [ME, '  await soltarMarcadas(suelta);\n  if (op &&', '  if (op &&', 'lo que la mirada soltó en la base'],
  [ME, '  await soltarMarcadas(suelta);\n  if (op &&', '  void soltarMarcadas(suelta);\n  if (op &&', 'lo que la mirada soltó en la base'],
  [ME, 'if (op && m.q !== "falta" && m.q !== "ya") await soltarVerificadas(userId, op, numero);', '', 'lo que la mirada soltó en la base'],
  [ME, '  await soltarMarcadas(L);\n  await soltarVerificadas(userId, op', '  await soltarVerificadas(userId, op', '«No, que corten» suelta'],
  [ME, 'return marcarSoltadas(c, o.id); // no quiere', 'return []; // no quiere', '«No, que corten» suelta'],
  [ME, "p.status = 'released' and p.failure_code = 'soltar' and p.kind = 'extra' and o.kind = 'market_order' order", "false and o.kind = 'market_order' order", 'repararMercado insiste'],
  [ME, 'order by p.updated_at, p.id limit 20', 'order by p.id limit 20', 'repararMercado insiste'],
  ['apps/web/lib/barrido.ts', "union all select business_id, min(updated_at) from payments where status = 'released' and failure_code = 'soltar' and business_id is not null group by business_id", '', 'el barrido va a los negocios'],
  [ME, 'if (o.status !== "confirmed" || !["pesado", "listo", "camino"].includes(o.detail ?? "")) return para(', 'if (o.status !== "confirmed") return para(', 'mira el pedido bloqueado'],
  [ME, 'if (o.status !== "confirmed" || !["pesado", "listo", "camino"].includes(o.detail ?? "")) return para(', 'if (!["pesado", "listo", "camino"].includes(o.detail ?? "")) return para(', 'mira el pedido bloqueado'],
  [ME, "if ((await c.query(`select 1 from change_proposals where operation_id = $1::bigint and kind = 'items' and status = 'open' limit 1`, [o.id])).rowCount) return para(", 'if (false) return para(', 'mira el pedido bloqueado'],
  [ME, "  await c.query(`select pg_advisory_xact_lock(hashtext('merc-mas:' || $1))`, [o.id]); // MER-0a", '  // MER-0a', 'mira el pedido bloqueado'],
  [ME, 'if (!o.det.approved_at) suelta = await marcarSoltadas(c, o.id);', '', 'no pasa a otro peso'],
  [ME, 'if (t.viva > 0 && !o.det.approved_at) return falta(t.viva);', '', 'no pasa a otro peso'],
  [ME, '    if (r.e !== "liberada") { if (r.e === "retenida") sin.push(p.held); continue; }\n    const u = await qAcceso<{ op', '    const u = await qAcceso<{ op', 'sigue pendiente hasta'],
  [ME, 'marcarSoltadas(c, x.op, true)', '[]', 'cuyo OK ya no está en pie'],
  [ME, 'cobra: p.kind === "full" || !!o?.ap', 'cobra: true', 'sin el OK escrito'],
  [ME, 'if (o && !o.ap) o.tope = ', 'if (!o) P.length = ', 'sin el OK escrito'],
  [ME, '.rows.filter((a) => a.amt !== mas), userId', '.rows, userId', 'la verificación del banco se suelta con el candado'],
  ['apps/web/lib/cobros.ts', "else failure_code end, updated_at = now() where id = $1::bigint and (status = 'held' or failure_code = 'soltar')", "else failure_code end, updated_at = now() where id = $1::bigint and status = 'held'", 'soltarSuelta anota el intento'],
  ['apps/web/lib/admin-tx.ts', "case when m.sol then 0 when m.status = 'released'", "case when m.status = 'released'", 'no se dice liberado'],
  [ME, 'const linea = String(seq), idem', "const linea = 'x', idem", 'su número y su llave'],
  [ME, 'pago: `merc-mas-${opId}-`, idem', 'idem', 'su número y su llave'],
  [ME, 'if (!va || (await totales(c, opId)).mas !== mas)', 'if (!va)', 'su número y su llave'],
  [ME, "p.kind in ('full', 'extra') and p.status <> 'released') as ret,", "p.kind in ('full', 'extra')) as ret,", 'lo soltado no cuenta'],
  [`${P}MercadoEstado.tsx`, ', ...(v.okMas != null ? { deposito: v.okMas } : {}) })', ' })', 'la pantalla manda el total'],
  // 25 dic · La tarjeta caída y el OK por más.
  [ME, 'and not ${CAIDA_SQL} and ${PIDE_MAS_SQL}`, [opId])).rowCount;', 'and ${PIDE_MAS_SQL}`, [opId])).rowCount;', 'no se acepta ni se retiene el OK por más'],
  [ME, 'or ${SIN_OK_SQL} or ${CAIDA_SQL})', 'or ${SIN_OK_SQL})', 'no se acepta ni se retiene el OK por más'],
  [ME, 'and not ${CAIDA_SQL} and ${PIDE_MAS_SQL}`, [opId])).rowCount, mas', 'and ${PIDE_MAS_SQL}`, [opId])).rowCount, mas', 'no se acepta ni se retiene el OK por más'],
  [ME, '    if (t.caida && (t.mas > 0 || t.viva > 0)) return para({ ...PRIMERO_OTRA, cambio: true });\n', '', 'no se acepta ni se retiene el OK por más'],
  [ME, 'if (m.q === "falta" && (await retencionMuerta(m.id)).muerta) {', 'if (false) {', 'se le pregunta al banco por la primera retención'],
  [ME, '  if (paso === "mandar" || paso === "mas") {\n    const p', '  if (false) {\n    const p', 'se le pregunta al banco por la tarjeta'],
  [ME, '  if (p) await retencionMuerta(p.id);\n  const r', '  const r', 'se le pregunta al banco por la tarjeta'],
  [ME, '      if (pide && t.caida) return no(', '      if (false) return no(', 'el mercado no pide el OK'],
  [ME, '${MAS_VIVO_SQL} and not ${CAIDA_SQL} and not', '${MAS_VIVO_SQL} and not', 'no gasta los 10 minutos del OK'],
  [ME, '((${MAS_VENCIDO_SQL} and not ${CAIDA_SQL}) or (${MAS_VIVO_SQL} and ${CAIDA_SQL} and ${TARJETA_HASTA_SQL} <= now()))', '${MAS_VENCIDO_SQL}', 'también se acaba'],
  ['apps/web/lib/otra-tarjeta.ts', "(o.details - 'rec10') || jsonb_build_object('weighed_at', now())", 'o.details', 'el plazo del OK cuenta desde la otra tarjeta'],
  [ME, 'tt.mas > 0 && !tt.caida ? tt.mas : null', 'tt.mas > 0 ? tt.mas : null', 'la pantalla no pregunta por más'],
  ['apps/web/app/panel/MercadoPanel.tsx', 'x.okMas == null && !t.caida;', 'x.okMas == null;', 'la pantalla no pregunta por más'],
  [`${P}acciones.ts`, '), visto);', '));', 'la acción pasa lo que la persona vio'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
