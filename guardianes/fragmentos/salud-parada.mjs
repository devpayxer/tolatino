// 24 dic (Doctores · DO-3, decisión 6 del fundador) · Guardián saludParada: suspender un consultorio por licencia o seguridad cancela sus citas por venir, y nada más lo hace.
//   (1) solo desde su acción (neg:retirar, solo Doctores), en la misma transacción que lo suspende, con la marca y la auditoría;
//   (2) la cancela To'Latino, sin castigo para la persona, y nunca la que se está atendiendo o ya pasó;
//   (3) el aviso sale primero a quien va antes, una vez por cita, y no dice el motivo, el consultorio ni el servicio; no se puede apagar;
//   (4) la marca se quita al volver a estar activo; el barrido solo cancela con la marca puesta y el negocio bloqueado;
//   (5) Colas y su lista no enseñan el servicio, el motivo ni el seguro; la pantalla de la persona tampoco dice por qué.
// Al revés: pruebas/alreves/alrevesSaludParada.cjs. Prueba: pruebas/e2e/doc-parada.cjs.
const G = "saludParada";
export const NOMBRE = G;
const L = "apps/web/lib/salud-parada.ts", M = "packages/db/migrations/1087_doctores_parada.sql", AC = "apps/web/app/admin/acciones-negocios.ts", BA = "apps/web/lib/barrido.ts",
  ES = "apps/web/app/(app)/cita/[num]/Estado.tsx", OT = "apps/web/app/(app)/cita/[num]/OtrosConsultorios.tsx";
const u = (t) => t.replace(/\s+/g, " ");
const parte = (t, a, b) => { const i = t.indexOf(a), j = b ? t.indexOf(b, i + 1) : t.length; return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };

export function saludParada({ readFileSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [L, M, AC, BA, ES, OT]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la suspensión de un consultorio");
  const t = u(sinComent(L)), a = u(parte(sinComent(AC), "export async function suspenderSalud", "export async function paradaLlamada")), ll = u(parte(sinComent(AC), "export async function paradaLlamada", "export async function restaurar"));
  const pos = ['hacer(id, "retirar", motivo', 'if (x?.cat !== "NEG-SALUD") return', "set status = 'suspended', safety_stop_at = now()", "await P.pararCitas(c, b.id, s.id)", 'action: "negocio.suspender_seguridad"', "await P.avisarParadas(id)"].map((x) => a.indexOf(x));
  if (pos.some((x, i) => x < 0 || (i > 0 && x < pos[i - 1]))) falla(G, AC, 0, "suspender por licencia o seguridad: con su permiso, solo Doctores, y la marca, las citas y la auditoría en el mismo paso; el aviso, después");
  for (const f of codigo) if (f !== L && f !== AC && /^apps\/web\/.*\.tsx?$/.test(f) && /\bpararCitas\(/.test(sinComent(f))) falla(G, f, 0, "solo la suspensión por licencia o seguridad cancela las citas de un consultorio");
  if (!t.includes("coalesce(o.status_detail, '') in ('', 'seg', 'road') and o.scheduled_at + make_interval(mins => coalesce(o.duration_min, 30)) > now()`") || !t.includes("where o.kind = 'appointment' and o.business_id = $1 and ${POR_VENIR} returning")) falla(G, L, 0, "no se cancela la cita que se está atendiendo ni la que ya pasó, ni la de otro consultorio");
  if (!/set status = 'cancelled', cancelled_by = 'admin', cancelled_at = now\(\), cancel_reason = '\$\{RAZON_PARADA\}', details = o\.details \|\| '\{"perdio": false\}'/.test(t)) falla(G, L, 0, "la cancela To'Latino: la persona no queda con una cancelación");
  const av = parte(t, "export async function avisarParadas", "export async function paradaVista");
  if (!av.includes("order by o.scheduled_at, o.id limit 200") || !av.includes('avisar(x.uid, "sal_cita_parada", { dia: diaDe(x.at, x.tz) }, {') || !av.includes("unaVez: `cita_parada:${x.num}` })) === false) throw")) falla(G, L, 0, "el aviso sale primero a quien va antes, una vez por cita, solo con el día, y si no quedó se repite");
  const m = readFileSync(M, "utf8"), pl = /'sal_cita_parada'[\s\S]*?;/.exec(m)?.[0] ?? "";
  if (!/'sal_cita_parada', 'crit', null, true, 'sin_push', true, true/.test(pl) || /consultorio|licencia|segurid|suspend|cl[ií]nic|office|license|safety|\{(?!dia\}|")/i.test(pl)) falla(G, M, 0, "el aviso no dice el motivo, el consultorio ni el servicio, no se puede apagar y sale también de noche");
  if (!/new\.safety_stop_at := null;/.test(m) || !/before update of status on businesses for each row when \(new\.status = 'active' and old\.safety_stop_at is not null\)/.test(m)) falla(G, M, 0, "la marca se quita al volver a estar activo");
  const ba = parte(t, "export async function barrerParadas", "export type OtroConsultorio");
  if (!ba.includes("select 1 from businesses where id = $1 and safety_stop_at is not null and status = 'suspended' for no key update`, [b.id])).rowCount) await pararCitas(") || !/\["saludParada", async \(\) => \(await import\("\.\/salud-parada"\)\)\.barrerParadas\(\)\]/.test(sinComent(BA))) falla(G, L, 0, "el barrido solo cancela con la marca puesta y el negocio bloqueado");
  const pq = parte(t, "export async function porLlamar", "const cerrarCasos");
  if (!pq || /svc|seguro|motivo|nota|phone|details->/.test(pq)) falla(G, L, 0, "Colas enseña el nombre y la hora, nada más");
  if (!ll.includes('requerir("colas", "aprobar")') || !ll.includes('colasVisibles(s).includes("sop")') || !ll.includes("city_id = any($2::text[])) for update`") || !ll.includes("esSuNegocio(c, s.id, q.biz)") || !ll.includes('action: "cita.parada_llamada"')) falla(G, AC, 0, "decir que ya se le habló pide decidir en Colas, en su ciudad, no en lo suyo, y queda en la auditoría");
  const es = sinComent(ES), frase = /c\.salud\?\.parada \? E2\("Este consultorio[^)]*\)/.exec(es)?.[0] ?? "licencia";
  if (/licencia|suspend|segurid|license|safety/i.test(frase) || /licencia|suspend|segurid|license|safety/i.test(sinComent(OT)) || !/c\.cxRazon !== "chg" && (?:!urg && )?!sal\?\.parada/.test(es)) falla(G, ES, 0, "a la persona no se le dice por qué, ni se le ofrece otra hora en el suspendido");
}
