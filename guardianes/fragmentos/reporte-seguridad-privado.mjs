// 23 dic (Hogar H-3) · Guardián reporteSeguridadPrivado: quien toca «No me siento seguro» nunca queda a la vista de la otra persona.
//   (1) safety_reports solo la leen quien reporta y el equipo (RLS forzada, política «acceso») y nadie la cambia ni la borra;
//   (2) solo lib/seguridad-cita.ts la nombra en la app: ni el panel, ni la cita, ni los avisos;
//   (3) el caso de Soporte se abre SIN el negocio y con prioridad alta, y esto no manda ningún aviso;
//   (4) el servidor saca quién es de la sesión, y solo quien pidió la visita, quien la atiende o el dueño pueden tocarlo;
//   (5) en la pantalla el 911 va antes que avisar a To'Latino.
// Al revés: pruebas/alreves/alrevesHogarConfianza.cjs. Prueba: pruebas/e2e/hogar-confianza.cjs.
const G = "reporteSeguridadPrivado";
export const NOMBRE = G;
const DM = "packages/db/migrations", M4 = `${DM}/0834_no_me_siento_seguro.sql`, SG = "apps/web/lib/seguridad-cita.ts", D = "apps/web/app/(app)/cita/[num]/", AC = `${D}acciones-seguridad.ts`, PT = `${D}NoMeSientoSeguro.tsx`;
const u = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");

export function reporteSeguridadPrivado({ readFileSync, readdirSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [M4, SG, AC, PT]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de «No me siento seguro»");
  const m = u(readFileSync(M4, "utf8"));
  if (!m.includes("alter table safety_reports force row level security;") || !m.includes("using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));")) falla(G, M4, 0, "un reporte de seguridad lo puede leer alguien más que quien lo hizo y el equipo");
  if (!m.includes("revoke update, delete on safety_reports from tolatino_app;")) falla(G, M4, 0, "un reporte de seguridad se puede cambiar o borrar");
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x) && `${DM}/${x}` !== M4)) if (/(policy \w+ on|alter table) safety_reports\b|grant [^;]*(update|delete|all)[^;]* on safety_reports\b/i.test(u(readFileSync(`${DM}/${f}`, "utf8")))) falla(G, `${DM}/${f}`, 0, "cambia quién lee o escribe los reportes de seguridad");
  for (const f of codigo.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x) && x !== SG && !x.startsWith("apps/web/lib/datos/"))) if (/\bsafety_reports\b/.test(sinComent(f))) falla(G, f, 0, "los reportes de seguridad se leen y escriben solo en lib/seguridad-cita.ts");
  const s = u(sinComent(SG)), a = u(sinComent(AC)), p = sinComent(PT);
  if (!s.includes("await abrirCaso({ userId: yo, negocio: null }, {") || !s.includes('{ prioridad: "alta", enVisita: true });')) falla(G, SG, 0, "el caso de seguridad lleva el negocio (saldría en su panel) o no entra con prioridad alta");
  if (/avisarNegocio|avisar\(|encolarAviso|lib\/avisos/.test(s + a)) falla(G, SG, 0, "tocar «No me siento seguro» manda un aviso: la otra persona podría enterarse");
  if (!s.includes("and (o.user_id = $2::uuid or exists (select 1 from business_members m where m.business_id = o.business_id and m.user_id = $2::uuid and m.status = 'active' and (m.id = o.member_id or m.kind = 'owner')))`")) falla(G, SG, 0, "alguien ajeno a la visita puede abrir un reporte de seguridad");
  if (!a.includes("(await mismoOrigen()) ? await yo() : null") || !a.includes("return reportarSeguridad(u.id, String(numero))")) falla(G, AC, 0, "quién reporta no sale de la sesión");
  const i = p.indexOf('href="tel:911"'), j = p.indexOf("avisar()");
  if (i < 0 || j < 0 || i > j) falla(G, PT, 0, "el 911 no va antes que avisar a To'Latino");
}
