/* 1 ene · Comida, un reporte de salud sobre un pedido (docs/diseno/plan/comida-ayuda-motor.md, S1 a S3): va al equipo, el primero de la lista y siempre reservado; el negocio no lo lee ni recibe aviso; no se
   cierra solo, y ni la auditoría ni el aviso dicen de qué se trata. Al revés: pruebas/alreves/alrevesSaludSoloDelEquipo.cjs. Prueba: pruebas/e2e/ayuda-salud.cjs. */
import { readdirSync } from "node:fs";
const G = "saludSoloDelEquipo";
export const NOMBRE = G;
const W = "apps/web/lib", L = `${W}/salud-pedido.ts`, S = "packages/db/migrations/1516_salud_con_un_pedido.sql", E = `${W}/delicado-equipo.ts`, C = `${W}/colas.ts`, A = `${W}/admin-colas.ts`, V = `${W}/sistema/vidrio.ts`, F = `${W}/fotos-privadas.ts`;
/* Quién puede nombrar la tabla: la pieza, el caso con motivo, su foto y los datos de la persona (juntar cuentas). */
const PUEDEN = new Set([L, V, F, `${W}/datos/fusionar.ts`]);
export function saludSoloDelEquipo({ existsSync, falla, sinComent, readFileSync }) {
  for (const f of [L, S, E, C, A, V, F]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), l = sinComent(L), de = (a, b) => l.slice(l.indexOf(a), b ? l.indexOf(b) : undefined);
  const ver = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? ver(`${d}/${e.name}`) : /\.(ts|tsx|mjs|js)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const f of ver("apps/web")) if (!PUEDEN.has(f) && /\bhealth_reports\b/.test(readFileSync(f, "utf8")) && /\bhealth_reports\b/.test(sinComent(f))) no(f, "health_reports es un dato de salud: solo se lee en lib/salud-pedido.ts");
  if (/avisarNegocio|biz_|pasarela|\.\/cobros/.test(l)) no(L, "al negocio no se le avisa, y aquí no hay dinero");
  if (!l.includes("Si es una emergencia, llama al 911.")) no(L, "siempre dice «llama al 911»");
  const caso = de("export async function casoSalud(", "export async function contestarSalud("), cont = de("export async function contestarSalud(");
  if (!/and \$\{ABIERTO\("health_report", "\$1", "h\.id::text"\)\}/.test(caso)) no(L, "el equipo lo lee solo con el caso abierto");
  if (!cont.includes("if (!h.abierto) return no(") || !cont.includes('.includes("salud")) return no(') || !/if \(P\.desconocido\) return SUYO;\s*if \(await esSuPersona\(c, s\.id, \.\.\.P\.cuentas\)\) return SUYO;\s*if \(await esSuNegocio\(c, s\.id, \.\.\.P\.negocios\)\) return SUYO;/.test(cont)) no(L, "lo contesta quien lleva la cola, con el caso abierto, y nunca lo suyo");
  if (/auditar\([^;]*(?:reason: t\b|h\.(?:kind|body)|texto)/.test(cont) || !cont.includes('"help_equipo"')) no(L, "ni la auditoría ni el aviso dicen de qué se trata");
  if (!/ORDEN_COLAS: Cola\[\] = \["salud", /.test(sinComent(C))) no(C, "«salud» es la primera de la lista");
  const e = sinComent(E);
  if (!e.includes(".queue = 'salud' then true") || !e.includes("when 'health_report' then true") || !e.includes('case "health_report": return cola("salud");')) no(E, "su caso y su auditoría van siempre reservados");
  if (!sinComent(A).includes('else if (cola === "salud") { clase = "health_report"; x = { id: q.subject_id, del: true }; }')) no(A, "el caso se abre con motivo");
  if (!/q\.queue = 'salud' and q\.subject_kind = 'health_report' and \$\{ABIERTO\("health_report", "\$2", "q\.subject_id"\)\}/.test(sinComent(F))) no(F, "su foto, solo con el caso abierto");
  const s = readFileSync(S, "utf8"), pol = /create policy acceso on health_reports to tolatino_app ([^;]*);/.exec(s)?.[1] ?? "";
  if (!s.includes("alter table health_reports force row level security;") || !pol.includes("user_id = (select acceso_usuario())") || /negocio|driver/.test(pol)) no(S, "la leen quien lo mandó y el equipo: el negocio no tiene paso");
  if (!s.includes("if old.status = 'open' and new.status = 'answered' and new.reply is not null and acceso_ve_todo()")) no(S, "solo el equipo lo contesta, una vez");
  if (!s.includes("new.target_kind <> 'health_report' or exists (select 1 from queue_roles r where r.queue = 'salud'")) no(S, "lo abre quien lleva la cola");
}
