// 22 dic · direccionDelPedido: lo exacto de dónde vive una persona no sale de la base si no toca (apps/web/lib/lugar-pedido.ts, ÚNICO lugar de la regla).
// La hermana para las citas es direccionDelCliente. Afirma:
// (1) VE_AL_CLIENTE y VE_LA_CASA son exactamente la regla: aceptado; entregado, un día más; y, para el negocio, mientras una ayuda espera respuesta y un día tras contestarla. Un nulo es «no».
// (2) DETALLES_PARA_NEGOCIO deja solo el código postal y las millas cuando no toca.
// (3) El detalle del pedido del panel lee details y el teléfono solo por ahí, y la vista de solo lectura del equipo nunca los trae.
// (4) Las pantallas del cliente que enseñan la casa de quien trabaja desde casa (pedido, mercado, apartado, renta, mesa, evento, recibo, cita, fiesta, noche, viaje e inscripción) preguntan VE_LA_CASA.
// (5) La nota general del pedido pasa por la misma regla que la de cada plato (notaLinea).
// (6) VE_LA_NOTA y VE_LA_NOTA_FECHA (la nota de la persona, para el negocio) son exactamente su regla: quien use otra, cambia esto y su prueba (pruebas/e2e/nota-para-negocio.cjs).
// Al revés: pruebas/alreves/alrevesDireccionPedido.cjs. De punta a punta: pruebas/e2e/direccion-pedido.cjs.
export const NOMBRE = "direccionDelPedido";

const cuerpoFactura = (t) => { const i = t.indexOf("export async function facturaMayoreo("); return i < 0 ? "telefono:" : t.slice(i, t.indexOf("\n}", i)); };
export function direccionDelPedido({ existsSync, falla, sinComent, archivos }) {
  const G = NOMBRE, L = "apps/web/lib/lugar-pedido.ts", P = "apps/web/lib/pedidos.ts", V = "apps/web/app/panel/[id]/[[...r]]/page.tsx", C = "apps/web/lib/pedir.ts";
  if (!existsSync(L)) return falla(G, L, 0, "falta el lugar único de la regla");
  const l = sinComent(L), DIA = "${o}.status = 'done' and ${o}.done_at > now() - interval '24 hours'";
  if (!l.includes("const UN_DIA_MAS = (o: string) => `" + DIA + "`;")) falla(G, L, 0, "entregado se ve un día más, no más (24 horas desde done_at)");
  if (!l.includes("`coalesce(${o}.status = 'confirmed' or (${UN_DIA_MAS(o)}) or (${o}.status = 'done' and exists (select 1 from help_requests hr where hr.operation_id = ${o}.id and ${AYUDA_DE_HOY(\"hr\")} and (hr.status in ('open', 'escalated') or (hr.status = 'answered' and hr.reply_at > now() - interval '24 hours')))), false)`"))
    falla(G, L, 0, "VE_AL_CLIENTE: aceptado, un día más, o con una ayuda sin contestar (un día más tras contestarla); un nulo es «no»");
  if (!l.includes("export const VE_LA_CASA = (o: string) => `coalesce(${o}.status = 'confirmed' or (${UN_DIA_MAS(o)}), false)`;")) falla(G, L, 0, "VE_LA_CASA: aceptado y un día más; un nulo es «no»");
  if (!l.includes("`case when ${ve} then ${o}.details else (${o}.details - 'to' - 'drop') || case when ${o}.details ? 'to' then jsonb_build_object('to', jsonb_build_object('zip', ${o}.details->'to'->'zip', 'mi', ${o}.details->'to'->'mi')) else '{}'::jsonb end end`"))
    falla(G, L, 0, "DETALLES_PARA_NEGOCIO: sin permiso, solo el código postal y las millas");
  // (6)
  for (const [t, m] of [
    ["${o}.status in ('pending', 'change_proposed') or (${enMarcha}) or (${UN_DIA_MAS(o)}) or (${SIN_PAGAR(o)}), false) or ${CASO_ABIERTO(o)}`;", "sin contestar, en marcha, un día más, sin pagar o con un caso abierto; un nulo es «no»"],
    ["`${o}.status = 'done' and ${o}.local_paid = 'unpaid' and ${o}.done_at > now() - interval '30 days'`", "lo que el negocio anotó sin pagar, hasta 30 días"],
    ["hr.reply_at > now() - interval '24 hours'))) or exists (select 1 from disputes dp where dp.operation_id = ${o}.id and ${DISPUTA_DE_HOY(\"dp\", o)} and dp.status in ('needs_response', 'under_review'))`", "una ayuda abierta (un día más tras contestarla) o una disputa sin cerrar"],
    ["export const VE_LA_NOTA = (o: string) => `(${NOTA(o, `${o}.status = 'confirmed'`)})`;", "en marcha es confirmado"],
    ["export const VE_LA_NOTA_FECHA = (o: string) => `(${NOTA(o, `${o}.status = 'confirmed' and ${o}.scheduled_at > now() - interval '48 hours'`)})`;", "lo que nadie cierra, hasta dos días después de su hora"],
  ]) if (!l.includes(t)) falla(G, L, 0, `VE_LA_NOTA: ${m}`);
  // (3)
  const p = sinComent(P), i = p.indexOf("export async function pedidoNegocio("), cuerpo = i < 0 ? "" : p.slice(i, p.indexOf("\nexport ", i + 10));
  if (!/const VE = soloVer \? "false" : VE_AL_CLIENTE\("o"\);/.test(cuerpo)) falla(G, P, 0, "pedidoNegocio pregunta VE_AL_CLIENTE, y la vista del equipo nunca ve la dirección");
  if (!cuerpo.includes('${DETALLES_PARA_NEGOCIO("o", VE)} as details') || /\bo\.details\s*(->|::|,|\s+(as|from)\b)/.test(cuerpo)) falla(G, P, 0, "pedidoNegocio lee details solo por DETALLES_PARA_NEGOCIO");
  if (!cuerpo.includes("case when ${VT} then u.phone end as phone") || (cuerpo.match(/\b\w+\.phone\b(?!\s*:)/g) ?? []).filter((x) => x !== "o.phone").length !== 1) falla(G, P, 0, "pedidoNegocio trae el teléfono del cliente solo cuando toca");
  if (!cuerpo.includes('case when ${soloVer ? "false" : VE_LA_NOTA("o")} then o.customer_note end as customer_note, ${soloVer ? "false" : VE_LA_NOTA("o")} as ve_nota,') || !cuerpo.includes("case when $2::boolean then instructions end as instructions") || (cuerpo.match(/o\.customer_note/g) ?? []).length !== 2) falla(G, P, 0, "pedidoNegocio trae la nota del pedido y la de cada plato solo con VE_LA_NOTA");
  const EP = "apps/web/lib/encargos-panel.ts", ep = sinComent(EP), RS = "apps/web/lib/reservas.ts";
  if (!ep.includes('case when ${soloLectura() ? "false" : VE_LA_NOTA("o")} then o.customer_note end as nota, ${soloLectura() ? "false" : VE_LA_NOTA("o")} as "veNota",') || !ep.includes("case when operation_id = any($2::bigint[]) then instructions end as nota")) falla(G, EP, 0, "la agenda de encargos trae la nota y la de cada producto solo con VE_LA_NOTA");
  const rs = sinComent(RS);
  if (!rs.includes('const NOTA = soloLectura() ? "false" : VE_LA_NOTA_FECHA("o");') || !rs.includes("case when ${NOTA} then o.customer_note end as nota,")) falla(G, RS, 0, "la nota de una mesa sale al restaurante solo con VE_LA_NOTA_FECHA (la lista)");
  if (!/const lee = !soloLectura\(\) && !!\(await qAcceso\(\{ negocio \}, `select 1 [^`]*and \$\{VE_LA_NOTA_FECHA\("o"\)\}`/.test(rs) || !rs.includes("...(lee ? {} : { nota: null, occ: null, needs: [], otro: null })")) falla(G, RS, 0, "la nota de una mesa sale al restaurante solo con VE_LA_NOTA_FECHA (el detalle)");
  if (!sinComent("apps/web/lib/datos/exportar.ts").includes('case when not ${YA_ERA_DE_OTRO()} and not ${OPERACION_DELICADA("o")} and ${VE_LA_NOTA("o")} then o.customer_note end as nota_del_cliente')) falla(G, "apps/web/lib/datos/exportar.ts", 0, "el archivo del negocio lleva la nota de la persona solo con VE_LA_NOTA");
  if (!/pedidoNegocio\(d\.id, ruta\.det\.slice\(4\), !!acc\.soloVer\)/.test(sinComent(V))) falla(G, V, 0, "el panel le dice a pedidoNegocio que es la vista de solo lectura del equipo");
  // (4)
  for (const f of ["pedir", "mercado", "apartados", "evento-privado", "rentas", "reservas", "correo/recibos", "citas", "fiestas-reservas", "noche-reservas", "viajes", "inscripciones"].map((x) => `apps/web/lib/${x}.ts`)) {
    const t = sinComent(f);
    const F = f.endsWith("/reservas.ts") ? "VE_LA_CASA_MESA" : "VE_LA_CASA";
    if (!t.includes('b.works_from_home and not ${' + F + '("o")} then null')) falla(G, f, 0, "la casa de quien trabaja desde casa sale solo con VE_LA_CASA");
    if (/works_from_home and o\.status not in \('confirmed', 'done'\) then null|when o\.status in \('confirmed', 'done'\) then b\.geo/.test(t)) falla(G, f, 0, "la casa de quien trabaja desde casa se queda a la vista en lo ya terminado");
  }
  if (!l.includes("export const VE_LA_CASA_MESA = (o: string) => `(${VE_LA_CASA(o)} and ${o}.scheduled_at > now() - interval '48 hours')`;")) falla(G, L, 0, "VE_LA_CASA_MESA: una mesa que nadie cierra deja de enseñar la casa dos días después de su hora");
  // (6) Tiendas: la calle del envío, a la tienda solo cuando toca; al equipo, nunca.
  const A = "apps/web/lib/apartados.ts", a = sinComent(A);
  if (!a.includes('const VE = "usuario" in quien ? "true" : soloVer ? "false" : VE_AL_CLIENTE("o");') || !a.includes("nullif(case when ${VE} then concat_ws(") || (a.match(/'street'/g) ?? []).length !== 1) falla(G, A, 0, "la calle de un envío sale a la tienda solo con VE_AL_CLIENTE, y al equipo nunca");
  if (!/apartadoPanel\(d\.id, ruta\.det\.slice\(4\), !!acc\.soloVer\)/.test(sinComent(V))) falla(G, V, 0, "el panel le dice a apartadoPanel que es la vista de solo lectura del equipo");
  // (6b) Mayoreo (P-3): la calle de la entrega y el teléfono del comprador, al mayorista solo cuando toca y al equipo nunca; la calle del comprador, con el pedido aceptado (va en la factura). La factura no lleva teléfono.
  const MY = "apps/web/lib/mayoreo.ts", my = sinComent(MY);
  if (!my.includes('const VE_LA_ENTREGA = `($2::uuid is not null or (not $4::boolean and ${VE_AL_CLIENTE("o")}))`;') || !my.includes('${DETALLES_PARA_NEGOCIO("o", VE_LA_ENTREGA)} as det,') || !my.includes('"negocio" in quien ? quien.negocio : null, equipo]') || /\bo\.details as det\b/.test(my)) falla(G, MY, 0, "vistaMayoreo: la calle de la entrega sale al mayorista solo con VE_AL_CLIENTE, y al equipo nunca");
  if (!my.includes("case when $4::boolean then telefono end as telefono, case when $3::boolean then calle end as calle") || !my.includes('[o.id, equipo, "userId" in quien || o.status === "confirmed" || o.status === "done", o.veTel]') || !my.includes('${VE_LA_ENTREGA} as "veTel"')) falla(G, MY, 0, "vistaMayoreo: el teléfono del comprador sale al mayorista solo con VE_AL_CLIENTE; la calle, con el pedido aceptado");
  if (/telefono/.test(/export type FacturaMayoreo = [^\n]*/.exec(my)?.[0] ?? "telefono") || /telefono:/.test(cuerpoFactura(my)) || /c\.telefono/.test(sinComent("apps/web/lib/mayoreo-factura.ts"))) falla(G, MY, 0, "la factura no lleva el teléfono del comprador");
  if (!my.includes('b.works_from_home and not ${VE_LA_CASA("o")} then null')) falla(G, MY, 0, "la casa de quien trabaja desde casa sale solo con VE_LA_CASA");
  // (7) Quién lee la calle o el apartamento de un pedido: lista cerrada (quien lo hizo, quien lo lleva y el panel con su regla).
  const LEE = new Set(["app/(app)/pedido/[num]/Pedido.tsx", "app/panel/Pedidos.tsx", "lib/apartados.ts", "lib/drive-despacho.ts", "lib/mayoreo.ts", "lib/pedidos.ts", "lib/pedir.ts", "lib/repartidor-ofertas.ts", "lib/repartidor.ts", "lib/repartidor-pase.ts"].map((x) => `apps/web/${x}`));
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x) && !LEE.has(x))) if (/'to'\s*->>?\s*'(street|apt)'|\bto(!|\?)?\.(street|apt)\b/.test(sinComent(f))) falla(G, f, 0, "lee la calle del cliente de un pedido: por lib/lugar-pedido.ts, y a la lista cerrada con su motivo");
  // (7c) Pasar un pedido que ya salió (repartidor2-6): antes de confirmarlo, la calle sin número y nada más.
  const PS = "apps/web/lib/repartidor-pase.ts", ps = sinComent(PS);
  if (ps.split("calle_sin_numero(o.details->'to'->>'street') as calle").length !== 2 || ps.split("'street'").length !== 2 || /o\.details as|'apt'/.test(ps)) falla(G, PS, 0, "a quien le pasan un pedido ve la calle sin número hasta que lo confirma");
  // (7b) Lo ofrecido y sin aceptar: la calle sin número (la completa, al aceptar), como en los envíos.
  const RO = "apps/web/lib/repartidor-ofertas.ts", ro = sinComent(RO);
  if (ro.split("calle_sin_numero(o.details->'to'->>'street') as calle").length !== 3 || ro.split("'street'").length !== 3 || /o\.details as det/.test(ro)) falla(G, RO, 0, "la oferta de un pedido enseña la calle sin número hasta que alguien la acepta");
  // (8) La casa de quien cocina en casa no se copia dentro del pedido (saldría en «mis datos» sin aceptar).
  for (const f of [C, "apps/web/lib/mercado.ts", "apps/web/lib/ayuda.ts"]) if (/address: (b|h\.det\?)\.address/.test(sinComent(f).replace("direccion: b.casa ? null : b.address", ""))) falla(G, f, 0, "la dirección del negocio no se copia en details");
  // (5)
  if (!/const nCli = notaLinea\(p\.nota\);[^\n]*\n\s*if \(!nCli\.ok\) return nCli;/.test(sinComent(C)) || /p\.nota\.trim\(\)/.test(sinComent(C))) falla(G, C, 0, "la nota general del pedido pasa por notaLinea (sin teléfonos, correos ni enlaces)");
  for (const [f, re] of [["mercado", /const nG = notaLinea\(p\.nota\);\s*if \(!nG\.ok\) return/], ["reservas", /const nx = notaLinea\(f\.note\); if \(!nx\.ok\) return nx;/], ["evento-privado", /const nx = notaLinea\(nota, 300\); if \(!nx\.ok\) return nx;/], ["apartados", /const nx = notaLinea\(nota\); if \(!nx\.ok\) return nx;[\s\S]*const nx = notaLinea\(nota0\.slice\(0, 200\)\); if \(!nx\.ok\) return nx;/]])
    if (!re.test(sinComent(`apps/web/lib/${f}.ts`))) falla(G, `apps/web/lib/${f}.ts`, 0, "la nota general pasa por notaLinea (sin teléfonos, correos ni enlaces)");
}
