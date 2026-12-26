// 23 dic (Doctores · S-77) · Guardián saludSinDatosAlEquipo: de una cita de Doctores, el equipo y los avisos no llevan lo que dice algo de la salud de la persona.
//   (1) en la vista del equipo la cita es «Cita»: sin el servicio, sin decir que falta decidir por el seguro, sin intérprete y sin las frases de su historial;
//   (2) la Ayuda de esa cita no sale en esa vista (se atiende en su caso) y en Hoy no dice el motivo;  (3) Transacciones y la ficha del caso no dicen el seguro ni el servicio;
//   (4) la auditoría no guarda la razón ni lo que el consultorio le contestó;  (5) ningún aviso sal_* o biz_sal_* nombra el seguro;  (6) el archivo de calendario dice «Cita».
// Al revés: pruebas/alreves/alrevesSaludSinDatosAlEquipo.cjs. Lo que pasa de verdad: pruebas/e2e/sal-equipo.cjs y sal4j2.cjs.
import { readdirSync } from "node:fs";
const G = "saludSinDatosAlEquipo";
export const NOMBRE = G;
const CP = "apps/web/lib/citas-panel.ts", AY = "apps/web/lib/ayuda-cita.ts", TX = "apps/web/lib/admin-tx.ts", CO = "apps/web/lib/admin-colas.ts", AC = "apps/web/app/panel/acciones-citas.ts", ES = "apps/web/app/(app)/cita/[num]/Estado.tsx", MIG = "packages/db/migrations";
const cuerpoFn = (t, n) => { const i = t.indexOf(`export async function ${n}(`), j = t.indexOf("\nexport ", i + 1); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
export function saludSinDatosAlEquipo({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [CP, AY, TX, CO, AC, ES]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de las citas de Doctores");
  // (1)
  const cp = sinComent(CP);
  if (!/\(soloLectura\(\) && \(x\.salud \|\| reservada\)\s+\? \{ \.\.\.x, svc: \{ es: "Cita", en: "Visit" \}, st: PASO_TAPADO\[x\.st\] \?\? x\.st, tapada: true,/.test(cp) || !cp.includes('= { seg: "pend",') || !cp.includes('nos: "done" }')) falla(G, CP, 0, "la vista del equipo no tapa el servicio de una cita de Doctores");
  if (!/\.map\(paraEquipo\)/.test(cuerpoFn(cp, "citasVivas"))) falla(G, CP, 0, "citasVivas pasa por paraEquipo");
  if (!/paraEquipo/.test(cuerpoFn(cp, "citasLista"))) falla(G, CP, 0, "citasLista pasa por paraEquipo");
  if (!/Object\.assign\(r, paraEquipo\(r\)\);/.test(cuerpoFn(cp, "citaPanel"))) falla(G, CP, 0, "citaPanel pasa por paraEquipo");
  if (!/if \(r\.tapada\) Object\.assign\(r, \{ det: r\.salud \? \{ rubro: "salud" \} : \{\}, nota: null, total: 0, fotos: \[\],[^}]* falto: null \}\);/.test(cuerpoFn(cp, "citaPanel"))) falla(G, CP, 0, "el detalle de una cita de Doctores lleva al equipo solo su rubro");
  if (!/sal: d\.rubro === "salud" && !soloLectura\(\) \?/.test(cp)) falla(G, CP, 0, "la ficha de salud (motivo, nota, intérprete) no se arma en la vista del equipo");
  if (!/\(r\.tapada \? null : \(\(soloLectura\(\) \|\| \(!r\.viva && e\.kind === "accepted"\)\) && r\.salud \? null : e\.note\)\)/.test(cp)) falla(G, CP, 0, "el historial de una cita de Doctores sale sin sus frases en la vista del equipo");
  if (!/!\(r\.tapada && e\.kind === "declined" && r\.st !== "no"\)/.test(cp)) falla(G, CP, 0, "el «no» del seguro no queda en el historial que ve el equipo");
  // (2)
  const ay = sinComent(AY);
  if (!/if \(!r \|\| \(\(r\.cat === "NEG-SALUD" \|\| r\.reservada\) && soloLectura\(\)\)\) return null;/.test(cuerpoFn(ay, "ayudaCitaPanel"))) falla(G, AY, 0, "la Ayuda de una cita de Doctores no se abre en la vista del equipo");
  if (!/\(x\.rub === "salud" \|\| reservada\) && soloLectura\(\) \? \{ \.\.\.x, reason: "otro" as const \} : x/.test(cuerpoFn(ay, "ayudasCitasNegocio"))) falla(G, AY, 0, "Hoy no dice el motivo de la Ayuda de Doctores en la vista del equipo");
  // (3)
  const tx = sinComent(TX);
  if (!/case when o\.details->>'rubro' = 'salud' or \$\{OPERACION_DELICADA\("o"\)\} then null else o\.details->'svc'->>'es' end as svc/.test(tx)) falla(G, TX, 0, "Transacciones no dice el servicio de una cita de Doctores");
  if (/details->'seguro'/.test(tx)) falla(G, TX, 0, "Transacciones no dice nada del seguro de la persona");
  if (!/case when o\.details->>'rubro' = 'salud' or \$\{OPERACION_DELICADA\("o"\)\} then null else coalesce\(o\.details->'svc'->>'es'/.test(sinComent(CO))) falla(G, CO, 0, "la ficha del caso no dice el servicio de una cita de Doctores");
  // el importe también lo dice: en Doctores solo hay total cuando va sin seguro
  const SIN = /case when o\.details->>'rubro' = 'salud' or (?:b\.category_id = 'NEG-SALUD'|\$\{AYUDA_SALUD\}) then (?:0|null)(?: when o\.kind = 'enrollment' then coalesce\(o\.deposit_cents, 0\))?(?: when o\.kind = 'appointment' and o\.status = 'confirmed' and coalesce\(o\.details->>'rubro', ''\) in \('auto', 'hogar'\) and not \$\{CITA_DESDE\("o"\)\} then \(select t\.total from cita_total_final\(o\.id\) t\))? else (?:o\.total_cents|case when o\.mayoreo then mayoreo_debe\(o\.id\) else o\.total_cents end) end as total/g, BU = "apps/web/lib/admin-buscar.ts";
  if ((tx.match(SIN) ?? []).length !== 2) falla(G, TX, 0, "Transacciones y su archivo no llevan el importe de una cita de Doctores");
  if ((sinComent(CO).match(SIN) ?? []).length !== 1 || !/coalesce\(o\.details->>'rubro', ''\) <> 'salud' then \(select t\.total from cita_total_final/.test(sinComent(CO))) falla(G, CO, 0, "la ficha del caso no lleva el importe de una cita de Doctores");
  if (!existsSync(BU) || (sinComent(BU).match(SIN) ?? []).length !== 1) falla(G, BU, 0, "el buscador del equipo no lleva el importe de una cita de Doctores");
  // 24 dic · quién no llegó tampoco: ni en Transacciones, ni en la vista del equipo (tampoco por el filtro en que sale), y Negocios 360° va sin el importe
  if (!/case when o\.details->>'rubro' = 'salud' or b\.category_id = 'NEG-SALUD' then null else \$\{FALTO_CON\([^\n]*? end as "espFalto"/.test(tx) || (tx.match(/\$\{FALTO_CON\(/g) ?? []).length !== 1) falla(G, TX, 0, "Transacciones no dice quién no llegó a una cita de Doctores");
  if (!cuerpoFn(cp, "citasLista").includes(`const NOSHOW = soloLectura() ? "(o.status_detail = 'noshow' and coalesce(o.details->>'rubro', '') <> 'salud')"`)) falla(G, CP, 0, "el filtro de la lista le dice al equipo quién no llegó a una cita de Doctores");
  const OP = "apps/web/lib/admin-negocio-oper.ts";
  if (!existsSync(OP) || !/case when o\.details->>'rubro' = 'salud' or \(o\.kind = 'appointment' and \(select b\.category_id from businesses b where b\.id = o\.business_id\) = 'NEG-SALUD'\) then 0 else [^\n]*? end as total,/.test(sinComent(OP))) falla(G, OP, 0, "Negocios 360° no lleva el importe de una cita de Doctores");
  // (4)
  const ac = sinComent(AC);
  if (/noseguro: "[^"]*seguro/i.test(ac) || !/`cita\.\$\{paso === "noseguro" \? "por_decidir" : paso\}`/.test(ac)) falla(G, AC, 0, "la auditoría no dice que la cita espera por el seguro");
  if (!/=== "NEG-SALUD" \? \{\} : \{ total_cents: q\.total \}/.test(ac)) falla(G, AC, 0, "la auditoría no guarda el importe de una cita de Doctores");
  if (!/\{\} : \{ respuesta: String\(texto\)/.test(ac)) falla(G, AC, 0, "lo que contesta un consultorio no va a la auditoría");
  const AQ = "apps/web/app/admin/acciones-colas.ts", aq = existsSync(AQ) ? cuerpoFn(sinComent(AQ), "decidirSop") : "";
  if ((aq.match(/reason: (?:await enAuditoria\(c\)|razon) \}/g) ?? []).length !== 8 || !aq.includes("const razon = await enAuditoria(c);") || /reason: m\b/.test(aq) || !/b\.category_id = 'NEG-SALUD'/.test(aq)) falla(G, AQ, 0, "lo que el equipo contesta en la Ayuda de un consultorio no va a la auditoría que se lee desde el negocio");
  // (5) la última versión escrita de cada plantilla, y ninguna migración nueva que lo vuelva a nombrar
  const B = `${MIG}/1076_avisos_de_salud_sin_seguro.sql`;
  if (!existsSync(B)) falla(G, B, 0, "falta la migración que deja neutros los avisos de Doctores");
  for (const f of readdirSync(MIG).filter((x) => x.endsWith(".sql") && x >= "1076")) {
    const t = readFileSync(`${MIG}/${f}`, "utf8").replace(/^\s*--.*$/gm, "");
    for (const s of t.split(";")) if (/notif_templates/.test(s) && /'(?:biz_)?sal_/.test(s) && [...s.matchAll(/'(\{"es":[^']*\})'/g)].some((m) => /seguro|insurance|uninsured|insured/i.test(m[1]))) falla(G, `${MIG}/${f}`, 0, "un aviso de Doctores no nombra el seguro: se lee en la pantalla bloqueada");
  }
  // (6)
  const es = sinComent(ES), cal = es.match(/\.\.\.\(reservada \? \[([^\]]*)\]/)?.[1] ?? "";
  if (!/const reservada = !!sal \|\| !!prof;/.test(es) || !/^`SUMMARY:\$\{prof \? c\.negocio\.nombre : E2\("Cita", "Booking"\)\}`, /.test(cal) || /c\.svc|LOCATION|direccion|withL|nota/.test(cal))
    falla(G, ES, 0, "el archivo de calendario de una cita de Doctores dice solo «Cita», la hora y el enlace: ni el servicio, ni el lugar, ni con quién");
}
