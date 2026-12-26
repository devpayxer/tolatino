// 24 dic (Doctores · DO-7) · Guardián saludSesiones: cuántas sesiones de un paquete van es un dato de salud de la persona.
//   (1) se cuenta solo con las citas de esa persona, en ese consultorio, de ese paquete y para el mismo paciente; cancelar o no llegar no la gasta;  (2) la corrige solo su consultorio, en
//   una cita que cuenta, confirmada o terminada hace 30 días o menos, y sin pasar del total;  (3) la auditoría, que no se borra, no dice cuántas van;  (4) el equipo de To'Latino no la ve;
//   (5) el precio del paquete va en la primera: las que siguen no lo suman otra vez.
// Al revés: pruebas/alreves/alrevesSaludSesiones.cjs. Lo que pasa de verdad: pruebas/e2e/doc-sesiones.cjs.
const G = "saludSesiones";
export const NOMBRE = G;
const L = "apps/web/lib/salud-sesiones.ts", AC = "apps/web/app/panel/acciones-citas.ts", CP = "apps/web/lib/citas-panel.ts", CS = "apps/web/lib/citas-salud.ts", CI = "apps/web/lib/citas.ts";
export function saludSesiones({ readFileSync, existsSync, codigo, falla, sinComent }) {
  for (const f of [L, AC, CP, CS, CI]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de las sesiones del paquete (Doctores)");
  const t = sinComent(L), po = t.slice(t.indexOf("export async function sesionPoner(")), ac = sinComent(AC), cs = sinComent(CS);
  // (1)
  if (!/where o\.kind = 'appointment' and o\.user_id = \$1::uuid and o\.business_id = \$2 and o\.details->>'svcId' = \$3 and coalesce\(o\.details->>'para', 'yo'\) = \$4 and \$\{CUENTA\}/.test(t)) falla(G, L, 0, "se cuentan solo las citas de esa persona, en ese consultorio, de ese paquete y para el mismo paciente");
  if (!/o\.status in \('pending', 'change_proposed', 'confirmed'\) or \(o\.status = 'done' and coalesce\(o\.status_detail, ''\) <> 'noshow'\)/.test(t)) falla(G, L, 0, "cancelar una sesión o no llegar no la gasta");
  if (!/sesionDe\(\{ userId, negocio: r\.biz, numero: r\.numero, det: r\.det \}\)/.test(sinComent(CI))) falla(G, CI, 0, "la persona ve la cuenta de sus propias citas");
  // (2)
  if (!/ponerAcceso\(c, \{ negocio \}\)/.test(po) || !/where o\.kind = 'appointment' and o\.business_id = \$1 and o\.number = \$2 and \$\{CUENTA\}/.test(po)) falla(G, L, 0, "la corrige solo el consultorio de esa cita, y solo en una que cuenta");
  if (!/\(o\.status = 'confirmed' or o\.done_at > now\(\) - interval '30 days'\)/.test(po) || !/\$3::int <= \(o\.details->>'ses'\)::int/.test(po) || !/Number\.isInteger\(n\) && n >= 1 && n <= 60/.test(po)) falla(G, L, 0, "se corrige en una cita confirmada o hasta 30 días después, entre la 1 y el total");
  const fn = /export async function citaSesion\([\s\S]*?\n\}/.exec(ac)?.[0] ?? "";
  if (!/const a = await entrar\(id\);\s*if \(!a \|\| a\.negocio\.category_id !== "NEG-SALUD"\) return SIN_ACCESO;/.test(fn) || !/sesionPoner\(a\.negocio\.id,/.test(fn)) falla(G, AC, 0, "corregir la sesión pide el permiso del panel de ese consultorio");
  // (3)
  if (!/auditar\(c, a, "cita\.sesion", \{ cita: numero \}\)/.test(fn) || !/await alGuardar\(c\)/.test(po)) falla(G, AC, 0, "la auditoría dice la cita, no cuántas sesiones van");
  // (4)
  if (!/sal: d\.rubro === "salud" && !soloLectura\(\) \?/.test(sinComent(CP))) falla(G, CP, 0, "el equipo de To'Latino no ve la sesión");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== L && /sesEs\b/.test(readFileSync(f, "utf8"))) falla(G, f, 0, "la sesión corregida solo se toca en lib/salud-sesiones.ts");
  // (5)
  if (!/precioDeSesion = [^\n]*s\.n > 1 && sinSeguro \?/.test(t)) falla(G, L, 0, "«Del paquete» se dice solo a quien paga sin seguro y no va en la primera");
  if (!/sigue = !!ses\?\.sigue;/.test(cs) || !/const sinSeg = sigue \? null : sinSeguroDe\(it\), total = acc \? 0 : sinSeg \?\? 0;/.test(cs)) falla(G, CS, 0, "el precio del paquete va en la primera sesión: las que siguen no lo suman otra vez");
}
