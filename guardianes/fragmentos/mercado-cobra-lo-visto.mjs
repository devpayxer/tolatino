// 24 dic (Seguridad · S-48, Mercados) · Guardián mercadoCobraLoVisto (dinero: CE, nace con su «al revés»): el mercado cobra solo lo que la persona vio.
//   (1) mirarYAprobar mira con el candado puesto (merc-mas → cobros → pedido), compara con montoVisto y escribe lo aprobado en esa misma transacción; aprobarPeso vuelve a mirar
//       después de retener y no cobra sin un «ok».
//   (2) liquidarMercado no pasa de lo aprobado, ni en el reparto de la comisión.
//   (3) Volver a pesar, «No hay» y aceptar un cambio corrigen el pedido ya mandado: el OK de antes ya no vale y lo retenido de más se suelta.
//   (4) Cada retención de más lleva su número en la fila y en la llave.
//   (5) Las pantallas mandan lo que enseñan: el total del botón y, si lo hay, lo que se retiene de más.
// Al revés: pruebas/alreves/alrevesMercadoCobraLoVisto.cjs. Lo que pasa de verdad (reglas y carreras, hasta la pasarela): pruebas/e2e/mer0-dinero.cjs.
const G = "mercadoCobraLoVisto";
export const NOMBRE = G;
const ME = "apps/web/lib/mercado.ts", P = "apps/web/app/(app)/mercado/[num]/", ES = `${P}MercadoEstado.tsx`, AC = `${P}acciones.ts`;

export function mercadoCobraLoVisto({ existsSync, falla, sinComent }) {
  for (const f of [ME, ES, AC]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const u = (t) => t.replace(/\s+/g, " "), m = sinComent(ME), fn = (n) => { const i = m.search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : u(m.slice(i, m.indexOf("\n}", i))); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  const no = (f, que) => falla(G, f, 0, que);
  // (1)
  const mi = fn("mirarYAprobar"), ap = fn("aprobarPeso"), oc = fn("opConCobros");
  if (!orden(oc, "await ponerAcceso(c,", "await tomarCobros(c, o.id);", "return opDe(c, numero, filtro, true);")
    || !orden(mi, "pg_advisory_xact_lock(hashtext('merc-mas:' || $1))", "await opConCobros(c, numero, { userId })", "if (o.det.ok_mas_no) return para(", "const t = await totales(c, o.id);", "const v = montoVisto(visto, { total: t.real, ...(t.mas > 0 ? { deposito: t.mas } : {}) }", "if (!v.vale) return para(", "jsonb_build_object('approved_at', now(), 'approved_total', $2::int) where id = $1::bigint and status = 'confirmed' and not (details ? 'approved_at')`, [o.id, t.real])"))
    no(ME, "«Está bien, cobrar» mira el pedido bloqueado, lo compara con lo que la persona vio y escribe lo aprobado, en ese orden y en una transacción");
  if (/pasarela\.|liquidarMercado\(|retenerMas\(/.test(mi)) no(ME, "la mirada no llama a la pasarela con el pedido tomado");
  if (!/para = async \(r: ResM\): Promise<Mirada> => \{ if \(retenido\) suelta = await marcarSoltadas\(c, o\.id\);/.test(mi)) no(ME, "si cambió después de retener, lo de más se suelta");
  if (!orden(ap, "let m = await mirarYAprobar(userId, numero, visto, 0);", "await retenerMas(", "m = await mirarYAprobar(userId, numero, visto, mas);", 'if (m.q === "no") return m.r;', 'if (m.q === "falta") return {', "await liquidarMercado(m.id")) no(ME, "después de retener de más se vuelve a mirar, y sin un «ok» no se cobra");
  if ((m.match(/'approved_at', now\(\)/g) ?? []).length !== 1) no(ME, "un pedido se aprueba en un solo lugar (mirarYAprobar)");
  // (2)
  const li = fn("liquidarMercado");
  if (!li.includes("const sobre = Math.min(t.real, t.retenido + t.cobrado, tope ?? t.real);") || !li.includes("Math.max(1, sobre)") || !fn("tomarCobros").includes("(details->>'approved_total')::int as tope")) no(ME, "nunca se cobra más de lo que la persona aprobó, tampoco al repartir la comisión");
  // (3)
  const co = fn("corregir"), ma = fn("marcarSoltadas");
  if (!orden(co, "status_detail = 'preparando', details = (details - 'ok_mas' - 'ok_mas_no' - 'weighed_at' - 'rec10')", "await marcarSoltadas(c, o.id)", 'avisar(numero, "merc_corrige"')) no(ME, "corregir un pedido mandado borra el OK de antes, suelta lo de más y avisa");
  if (!ma.includes("p.kind = 'extra' and p.status = 'held' and not (o.details ? 'approved_at')")) no(ME, "solo se suelta lo retenido de más, y nunca lo de un pedido aprobado");
  for (const [f, x] of [["pesarLinea", "if (p.cambio) luego = await corregir(c, o, numero"], ["noHay", "luego = await corregir(c, o, numero"], ["decidirSustituto", "luego = si ? await corregir(c, o, numero"]]) if (!fn(f).includes(x) || !fn(f).includes("o.det.approved_at")) no(ME, `${f}: cambia un pedido ya mandado sin corregirlo, o uno ya aprobado`);
  // (4)
  const rm = fn("retenerMas");
  if (!orden(rm, "pg_advisory_xact_lock(hashtext('merc-mas:' || $1))", "if (ap || (await totales(c, opId)).mas !== mas)", "const idem = `merc-mas-${opId}-${seq}-${mas}-", "await pasarela.retener(", 'kind: "extra", seq })')) no(ME, "cada retención de más lleva su número y su llave, y no se repite si ya está o ya no hace falta");
  if (!/p\.kind in \('full', 'extra'\) and p\.status <> 'released'\) as ret/.test(fn("totales"))) no(ME, "lo soltado no cuenta como retenido");
  // (5)
  const es = u(sinComent(ES)), ac = u(sinComent(AC));
  if (!es.includes("mercAprobar(v.numero, { total: t.real, ...(v.okMas != null ? { deposito: v.okMas } : {}) })") || (es.match(/"Está bien, cobrar ", "Looks good, charge "\)\}\$\{money\(t\.real\)\}/g) ?? []).length !== 2) no(ES, "la pantalla manda el total que enseña en el botón y lo que se retiene de más");
  if (!ac.includes('aprobarPeso(u.id, String(numero ?? ""), visto)')) no(AC, "la acción pasa lo que la persona vio");
}
