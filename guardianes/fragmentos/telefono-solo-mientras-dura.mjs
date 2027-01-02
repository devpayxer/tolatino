// 24 dic · Guardián telefonoSoloMientrasDura (Seguridad · S-74; datos personales: CE, nace con su «al revés»). El teléfono de una persona llega a un negocio solo mientras dura lo que hacen juntos.
//   (1) La regla está una vez, en lib/ve-telefono.ts, con el plazo de Configuración; un nulo es «no».
//   (2) Los tres lectores del negocio (cita, pedido y empleo) la llevan dentro de la consulta, y la vista de solo lectura del equipo no lo recibe.
//   (3) Lista cerrada: quien lee el teléfono de una cuenta o de un candidato. Un archivo nuevo que lo lea falla hasta pasar por la regla.
// Al revés: pruebas/alreves/alrevesTelefonoSoloMientrasDura.cjs. De verdad: pruebas/e2e/telefono-solo-mientras-dura.cjs.
export const NOMBRE = "telefonoSoloMientrasDura";
const L = "apps/web/lib/", R = `${L}ve-telefono.ts`;
/* Quien no lo da a un negocio: el equipo de To'Latino, la propia persona, los envíos (llaman por el puente), la puerta (busca por los 4 últimos) y quien entra con su cuenta. */
const OTROS = new Set([
  "apps/web/app/admin/acciones-usuarios.ts",
  "apps/web/app/admin/sistema/page.tsx",
  "apps/web/app/panel/acciones-equipo.ts",
  "apps/web/lib/admin-buscar.ts",
  "apps/web/lib/admin-colas.ts",
  "apps/web/lib/admin-negocios.ts",
  "apps/web/lib/admin-notif.ts",
  "apps/web/lib/admin-pedidos-cierre.ts",
  "apps/web/lib/admin-planes.ts",
  "apps/web/lib/admin-usuarios.ts",
  "apps/web/lib/avisos.ts",
  "apps/web/lib/beta.ts",
  "apps/web/lib/boletos-admin.ts",
  "apps/web/lib/boletos-despues.ts",
  "apps/web/lib/ciudades/admin.ts",
  "apps/web/lib/ciudades/apertura.ts",
  "apps/web/lib/ciudades/aviso.ts",
  "apps/web/lib/crecimiento/promotores.ts",
  "apps/web/lib/cuenta.ts",
  "apps/web/lib/codigos.ts", // Seguridad · S-94 · a quién se le emite y se le comprueba su propio código: ningún negocio lo lee
  "apps/web/lib/drive-despacho.ts",
  "apps/web/lib/equipo/dos-pasos.ts",
  "apps/web/lib/panel.ts",
  "apps/web/lib/perfil.ts",
  "apps/web/lib/repartidor-admin.ts",
  "apps/web/lib/reservas.ts",
  "apps/web/lib/sms/codigo.ts",
  "apps/web/lib/soporte-equipo.ts",
  "apps/web/lib/tiendas/fichas.ts",
  "apps/web/lib/tiendas/revision.ts",
  "apps/web/lib/mandao-gente.ts",
  "apps/web/lib/llamada.ts",
  "apps/web/lib/evento-privado.ts",
  "apps/web/lib/datos/purgar.ts",
  "apps/web/lib/datos/fusionar.ts", // el de la propia cuenta que queda, para saber si un boleto enviado iba a ella
  "apps/web/lib/cuenta-suspendida.ts", // la propia persona, al entrar con su cuenta suspendida
  "apps/web/lib/retencion-legal.ts", // S-47 · la copia cifrada de lo retenido por ley: no la ve ningún negocio
  "apps/web/lib/negocio-cambios.ts",
  "apps/web/lib/traspaso.ts", // CTA-2 · el teléfono propio y el de quien va a recibir el negocio: en la base queda su huella; al dueño, solo los 4 últimos
  "apps/web/lib/datos/fusionar.ts", // CTA-2 · cierra las ofertas de traspaso hechas al teléfono de la cuenta que se une: solo compara su huella
  "apps/web/app/admin/acciones.ts",
  "apps/web/app/admin/acciones-colas.ts",
  "apps/web/app/(app)/publica/acciones.ts",
  "apps/web/lib/retencion-legal.ts", // S-36 · copia cifrada para la conservación legal; ningún negocio la lee
  "apps/web/lib/fiestas-dia.ts", // FI-1a · «Llamar al cliente» el día de la fiesta: solo mientras dura (puedeEl().llamar, comprobado abajo) y queda en el historial
  "apps/web/lib/salud-pedido.ts", // 1516 · el equipo llama a quien reportó algo de salud, con el caso abierto con motivo; ningún negocio lo lee (guardián saludSoloDelEquipo)
  "apps/web/lib/no-pude-entrar.ts", // 24 dic · «Llamar» desde una visita: solo con VE_TELEFONO (comprobado abajo), y queda en el historial
]);
export function telefonoSoloMientrasDura({ falla, sinComent, archivos }) {
  const G = NOMBRE, r = sinComent(R);
  const pide = (f, t, x, m) => { if (!t.includes(x)) falla(G, f, 0, m); };
  pide(R, r, '`make_interval(hours => ${cfgSql("tel_negocio_h")})`', "el plazo de una operación sale de Configuración (tel_negocio_h)");
  pide(R, r, "${o}.status_detail is not null or coalesce(${o}.scheduled_at, ${o}.confirmed_at) + make_interval(mins => coalesce(${o}.duration_min, 0)) > now() - ${H}", "confirmada: mientras está en marcha o hasta el plazo de cuando debía terminar");
  pide(R, r, "(${o}.status = 'done' and ${o}.done_at > now() - ${H}) or (${o}.status = 'cancelled' and ${o}.confirmed_at is not null and ${o}.cancelled_at > now() - ${H})", "terminada o cancelada (si llegó a confirmarse): solo el plazo");
  pide(R, r, "(hr.status in ('open', 'escalated') or (hr.status = 'answered' and hr.reply_at > now() - ${H}))", "un reclamo abierto, o contestado dentro del plazo");
  pide(R, r, "di.status in ('needs_response', 'under_review')", "una disputa abierta, no una cerrada");
  pide(R, r, "${j}.hidden_at is null and ((${a}.status in ('sent', 'seen', 'contact', 'interview') and ${j}.status in ('live', 'paused'))", "empleo: solicitud viva y vacante abierta o en pausa");
  pide(R, r, "(${a}.status in ('contact', 'interview') and ${j}.status = 'filled' and ${j}.filled_at > now() - make_interval(days => ${cfgSql(\"tel_empleo_dias\")}))", "vacante cubierta: solo a quien se contestó y los días de Configuración");
  if ((r.match(/`coalesce\(/g) ?? []).length !== 2 || (r.match(/, false\)`/g) ?? []).length !== 2) falla(G, R, 0, "un nulo es «no»");
  const cp = sinComent(`${L}citas-panel.ts`), pe = sinComent(`${L}pedidos.ts`), jo = sinComent(`${L}jobs.ts`);
  const solo = (t, re) => (t.match(re) ?? []).length;
  pide(`${L}citas-panel.ts`, cp, 'case when ${soloLectura() ? "false" : VE_TELEFONO("o")} then u.phone end as tel', "la cita da el teléfono del cliente sin la regla");
  if (solo(cp, /\bu\.phone\b/g) !== 1) falla(G, `${L}citas-panel.ts`, 0, "la cita lee el teléfono del cliente más de una vez");
  pide(`${L}pedidos.ts`, pe, 'const VT = soloVer ? "false" : VE_TELEFONO("o");', "el pedido da el teléfono del cliente sin la regla");
  pide(`${L}pedidos.ts`, pe, "case when ${VT} then u.phone end as phone", "el pedido da el teléfono del cliente sin la regla");
  if (solo(pe, /\bu\.phone\b/g) !== 1) falla(G, `${L}pedidos.ts`, 0, "el pedido lee el teléfono del cliente más de una vez");
  // La lectura del panel está en lib/solicitante.ts (S-42), con esta regla dentro; la vista del equipo se queda sin él ahí mismo (paraNegocio).
  const SO = `${L}solicitante.ts`, so = sinComent(SO);
  pide(SO, so, 'case when ${VE_TELEFONO_CANDIDATO("a", "j")} then a.phone end as phone', "la solicitud de empleo da el teléfono del candidato sin la regla");
  pide(SO, so, "equipo = soloLectura();\n  if (!equipo && !r.vencida) return r;", "la vista del equipo no recibe el teléfono del candidato");
  if (solo(so, /\ba\.phone\b/g) !== 1) falla(G, SO, 0, "la solicitud lee el teléfono del candidato más de una vez");
  pide(`${L}jobs.ts`, jo, "${SOLICITANTE_SQL}, a.experience as exp", "el panel lee la solicitud sin SOLICITANTE_SQL");
  if (solo(jo, /\ba\.phone\b(?!\s*(?:&&|\)))/g) !== 1) falla(G, `${L}jobs.ts`, 0, "otra consulta lee el teléfono del candidato (aquí solo la de quien aplicó)");
  pide(`${L}jobs.ts`, jo, "where a.number = $1 and a.user_id = $2", "la solicitud propia es solo de quien aplicó");
  pide(`${L}jobs.ts`, jo, "`status = 'filled', filled_at = now()`", "cubrir la vacante apunta desde cuándo");
  pide(`${L}jobs.ts`, jo, 'if (paso !== "not_selected" && a.vac !== "live" && a.vac !== "paused" && !(a.vac === "filled" && (a.status === "contact" || a.status === "interview")))', "con la vacante cerrada no se retoma a quien no se había contestado");
  const VS = `${L}visitas-inm.ts`, vs = sinComent(VS); // AUT-48 · la llamada de Precalificación y oferta: la regla y, encima, solo confirmada
  pide(VS, vs, 'select case when ${VE_TELEFONO("o")} then u.phone end as tel from operations o join users u on u.id = o.user_id where o.id = $1::bigint and o.business_id = $2 and o.kind = \'visit\' and o.status = \'confirmed\'', "la llamada confirmada da el teléfono sin la regla");
  if (solo(vs, /\bu\.phone\b/g) !== 1) falla(G, VS, 0, "la visita lee el teléfono del cliente más de una vez");
  const FD = `${L}fiestas-dia.ts`, fd = sinComent(FD);
  if (solo(fd, /\bselect [^`]*\bphone\b/g) !== 1 || !/if \(!puedeEl\(x\)\.llamar\) return CAMBIO;\s+const tel = \(await c\.query<\{ t: string \| null \}>\(`select phone as t/.test(fd)) falla(G, FD, 0, "el teléfono del cliente de una fiesta se da una sola vez, después de mirar si todavía se le puede llamar");
  const NE = `${L}no-pude-entrar.ts`, ne = sinComent(NE);
  pide(NE, ne, 'case when ${VE_TELEFONO("o")} then u.phone end as tel', "«Llamar» desde una visita da el teléfono sin la regla");
  if (solo(ne, /\bu\.phone\b/g) !== 2 || !ne.includes("(u.phone is null or exists (select 1 from operation_events e") || !ne.includes("|| soloLectura()) return no(")) falla(G, NE, 0, "«Llamar» lee el teléfono una sola vez, con la regla, y nunca para la vista del equipo");
  // Dos de la lista también sirven al negocio: sus lecturas de hoy (el dueño a su equipo; la mesa a quien la aparta) y ninguna más.
  for (const f of [`${L}panel.ts`, `${L}reservas.ts`]) if (solo(sinComent(f), /\bu\.phone\b/g) !== 1) falla(G, f, 0, "otra lectura del teléfono de una cuenta en un archivo que sirve al negocio");
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x))) {
    if (OTROS.has(f) || [R, `${L}citas-panel.ts`, `${L}pedidos.ts`, `${L}jobs.ts`, SO, VS].includes(f)) continue;
    const t = sinComent(f);
    if (/`[^`]*(?<![.\w])phone\b[^`]*\bfrom (?:users|job_applications) (?:where|order)\b[^`]*`/.test(t)) falla(G, f, 0, "lee el teléfono de una persona (consulta sin alias)");
    // `alias`.phone dentro de una consulta que junta users o job_applications con ese alias (sin contar el «where» de quien busca su cuenta).
    for (const q of t.match(/`[^`]*`/g) ?? []) for (const m of q.matchAll(/\b(?:users|job_applications) (?:as )?(\w+)\b/g)) if (new RegExp(`\\b${m[1]}\\.phone\\b`).test(q)) { falla(G, f, 0, "lee el teléfono de una persona: si es para un negocio pasa por VE_TELEFONO (lib/ve-telefono.ts); si no, a la lista del guardián con su porqué"); break; }
  }
}
