// 24 dic (Seguridad · S-48, Mercados) · Guardián mercadoCobraLoVisto (dinero: CE, nace con su «al revés»): el mercado cobra solo lo que la persona vio.
//   (1) mirarYAprobar mira con el candado puesto (merc-mas → cobros → pedido), compara con montoVisto y escribe lo aprobado en esa misma transacción; aprobarPeso vuelve a mirar
//       después de retener y no cobra sin un «ok».
//   (2) liquidarMercado no pasa de lo aprobado, ni en el reparto de la comisión.
//   (3) Volver a pesar, «No hay» y aceptar un cambio corrigen el pedido ya mandado: el OK de antes ya no vale y lo retenido de más se suelta.
//   (4) Cada retención de más lleva su número en la fila y en la llave.
//   (7) Con la tarjeta caída no se pide ni se retiene el OK por más; con otra puesta, sus 10 minutos empiezan ahí; y esa espera también se acaba.
//   (5) Las pantallas mandan lo que enseñan: el total del botón y, si lo hay, lo que se retiene de más.
// Al revés: pruebas/alreves/alrevesMercadoCobraLoVisto.cjs. Lo que pasa de verdad (reglas y carreras, hasta la pasarela): pruebas/e2e/mer0-dinero.cjs.
const G = "mercadoCobraLoVisto";
export const NOMBRE = G;
const ME = "apps/web/lib/mercado.ts", P = "apps/web/app/(app)/mercado/[num]/", ES = `${P}MercadoEstado.tsx`, AC = `${P}acciones.ts`, BA = "apps/web/lib/barrido.ts", CO = "apps/web/lib/cobros.ts", OT = "apps/web/lib/otra-tarjeta.ts", PM = "apps/web/app/panel/MercadoPanel.tsx", TX = "apps/web/lib/admin-tx.ts";

export function mercadoCobraLoVisto({ existsSync, falla, sinComent }) {
  for (const f of [ME, ES, AC, BA, CO, TX, OT, PM]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const u = (t) => t.replace(/\s+/g, " "), m = sinComent(ME), fn = (n) => { const i = m.search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : u(m.slice(i, m.indexOf("\n}", i))); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  const no = (f, que) => falla(G, f, 0, que);
  // (1)
  const mi = fn("mirarYAprobar"), ap = fn("aprobarPeso"), oc = fn("opConCobros");
  if (!orden(oc, "await ponerAcceso(c,", "pg_advisory_xact_lock(hashtext('merc-mas:' || $1))", "await tomarCobros(c, o.id);", "return opDe(c, numero, filtro, true);")
    || !orden(mi, "const o = await opConCobros(c, numero, { userId });", "if (o.det.approved_at) return {", 'if (o.status !== "confirmed" || !["pesado", "listo", "camino"].includes(o.detail ?? "")) return para(', "if ((await c.query(`select 1 from change_proposals where operation_id = $1::bigint and kind = 'items' and status = 'open' limit 1`, [o.id])).rowCount) return para(", "if (o.det.ok_mas_no) return para(", "const t = await totales(c, o.id);", "const v = montoVisto(visto, { total: t.real, ...(t.mas > 0 ? { deposito: t.mas } : {}) }", "if (!v.vale) return para(", "jsonb_build_object('approved_at', now(), 'approved_total', $2::int) where id = $1::bigint and status = 'confirmed' and not (details ? 'approved_at')`, [o.id, t.real])"))
    no(ME, "«Está bien, cobrar» mira el pedido bloqueado, lo compara con lo que la persona vio y escribe lo aprobado, en ese orden y en una transacción");
  if (!orden(mi, "return { q: \"ok\"", "}); await soltarMarcadas(suelta);", "await soltarVerificadas(userId, op, numero); return m;")) no(ME, "lo que la mirada soltó en la base se suelta de la tarjeta, con la verificación del banco que ya no va, antes de contestar");
  if (/pasarela\.|liquidarMercado\(|retenerMas\(/.test(mi)) no(ME, "la mirada no llama a la pasarela con el pedido tomado");
  if (!/para = async \(r: ResM\): Promise<Mirada> => \{ if \(retenido\) suelta = await marcarSoltadas\(c, o\.id\);/.test(mi)) no(ME, "si cambió después de retener, lo de más se suelta");
  if (!orden(ap, "let m = await mirarYAprobar(userId, numero, visto, 0);", "await retenerMas(", "m = await mirarYAprobar(userId, numero, visto, mas);", 'if (m.q === "no") return m.r;', 'if (m.q === "falta") return {', "await liquidarMercado(m.id")) no(ME, "después de retener de más se vuelve a mirar, y sin un «ok» no se cobra");
  if ((m.match(/'approved_at', now\(\)/g) ?? []).length !== 1) no(ME, "un pedido se aprueba en un solo lugar (mirarYAprobar)");
  // (2)
  const li = fn("liquidarMercado");
  if (!li.includes("const sobre = Math.min(t.real, t.retenido + t.cobrado, tope ?? t.real);") || !li.includes("Math.max(1, sobre)") || !fn("tomarCobros").includes("(details->>'approved_total')::int as tope")) no(ME, "nunca se cobra más de lo que la persona aprobó, tampoco al repartir la comisión");
  // (3)
  const co = fn("corregir"), ma = fn("marcarSoltadas");
  if (!orden(co, "status_detail = 'preparando', details = (details - 'ok_mas' - 'ok_mas_no' - 'weighed_at' - 'rec10')", "const L = await marcarSoltadas(c, o.id);", "return async () => { await soltarMarcadas(L); await soltarVerificadas(o.uid, o.id, numero);", 'await avisar(numero, "merc_corrige"')) no(ME, "corregir un pedido mandado borra el OK de antes, suelta lo de más y avisa");
  if (!ma.includes("p.kind = 'extra' and p.status = 'held' and o.status = 'confirmed' and not (o.details ? 'approved_at')")) no(ME, "solo se suelta lo retenido de más, y nunca lo de un pedido aprobado");
  for (const [f, x] of [["pesarLinea", "if (p.cambio) luego = await corregir(c, o, numero"], ["noHay", "luego = await corregir(c, o, numero"], ["decidirSustituto", "luego = si ? await corregir(c, o, numero"]]) if (!fn(f).includes(x) || !fn(f).includes("o.det.approved_at")) no(ME, `${f}: cambia un pedido ya mandado sin corregirlo, o uno ya aprobado`);
  // (4)
  const rm = fn("retenerMas");
  if (!orden(rm, "pg_advisory_xact_lock(hashtext('merc-mas:' || $1))", "${PIDE_MAS_SQL}`, [opId])).rowCount;", "if (!va || (await totales(c, opId)).mas !== mas)", "const linea = String(seq), idem = `merc-mas-${opId}-${linea}-${p.pm.slice(-24)}`;", "await soltarVerifs(", "await pasarela.retener(", "pago: `merc-mas-${opId}-`, idem: `merc-mas-${opId}-${linea}-${p.pm.slice(-24)}`", 'kind: "extra", seq })')) no(ME, "cada retención de más lleva su número y su llave, y no se repite si ya está o ya no hace falta");
  if (!/p\.kind in \('full', 'extra'\) and p\.status <> 'released'\) as ret/.test(fn("totales"))) no(ME, "lo soltado no cuenta como retenido");
  // (6) Todo el que cierra o suelta espera (await) a que la tarjeta se suelte, y lo que no salió o quedó a medias lo termina el barrido.
  const nm = fn("noMasMercado"), ps = fn("pasoMercado"), so = fn("soltarMarcadas"), re = fn("repararMercado"), sv = fn("soltarVerificadas");
  if (!orden(nm, "await opConCobros(c, numero, { userId })", "'ok_mas_no', now()", "return marcarSoltadas(c, o.id);", "await soltarMarcadas(L); await soltarVerificadas(userId, op, numero);")) no(ME, "«No, que corten» suelta lo retenido de más y la verificación del banco");
  if (!orden(ps, 'const cierra = await cerrarSinNada(c, o.id, numero, "member", actorId);', "const D = await cierra(), n = dineroNegocio(D);", "soltada = vistaSoltada(D[0]); dice = {", "if (r.ok && despues) await (despues as () => Promise<void>)();")) no(ME, "pasoMercado: el pedido que se cierra sin nada suelta la tarjeta");
  if (!orden(ps, "await opConCobros(c, numero, { negocio })", "if (!o.det.approved_at) suelta = await marcarSoltadas(c, o.id); const t = await totales(c, o.id);", "if (t.mas > 0) return falta(t.mas); if (t.viva > 0 && !o.det.approved_at) return falta(t.viva);", "await soltarMarcadas(suelta);")) no(ME, "pasoMercado: lo retenido de más sin aprobar no pasa a otro peso ni sale con el pedido");
  if (!orden(fn("vencerMercado"), "return cerrarSiNada(c, o, x.number); });", "if (luego) await luego();")) no(ME, "vencerMercado: el pedido que se cierra solo suelta la tarjeta");
  if (!orden(fn("decidirSustituto"), ": await cerrarSiNada(c, o, numero);", "const D = luego ? await (luego as () => Promise<DevCancelar[] | void>)() : null;")) no(ME, "decidirSustituto: lo que deja para después de guardar se hace");
  for (const f of ["pesarLinea", "noHay"]) if (!fn(f).includes("if (r.ok && luego) await (luego as () => Promise<void>)();")) no(ME, `${f}: lo que deja para después de guardar se hace`);
  if (!orden(so, "const r = await soltarSuelta(p.pi,", 'pago: p.id, luego: "sigue" });', 'if (r.e !== "liberada") { if (r.e === "retenida") sin.push(p.held); continue; }', "set failure_code = null")) no(ME, "lo soltado en la base sigue pendiente hasta que la pasarela lo suelta");
  if (!orden(re, "await soltarMarcadas((await qAcceso<Marcada>(", "p.status = 'released' and p.failure_code = 'soltar'", "order by p.updated_at, p.id limit 20")) no(ME, "repararMercado insiste con lo que la pasarela no soltó, lo que lleva más sin intentarse primero");
  if (!orden(re, "${SIN_OK_SQL}", "await soltarMarcadas(await txAcceso(", "marcarSoltadas(c, x.op, true)")) no(ME, "repararMercado suelta lo retenido de más cuyo OK ya no está en pie");
  if (!u(sinComent(BA)).includes("select business_id, min(updated_at) from payments where status = 'released' and failure_code = 'soltar'")) no(BA, "el barrido va a los negocios con algo por soltar");
  if ((u(sinComent(CO)).match(/where id = \$1::bigint and \(status = 'held' or failure_code = 'soltar'\) returning/g) ?? []).length !== 2) no(CO, "soltarSuelta anota el intento y lo cobrado también en lo que la base ya dio por soltado");
  if (!li.includes("const monto = p.cobra ? Math.min(resto, p.held) : 0;") || !orden(fn("tomarCobros"), 'if (o && !o.ap) o.tope = P.filter((p) => p.kind === "full" && p.st !== "released")', 'cobra: p.kind === "full" || !!o?.ap')) no(ME, "sin el OK escrito, lo retenido de más no se cobra");
  if (!orden(sv, "try {", "pg_advisory_xact_lock(hashtext('merc-mas:' || $1))", "await soltarVerifs((await c.query<Verif>(VERIF_SQL, v)).rows.filter((a) => a.amt !== mas)")) no(ME, "la verificación del banco se suelta con el candado del OK por más, y no la del monto que todavía se pide");
  if (!/when p\.failure_code = 'soltar' then 0 else p\.held_cents end/.test(fn("totales")) || !u(sinComent(TX)).includes("case when m.sol then 0 when m.status = 'released' then m.h")) no(ME, "lo que todavía no salió de la tarjeta no se dice liberado");
  // (7) Lo de verdad, con las carreras: pruebas/e2e/merc-ok-tarjeta-caida.cjs.
  const mu = u(m), SINT = "${MAS_VIVO_SQL} and ${CAIDA_SQL} and ${TARJETA_HASTA_SQL} <= now()", CAE = "const CAIDA_SQL = `exists (select 1 from payments cq where cq.operation_id = o.id and cq.kind = 'full' and cq.status = 'held' and cq.failure_code in ${CAPTURA_TERMINAL_SQL})`;";
  if (!mu.includes(CAE) || ![rm, sv].every((x) => x.includes("and not ${CAIDA_SQL} and ${PIDE_MAS_SQL}`")) || !ma.includes("or ${SIN_OK_SQL} or ${CAIDA_SQL})") || !mi.includes("if (t.caida && (t.mas > 0 || t.viva > 0)) return para({ ...PRIMERO_OTRA, cambio: true });") || !fn("totales").includes("${CAIDA_SQL} as caida")) no(ME, "con la tarjeta caída no se acepta ni se retiene el OK por más");
  if (!orden(ap, "let m = await mirarYAprobar(", 'if (m.q === "falta" && (await retencionMuerta(m.id)).muerta) {', "m = await mirarYAprobar(userId, numero, visto, 0);", 'if (m.q === "falta") return { ...PRIMERO_OTRA', "await retenerMas(")) no(ME, "antes de retener más se le pregunta al banco por la primera retención");
  if (!orden(ps, 'if (paso === "mandar" || paso === "mas") {', "if (p) await retencionMuerta(p.id);", "await opConCobros(") || !orden(fn("vencerOkMas"), "await retencionMuerta(p.id);", "await opConCobros(")) no(ME, "al mandar el peso, y antes de darlo por no contestado, se le pregunta al banco por la tarjeta");
  if (!orden(ps, "const pide = ", "if (pide && t.caida) return no(", "'ok_mas'")) no(ME, "el mercado no pide el OK por más con la tarjeta caída");
  if (!fn("vencerMercado").includes("${MAS_VIVO_SQL} and not ${CAIDA_SQL} and not (o.details ? 'rec10')") || !fn("vencerMercado").includes(`((\${MAS_VENCIDO_SQL} and not \${CAIDA_SQL}) or (${SINT}))`) || !fn("vencerOkMas").includes("not ${CAIDA_SQL} and ${MAS_VENCIDO_SQL}`, [o.id])).rowCount) {") || !fn("vencerOkMas").includes(`${SINT}\`, [o.id])).rowCount) return null;`) || !mu.includes("make_interval(mins => cfg_int('pedido_otra_tarjeta_min'))")) no(ME, "la espera de la otra tarjeta no gasta los 10 minutos del OK, y también se acaba");
  if (!orden(u(sinComent(OT)), "o.status_detail = 'pesado'", "not (o.details ? 'ok_mas_no') and not (o.details ? 'approved_at') then (o.details - 'rec10') || jsonb_build_object('weighed_at', now())")) no(OT, "el plazo del OK cuenta desde la otra tarjeta");
  if (!mu.includes("tt.mas > 0 && !tt.caida ? tt.mas : null") || !u(sinComent(PM)).includes("x.okMas == null && !t.caida;")) no(ME, "la pantalla no pregunta por más con la tarjeta caída");
  // (5)
  const es = u(sinComent(ES)), ac = u(sinComent(AC));
  if (!es.includes("mercAprobar(v.numero, { total: t.real, ...(v.okMas != null ? { deposito: v.okMas } : {}) })") || (es.match(/"Está bien, cobrar ", "Looks good, charge "\)\}\$\{money\(t\.real\)\}/g) ?? []).length !== 2) no(ES, "la pantalla manda el total que enseña en el botón y lo que se retiene de más");
  if (!ac.includes('aprobarPeso(u.id, String(numero ?? ""), visto)')) no(AC, "la acción pasa lo que la persona vio");
}
