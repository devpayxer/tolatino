// 24 dic (S-103, HGR-20 y HGR-21) · Guardián solicitudCerrada (permisos y datos personales): solo quien todavía puede contestar una solicitud, o se quedó el trabajo, ve lo de la persona.
//   (1) la regla es UNA (DESTINO_VIVO, lib/fotos-privadas.ts): un elegido o quien la tomó cuenta mientras su trabajo sigue en pie; la leen el detalle, «Respondidas», Hoy, las urgencias y las fotos;
//   (2) la consulta de urgencias no trae nombre, nota, vehículo, fotos, respuestas ni punto si el destino no está vivo, y la visita sale solo si es de ese negocio;
//   (3) un aviso guardado de una solicitud se lee entero solo con el destino vivo: la campana, el SMS de respaldo y el archivo con sus datos;
//   (4) el aviso a quien no se quedó el trabajo no lleva el nombre de la persona;
//   (5) el panel ofrece «Ver la visita» solo con la visita que devolvió el servidor;
//   (6) si el negocio elegido dice «No puedo» o cancela, el presupuesto se abre en la misma transacción: los demás vuelven como estaban, con sus mismas fechas, y el que no pudo no vuelve a ser opción.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesSolicitudCerrada.cjs. Lo que pasa de verdad: pruebas/e2e/solicitud-cerrada.cjs.
const G = "solicitudCerrada";
export const NOMBRE = G;
const L = "apps/web/lib/", F = L + "fotos-privadas.ts", S = L + "solicitudes.ts", C = L + "solicitud-cerrada.ts", A = L + "avisos.ts", X = L + "datos/exportar.ts", AP = L + "apartados.ts", U = L + "urgencia-otra.ts", CF = L + "citas-flujo.ts", CN = L + "citas-negocio.ts", P = "apps/web/app/panel/Solicitudes.tsx";

export function solicitudCerrada({ existsSync, falla, sinComent }) {
  for (const f of [F, S, C, A, X, AP, U, CF, CN, P]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const t = Object.fromEntries([F, S, C, A, X, AP, U, CF, CN, P].map((f) => [f, sinComent(f).replace(/\s+/g, " ")])), si = (c, f, m) => { if (!c) falla(G, f, 0, m); };
  const fn = (f, x) => { const s = t[f], i = s.indexOf(`async function ${x}(`), j = s.indexOf("async function ", i + 20); return i < 0 ? "" : s.slice(i, j < 0 ? undefined : j); };
  // (1)
  si(t[F].includes("(t.status in ('used', 'taken') and not exists (select 1 from operations ov where ov.id = r.operation_id and (ov.status in ('declined', 'cancelled') or (ov.status = 'expired' and ov.status_detail is distinct from 'sinmarcar') or ${YA_ERA_DE_OTRO(\"ov.id\", \"t.business_id\")}))))`;"), F, "DESTINO_VIVO: quien se quedó el trabajo cuenta mientras su cita no se rechazó, canceló ni venció sin respuesta");
  for (const x of ["solicitudPanel", "solicitudesPanel", "solicitudesRespondidas", "emergenciasPanel"]) si(fn(S, x).includes("DESTINO_VIVO") || /\bVIVO\b/.test(fn(S, x)), S, `${x} usa la regla común (DESTINO_VIVO)`);
  // (2)
  const e = fn(S, "emergenciasPanel");
  si(["cross join lateral (select ${DESTINO_VIVO} as vivo) v", "case when $3::boolean or not v.vivo then '' else coalesce(r.form->>'nota', '') end as nota", "case when v.vivo then r.form#>>'{veh,t}' end as veh", "case when not $3::boolean and v.vivo then r.customer_answers end as resp",
    "case when v.vivo then coalesce(nullif(u.first_name, ''), 'Cliente')", "case when v.vivo then array(select m.url", ") as g) p on v.vivo", 'x.rubro !== "auto" || !x.vivo ? null'].every((x) => e.includes(x)), S, "emergenciasPanel: lo de la persona sale de la consulta solo con el destino vivo");
  si(e.includes("(select number from operations where id = r.operation_id and business_id = $1) as cita"), S, "emergenciasPanel: la visita solo si es de ese negocio");
  // (3)
  si(["biz_preest", "biz_pq", "biz_tr", "biz_pz", "biz_em", "pq_cerrado", "pz_cerrado"].every((x) => t[C].includes(`"${x}"`)) && t[C].includes("t.business_id = split_part(${n}.href, '/', 3) and ${DESTINO_VIVO}))`"), C, "AVISO_CERRADO: todos los avisos de una solicitud, con la regla común y el negocio de su enlace");
  si(fn(A, "misAvisos").includes('case when ${AVISO_CERRADO("n")} then') && t[A].includes("sms_status = case when ${AVISO_CERRADO(\"n\")} then 'apagado'"), A, "la campana y el SMS de respaldo leen AVISO_CERRADO");
  si(t[X].includes('if (f.tabla === "notifications") { const p = out[out.length - 1]!; p.sql = p.sql.replace("select *", `select *, ${AVISO_CERRADO("notifications")} as "__cerrado__"`); }') && t[X].includes('if (f.__cerrado__ === true && k === "body") { o[k] = null; continue; }'), X, "el archivo con sus datos lee AVISO_CERRADO");
  // (4)
  const GEN = '{ cliente: { es: "El cliente", en: "The customer" }, num';
  for (const [f, tpl] of [[S, "pq_cerrado"], [AP, "pz_cerrado"], [U, "biz_em_cx"], [U, "biz_em_no"]]) { const N = t[f].split(`"${tpl}", `).slice(1).filter((x) => x.startsWith("{")); si(N.length > 0 && N.every((x) => x.startsWith(GEN)), f, `${tpl}: a quien no se quedó el trabajo, sin el nombre de la persona`); }
  // (5)
  si(t[P].includes("const verVisita: Bloque | null = x.cita ? {") && t[P].split("`cita:${x.cita}`").length === 2 && t[P].includes("if (!x.vivo) return { blocks: ["), P, "«Ver la visita» solo con x.cita, y sin destino vivo solo el historial");
  // (6)
  for (const f of [CF, CN]) si(t[f].includes('(await import("./solicitudes")).reabrirPresupuesto(c, o.id, negocio)'), f, "la cita que el negocio no pudo tomar abre otra vez su presupuesto, en su misma transacción");
  const r = fn(S, "reabrirPresupuesto");
  si(r.includes("r.mode in ${MODOS_AUTO_SQL} and r.mode <> 'pz' and r.status = 'used'") && r.includes("set status = 'closed', closed_from = 'used' where request_id = $1::bigint and business_id = $2") && r.includes("case closed_from when 'sent' then 'expired' else closed_from end") && r.includes("closed_from in ('sent', 'rng', 'see')") && !/valid_until|respond_by/.test(r), S, "reabrirPresupuesto: los demás vuelven como estaban, las fechas no se tocan y el que no pudo queda fuera");
  si(fn(S, "usarPre").includes("set closed_from = status, status = 'closed'"), S, "usarPre guarda cómo estaba cada uno al cerrarlo");
}
