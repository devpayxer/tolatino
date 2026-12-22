// 22 dic · direccionDelPedido: lo exacto de dónde vive una persona no sale de la base si no toca (apps/web/lib/lugar-pedido.ts, ÚNICO lugar de la regla).
// La hermana para las citas es direccionDelCliente. Afirma:
// (1) VE_AL_CLIENTE y VE_LA_CASA son exactamente la regla: aceptado; entregado, un día más; y, para el negocio, mientras haya una ayuda abierta. Un nulo es «no».
// (2) DETALLES_PARA_NEGOCIO deja solo el código postal y las millas cuando no toca.
// (3) El detalle del pedido del panel lee details y el teléfono solo por ahí, y la vista de solo lectura del equipo nunca los trae.
// (4) Las pantallas del cliente que enseñan la casa de quien trabaja desde casa (pedido, mercado, apartado, renta, mesa, evento y recibo) preguntan VE_LA_CASA.
// (5) La nota general del pedido pasa por la misma regla que la de cada plato (notaLinea).
// Al revés: pruebas/alreves/alrevesDireccionPedido.cjs. De punta a punta: pruebas/e2e/direccion-pedido.cjs.
export const NOMBRE = "direccionDelPedido";

export function direccionDelPedido({ readFileSync, existsSync, falla, sinComent }) {
  const G = NOMBRE, L = "apps/web/lib/lugar-pedido.ts", P = "apps/web/lib/pedidos.ts", V = "apps/web/app/panel/[id]/[[...r]]/page.tsx", C = "apps/web/lib/pedir.ts";
  if (!existsSync(L)) return falla(G, L, 0, "falta el lugar único de la regla");
  const l = sinComent(L), DIA = "${o}.status = 'done' and ${o}.done_at > now() - interval '24 hours'";
  if (!l.includes("const UN_DIA_MAS = (o: string) => `" + DIA + "`;")) falla(G, L, 0, "entregado se ve un día más, no más (24 horas desde done_at)");
  if (!l.includes("`coalesce(${o}.status = 'confirmed' or (${UN_DIA_MAS(o)}) or (${o}.status = 'done' and exists (select 1 from help_requests hr where hr.operation_id = ${o}.id and hr.status <> 'resolved')), false)`"))
    falla(G, L, 0, "VE_AL_CLIENTE: aceptado, un día más, o con una ayuda abierta; un nulo es «no»");
  if (!l.includes("export const VE_LA_CASA = (o: string) => `coalesce(${o}.status = 'confirmed' or (${UN_DIA_MAS(o)}), false)`;")) falla(G, L, 0, "VE_LA_CASA: aceptado y un día más; un nulo es «no»");
  if (!l.includes("`case when ${ve} then ${o}.details else (${o}.details - 'to' - 'drop') || case when ${o}.details ? 'to' then jsonb_build_object('to', jsonb_build_object('zip', ${o}.details->'to'->'zip', 'mi', ${o}.details->'to'->'mi')) else '{}'::jsonb end end`"))
    falla(G, L, 0, "DETALLES_PARA_NEGOCIO: sin permiso, solo el código postal y las millas");
  // (3)
  const p = sinComent(P), i = p.indexOf("export async function pedidoNegocio("), cuerpo = i < 0 ? "" : p.slice(i, p.indexOf("\nexport ", i + 10));
  if (!/const VE = soloVer \? "false" : VE_AL_CLIENTE\("o"\);/.test(cuerpo)) falla(G, P, 0, "pedidoNegocio pregunta VE_AL_CLIENTE, y la vista del equipo nunca ve la dirección");
  if (!cuerpo.includes('${DETALLES_PARA_NEGOCIO("o", VE)} as details') || /\bo\.details(?!\?)[,\s]/.test(cuerpo.slice(cuerpo.indexOf("`select"), cuerpo.indexOf("const o = r.rows[0]")))) falla(G, P, 0, "pedidoNegocio lee details solo por DETALLES_PARA_NEGOCIO");
  if (!cuerpo.includes("case when ${VE} then u.phone end as phone") || (cuerpo.match(/u\.phone/g) ?? []).length !== 1) falla(G, P, 0, "pedidoNegocio trae el teléfono del cliente solo cuando toca");
  if (!/pedidoNegocio\(d\.id, ruta\.det\.slice\(4\), !!acc\.soloVer\)/.test(sinComent(V))) falla(G, V, 0, "el panel le dice a pedidoNegocio que es la vista de solo lectura del equipo");
  // (4)
  for (const f of ["pedir", "mercado", "apartados", "evento-privado", "rentas", "reservas", "correo/recibos"].map((x) => `apps/web/lib/${x}.ts`)) {
    const t = sinComent(f);
    if (!t.includes('b.works_from_home and not ${VE_LA_CASA("o")} then null')) falla(G, f, 0, "la casa de quien trabaja desde casa sale solo con VE_LA_CASA");
    if (/works_from_home and o\.status not in \('confirmed', 'done'\) then null|when o\.status in \('confirmed', 'done'\) then b\.geo/.test(t)) falla(G, f, 0, "la casa de quien trabaja desde casa se queda a la vista en lo ya terminado");
  }
  // (5)
  if (!/const nCli = notaLinea\(p\.nota\);[^\n]*\n\s*if \(!nCli\.ok\) return nCli;/.test(sinComent(C)) || /p\.nota\.trim\(\)/.test(sinComent(C))) falla(G, C, 0, "la nota general del pedido pasa por notaLinea (sin teléfonos, correos ni enlaces)");
}
