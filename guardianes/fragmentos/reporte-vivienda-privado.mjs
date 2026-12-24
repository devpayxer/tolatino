// 23 dic (Br-2; bienes-raices-completa.md §3 y §7) · Guardián reporteViviendaPrivado: «Creo que me discriminaron» nunca llega al negocio.
//   · housing_reports (de qué negocio habla cada reporte) solo la leen su archivo y la base: ninguna pantalla ni función del panel.
//   · El caso se abre a nombre de la persona, sin el negocio en support_cases, y su archivo no avisa a nadie.
//   · La puerta saca a la persona de la sesión y comprueba el origen; el botón va en el pie de toda propiedad.
//   · Quien trabaja en To'Latino y es del negocio reportado no lo ve: ni en Soporte, ni en Colas, ni su foto (vivienda_oculta_a).
//   · Con el reporte abierto no se purga la cuenta, el caso ni la visita.
//   · La función que retiene lo de una operación con reporte abierto sigue en la base.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesReporteViviendaPrivado.cjs.
import { readFileSync, readdirSync } from "node:fs";
const G = "reporteViviendaPrivado";
export const NOMBRE = G;
const V = "apps/web/lib/vivienda-reporte.ts", D = "apps/web/app/(app)/soporte/discriminacion", I = "apps/web/app/(app)/n/[id]/Inmueble.tsx";
const PUEDEN_LEER = new Set(["apps/web/lib/soporte.ts", "apps/web/lib/vivienda-cola.ts", `${D}/acciones.ts`, `${D}/page.tsx`]);
function* archivos(d) { for (const x of readdirSync(d, { withFileTypes: true })) { const p = `${d}/${x.name}`; if (x.isDirectory()) { if (!/^(node_modules|\.next)$/.test(x.name)) yield* archivos(p); } else if (/\.tsx?$/.test(x.name)) yield p; } }

export function reporteViviendaPrivado({ falla, sinComent }) {
  const v = sinComent(V);
  for (const raiz of ["apps/web/lib", "apps/web/app"]) for (const f of archivos(raiz)) {
    if (f === V) continue;
    const crudo = readFileSync(f, "utf8"); if (!/housing_reports|vivienda-reporte/.test(crudo)) continue;
    const s = sinComent(f);
    if (/housing_reports/.test(s)) falla(G, f, 0, "housing_reports solo se lee y se escribe en lib/vivienda-reporte.ts");
    if (/vivienda-reporte/.test(s) && !PUEDEN_LEER.has(f)) falla(G, f, 0, "quién reportó y que hay un reporte no sale del equipo: este archivo no puede usar lib/vivienda-reporte.ts");
  }
  if (!/abrirCaso\(\{ userId, negocio: null \}/.test(v)) falla(G, V, 0, "el caso es de la persona: abrirCaso va con negocio: null (si no, lo ve el negocio en su Soporte)");
  if (/\b(avisar\w*|notificar\w*|encolarAviso\w*)\(|insert into notif/.test(v)) falla(G, V, 0, "un reporte no avisa al negocio ni a su gente");
  if (/s\.(user_id|summary)|support_messages|\busers\b/.test(v)) falla(G, V, 0, "la lista del equipo en Vivienda justa no trae a la persona ni lo que escribió: eso está en Soporte, con su permiso");
  const a = sinComent(`${D}/acciones.ts`);
  if (!/if \(!\(await mismoOrigen\(\)\)\) return SIN;[\s\S]*const u = await yo\(\);\s*if \(!u\) return SIN;\s*return reportarDiscriminacion\(u\.id,/.test(a)) falla(G, `${D}/acciones.ts`, 0, "la persona sale de la sesión (yo) y el pedido, de nuestra página (mismoOrigen)");
  const i = sinComent(I), pie = /function pie\([\s\S]*?\n\}/.exec(i)?.[0] ?? "";
  if (!/\/soporte\/discriminacion\?negocio=/.test(pie)) falla(G, I, 0, "«Creo que me discriminaron» va en el pie de toda propiedad (pie())");
  if (!/HUD_TEL = "1-800-669-9777"/.test(sinComent(`${D}/Discriminacion.tsx`))) falla(G, `${D}/Discriminacion.tsx`, 0, "la pantalla dice cómo quejarse ante el gobierno (HUD), sin pedir cuenta");
  const dir = "packages/db/migrations", sql = readdirSync(dir).filter((x) => x.endsWith(".sql")).sort().map((x) => readFileSync(`${dir}/${x}`, "utf8").replace(/--[^\n]*/g, "")).join("\n");
  const k = sql.lastIndexOf("create or replace function vivienda_retenida("), fn = k < 0 ? "" : sql.slice(k, sql.indexOf("$$;", k));
  if (!/c\.status not in \('resolved', 'merged'\)/.test(fn)) falla(G, dir, 0, "vivienda_retenida: con un reporte abierto no se borra nada de esa operación");
  // caso_partes la definen dos migraciones de dos carriles (1046 y 1123): la última trae las dos ramas, o quien es del negocio reportado podría decidir su caso.
  const kp = sql.lastIndexOf("create or replace function caso_partes("), cp = kp < 0 ? "" : sql.slice(kp, sql.indexOf("$$;", kp));
  if (!/\|\| vivienda_reportado\(entero_o_nulo\(q\.subject_id\)\)/.test(cp)) falla(G, dir, 0, "caso_partes (la última que corre) suma el negocio del que habla un reporte de vivienda");
  if (!cp.includes("when 'retencion_legal' then")) falla(G, dir, 0, "caso_partes (la última que corre) dice de quién es lo retenido (1123)");
  const SE = "apps/web/lib/soporte-equipo.ts", se = sinComent(SE), cu = (n) => { const i = se.search(new RegExp(`async function ${n}\\(`)); return i < 0 ? "" : se.slice(i, se.indexOf("\n}", i)); };
  if (!se.includes("const SIN_REPORTE_SUYO = (p: string) => `not vivienda_oculta_a(c.id, ${p}::uuid)`;")) falla(G, SE, 0, "SIN_REPORTE_SUYO: el reporte contra un negocio suyo no existe para esa persona");
  for (const n of ["listaSoporte", "tomarSiguienteSop", "casoEquipo", "casosDe", "abrir", "partesSop"]) if (!/ and \$\{SIN_REPORTE_SUYO\("\$\d"\)\}/.test(cu(n))) falla(G, SE, 0, `${n}: no enseña un reporte de vivienda contra un negocio de quien mira`);
  const AC = "apps/web/lib/admin-colas.ts", ac = sinComent(AC);
  if (!/not \(q\.queue = 'ticket' and vivienda_oculta_a\(/.test(ac) || !/not \(q\.queue = 'vivienda' and q\.business_id = any \(coalesce\(\(select vivienda_sus_negocios\(/.test(ac) || !/datosCasoVivienda\([^)]*\), q\.subject_kind, q\.subject_id, q\.business_id, suyoN \|\| !!\(await db\(\)\.query<\{ x: boolean \}>\(`select \$1 = any \(vivienda_sus_negocios\(/.test(ac)) falla(G, AC, 0, "Colas no enseña a quien es del negocio ni el reporte ni su caso de Vivienda justa");
  const FO = "apps/web/app/api/ayuda/foto/[id]/route.ts"; if (!/vivienda_oculta_a\(/.test(sinComent(FO))) falla(G, FO, 0, "la foto de un reporte tampoco");
  const PU = "apps/web/lib/datos/purgar.ts", pc0 = sinComent(PU), pu = pc0.slice(pc0.indexOf("export async function purgarCuenta(")), q1 = pu.indexOf("vivienda_reporto($1::uuid)"), q2 = pu.indexOf("set_config('tl.purga'");
  if (q1 < 0 || q2 < q1 || !/if \(espera\) \{ await c\.query\("rollback to savepoint traspasos"\); return /.test(pu)) falla(G, PU, 0, "con un reporte abierto la cuenta espera: se mira antes de encender la purga, y los traspasos ya cancelados se deshacen");
  const VI = "apps/web/lib/visitas-inm.ts"; if ((sinComent(VI).match(/not vivienda_retenida\(/g) ?? []).length < 2) falla(G, VI, 0, "la nota y la dirección de una visita no se borran con un reporte abierto");
  const k2 = sql.lastIndexOf("create or replace function soporte_purgar_casos("), pc = sql.slice(k2, sql.indexOf("end $$;", k2));
  if (!/housing_reports/.test(pc)) falla(G, dir, 0, "soporte_purgar_casos no vacía un reporte abierto");
}
