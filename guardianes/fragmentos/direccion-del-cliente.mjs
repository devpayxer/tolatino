// 22 dic · Guardián direccionDelCliente (datos personales): la dirección de un cliente y cómo entrar a su casa llegan al negocio con la misma regla que el lugar
// del carro (lugarDelCarro). (1) UNA función decide, en el servidor y dentro de la consulta: lib/lugar-auto.ts direccionCita (la completa y cómo entrar, solo
// para el negocio de esa cita, con la cita confirmada y nunca en la vista de solo lectura del equipo; mientras espera, las millas desde el centro de la zona;
// cuando termina, nada). (2) El panel (citas, solicitudes, fiestas y viajes) la toma de ahí y no lee la copia de la cita ni de la solicitud; la visita en casa y
// el apartado con envío, solo confirmados. (3) Fuera de la lista cerrada de archivos nadie nombra esas copias. (4) Cómo entrar se borra a los días de
// Configuración (sp_notas_purga_dias) de que la cita termina, en sus tres copias, y su índice lo sostiene.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesDireccionCliente.cjs.
const G = "direccionDelCliente";
export const NOMBRE = G;

export function direccionDelCliente({ readFileSync, existsSync, falla, sinComent, codigo }) {
  const L = "apps/web/lib/", LA = `${L}lugar-auto.ts`, CP = `${L}citas-panel.ts`, S = `${L}solicitudes.ts`, F = `${L}fiestas-reservas.ts`, V = `${L}viajes.ts`, VI = `${L}visitas-inm.ts`, AP = `${L}apartados.ts`,
    CF = `${L}citas-flujo.ts`, IX = "packages/db/migrations/0581_operations_entrada_idx.sql";
  for (const f of [LA, CP, S, F, V, VI, AP, CF, IX]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la dirección del cliente");
  // (5) 25 dic · Lo que se manda al banco en una disputa: a domicilio o delicada, sin la conversación (nadie puede tapar con certeza una dirección escrita a mano), sin la dirección del negocio y sin el nombre de lo aprobado.
  { const D = `${L}disputas.ts`, d = sinComent(D);
    if (!d.includes("sinChat: o.dom || o.neutro,") || !d.includes('...(e.sinChat ? [] : [{ kind: "conversacion" as const,') || d.split('kind: "conversacion"').length !== 2 || !d.includes("o.dir && !e.sinChat ?") || !d.includes("neutro ? `${SIN_SERVICIO.en} / ${SIN_SERVICIO.es}` : x.n") || !d.includes(": L, staffId, o.neutro);")) falla(G, D, 0, "la evidencia de una cita a domicilio o delicada puede llevar al banco la dirección, cómo entrar o qué servicio era"); }
  const una = (t) => t.replace(/\s+/g, " ");
  const fn = (f, nombre) => { const t = sinComent(f), i = t.search(new RegExp(`\\n(?:export )?(?:async )?function ${nombre}\\(`)); if (i < 0) { falla(G, f, 0, `falta ${nombre}`); return ""; } const j = t.indexOf("\n}", i + 1); return una(t.slice(i, j < 0 ? undefined : j)); };
  const pide = (t, f, trozo, msg) => { if (!t.includes(trozo)) falla(G, f, 0, msg); };

  // (1) La puerta.
  const d = fn(LA, "direccionCita");
  pide(d, LA, "const puede = !soloLectura(),", "direccionCita: la vista de solo lectura del equipo nunca recibe la dirección completa ni cómo entrar");
  pide(d, LA, "($3::boolean and o.status = 'confirmed' and ${VA_O_DUENO}) as ok, b.geo as bgeo", "direccionCita: la dirección completa de una cita, solo con la cita confirmada; en Belleza, solo a quien va o al dueño");
  if (!sinComent(LA).includes("(not ${DOM_PERSONA} or (b.status = 'active' and exists (select 1 from business_members v where v.business_id = o.business_id and v.user_id = uuid_o_nulo($4) and v.status = 'active' and (v.kind = 'owner' or v.id = o.member_id))))")) falla(G, LA, 0, "VA_O_DUENO: la dirección de Belleza a domicilio, solo a la persona de la cita o al dueño, con el negocio activo");
  pide(d, LA, "where o.id = $1::bigint and o.business_id = $2 and o.status in ('pending', 'change_proposed', 'confirmed')), x as", "direccionCita: solo la cita de ese negocio y mientras sigue viva (terminada, cancelada, vencida o no llegó: nada)");
  pide(d, LA, "($3::boolean and o.id is not null and o.status = 'confirmed') as ok", "direccionCita: la dirección completa de una solicitud, solo con su cita confirmada");
  pide(d, LA, "left join operations o on o.id = r.operation_id and o.business_id = $2 where r.id = $1::bigint and exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = $2) and (r.operation_id is null or o.status in ('pending', 'change_proposed', 'confirmed'))", "direccionCita: una solicitud solo dice algo a un negocio que la recibió, y su cita tiene que ser de él y seguir viva");
  if ((d.match(/select x\.ok, case when x\.ok then x\.dir end as dir,/g) ?? []).length !== 2 || /[^n] x\.dir as|x\.dir,/.test(d)) falla(G, LA, 0, "direccionCita entrega la dirección sin la condición de quién puede verla (va en la consulta: lo exacto no sale de la base si no toca)");
  pide(d, LA, "case when x.ok and x.d ? 'casa' then x.d->>'acceso' = 'llave' end as llave, case when x.ok and x.d->>'acceso' = 'llave' then x.d->>'accesoNota' end as entrada", "direccionCita entrega cómo entrar sin la condición de quién puede verlo");
  if ((sinComent(LA).match(/MILLAS_ZONA\("a\.geo", "y\.bgeo"\)|MILLAS_ZONA\("x\.g", "x\.bgeo"\)/g) ?? []).length !== 2 || /st_distance\((?:x\.g|a\.geo)/.test(sinComent(LA))) falla(G, LA, 0, "las millas de una casa se miden desde el centro de su zona aproximada, no desde su punto");

  // BEL-4 · Belleza a domicilio: la dirección va en sus columnas (address_*) y entra a la misma consulta; la referencia, con la misma condición que la dirección.
  pide(sinComent(LA), LA, "const DOM_PERSONA = `(o.kind = 'appointment' and o.details->>'dom' = 'true' and not (o.details ? 'rubro'))`;", "direccionCita: qué cita de Belleza es a domicilio");
  if (!d.includes("case when x.ok then x.nota end as ref,") || (d.match(/x\.nota/g) ?? []).length !== 1 || (d.match(/o\.address_text/g) ?? []).length !== 1) falla(G, LA, 0, "direccionCita entrega la referencia de una cita a domicilio sin la condición de quién puede verla");

  // (2) Los lectores del panel.
  const cp = sinComent(CP), sp = fn(S, "solicitudPanel"), sl = fn(S, "solicitudesPanel"), fp = fn(F, "fiestaPanel"), fd = fn(F, "dondePanel"), vp = fn(V, "viajePanel"), vd = fn(VI, "visDetalle"), ap = fn(AP, "apartadoPanel");
  pide(cp, CP, "casa: d.casa ? await direccionCita(db(), { negocio, opId: r.id }) : null,", "el detalle de una cita toma la casa de direccionCita");
  pide(cp, CP, "casaDom: d.dom === true && !d.rubro ? await direccionCita(db(), { negocio, opId: r.id, mira: actorId }) : null,", "el detalle de una cita de Belleza a domicilio toma la dirección de direccionCita");
  pide(cp, CP, "lugar: d.dom === true && d.rubro ? await lugarCita(", "una cita de Belleza a domicilio no pasa por la regla del carro (lugarCita)");
  if (/address_text|address_ref|address_geom/.test(cp)) falla(G, CP, 0, "el panel de citas lee la dirección de la cita (address_*): sale solo de direccionCita");
  if (/accesoNota|\bcasa\??\.dir\b|casa,dir|casa\?: \{ dir/.test(cp)) falla(G, CP, 0, "el panel de citas lee la copia de la dirección o de cómo entrar (details): sale solo de direccionCita");
  pide(sp, S, "const casa = r.hogar ? await direccionCita(db(), { negocio, solicitudId: r.id }) : null;", "el detalle de una solicitud toma la casa de direccionCita");
  pide(sp, S, "then r.form - 'casa' - 'acceso' end as form", "el detalle de una solicitud trae el formulario sin la casa ni cómo entrar");
  for (const [t, n] of [[sp, "solicitudPanel"], [sl, "solicitudesPanel"]]) if (/casa,dir|f\.casa|form->>'acceso'/.test(t)) falla(G, S, 0, `${n} manda la dirección de la casa al negocio: en la lista, las millas (millasCasa); en el detalle, direccionCita`);
  pide(sl, S, "${millasCasa(1)} as millas", "la lista de solicitudes dice las millas de la zona (millasCasa)");
  pide(fp, F, "casa = await direccionCita(db(), { negocio, opId: o.id })", "el detalle de una fiesta toma la casa del cliente de direccionCita");
  pide(fp, F, "donde: dondePanel(o.det.donde as DondeFiesta | null | undefined, casa),", "el detalle de una fiesta dice dónde es por dondePanel");
  pide(fd, F, 'return { k: "casa", t: casa?.exacto ? casa.dir : null, mi: casa?.millas ?? null, borrada: !d.t };', "una fiesta en casa del cliente: la dirección, solo con la fiesta confirmada");
  pide(fd, F, 'if (d.k !== "casa") return', "solo el local del negocio o un salón del directorio salen tal cual");
  pide(vp, V, "const lugar = await direccionCita(db(), { negocio, opId: o.id }), exacto = !!lugar?.exacto,", "el detalle de un viaje decide lo exacto con direccionCita");
  for (const [z, q] of [["pickup: lugar?.exacto ? lugar.dir : null,", "dónde recoger"], ['dest: d.k === "caja" && exacto ? await destinatarioDe(o.id, { negocio }) : null,', "el destinatario de una caja"], ["drop: exacto ? drop : dropZona,", "a dónde va una mudanza"], ["select nullif(calle_sin_numero($1), '') as z", "la calle de destino sin número"]])
    pide(vp, V, z, `el detalle de un viaje entrega ${q} fuera de la regla (completo solo con el viaje confirmado)`);
  if (/d\.pickup/.test(vp)) falla(G, V, 0, "el detalle de un viaje lee la copia de la dirección (details.pickup): sale de direccionCita");
  if (!/const confirmada = o\.status === "confirmed"; if \(o\.det\.at_home && confirmada\) \{/.test(vd)) falla(G, VI, 0, "la dirección de la prueba en casa, solo con la prueba confirmada (cuando termina, ya no)");
  pide(ap, AP, 'to: x.st === "confirmed" && !soloLectura() ? x.to : null,', "a dónde se manda un apartado: solo confirmado y nunca en la vista del equipo");

  // (3) Lista cerrada: quien escribe la copia, la persona dueña, la urgencia (su propia condición: lugarDelCarro) y la purga.
  const PUEDEN = new Set([LA, S, CF, `${L}visitas.ts`, `${L}planes.ts`, "apps/web/app/(app)/n/[id]/visita/Visita.tsx", "apps/web/app/(app)/n/[id]/visita/VisitaGarantia.tsx" /* 24 dic · la persona dueña, en la visita sin cargo */, "apps/web/app/(app)/n/[id]/visita/acciones.ts"]);
  for (const f of codigo) {
    if (!/^apps\/web\/(lib|app)\/.*\.tsx?$/.test(f) || PUEDEN.has(f)) continue;
    const m = /accesoNota|\{casa,dir\}|\{donde,t\}|\{pickup,t\}|\bdet(?:ails)?\??\.(?:casa\??\.dir|donde\??\.t|pickup\??\.t)\b/.exec(sinComent(f));
    if (m) falla(G, f, 0, `nombra «${m[0]}» (la dirección de un cliente o cómo entrar) fuera de la lista cerrada: para el negocio, lib/lugar-auto.ts direccionCita`);
  }

  // (4) Cómo entrar se borra.
  const b = fn(CF, "borrarEntradas"), cf = sinComent(CF);
  pide(cf, CF, "await borrarEntradas()", "el barrido de citas no borra cómo entrar");
  pide(cf, CF, 'const DIAS_ENTRADA = `make_interval(days => ${cfgSql("sp_notas_purga_dias")})`;', "los días de «cómo entrar» salen de Configuración (sp_notas_purga_dias)");
  if (!/update operations o set details = o\.details - 'accesoNota', updated_at = now\(\) where o\.id in \(select z\.id from operations z where z\.details->>'accesoNota' is not null and z\.status in \('done', 'cancelled', 'expired', 'declined'\) and coalesce\(z\.done_at, z\.cancelled_at, z\.updated_at\) < now\(\) - \$\{DIAS_ENTRADA\}/.test(b))
    falla(G, CF, 0, "la nota de entrada de una cita se borra a los días de que termina (y solo entonces)");
  if (!/update service_requests r set form = r\.form - 'acceso', updated_at = now\(\) from p where r\.number = p\.num/.test(b) || !/update service_requests r set form = r\.form - 'acceso', updated_at = now\(\) where r\.mode = 'em'/.test(b)) falla(G, CF, 0, "la nota de entrada de una urgencia se borra con la de su cita, o a los días si nadie la tomó");
  if (!/update plan_subscriptions s set access = null, updated_at = now\(\) where s\.status = 'cancelled' and s\.access is not null/.test(b)) falla(G, CF, 0, "la nota de entrada de un plan cancelado se borra a los mismos días");
  pide(readFileSync(IX, "utf8"), IX, "create index concurrently if not exists operations_entrada_idx on operations ((coalesce(done_at, cancelled_at, updated_at))) where details->>'accesoNota' is not null and status in ('done', 'cancelled', 'expired', 'declined');", "la purga de cada minuto no tiene su índice parcial");
}
