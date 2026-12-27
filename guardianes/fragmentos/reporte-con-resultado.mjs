// 23 dic (carril Confianza · COM-10) · Guardián reporteConResultado: quien reporta se entera del resultado.
//   (1) todo cierre de content_reports en la app devuelve quién reportó y la misma acción le avisa después (avisarMuchos), salvo los de SIN_PROMESA: ahí la
//       pantalla solo dice «lo revisa». Uno nuevo sin aviso falla; una excepción que ya no existe, también;
//   (2) una persona: sin los reportes del sistema, una vez por cuenta que queda; una conversación: además «tomamos medidas» solo con hechos (huboMedidas), que se
//       leen antes de cerrar los reportes; ocultar un mensaje no avisa a quien reportó;
//   (3) los textos no llevan variables ni nombran la sanción.
// Al revés: pruebas/alreves/alrevesReporteConResultado.cjs. Prueba: pruebas/e2e/reporte-con-resultado.cjs.
const G = "reporteConResultado";
export const NOMBRE = G;
const A = "apps/web/app/admin", AC = `${A}/acciones-colas.ts`, CF = `${A}/acciones-confianza.ts`, RR = "apps/web/lib/reporte-resultado.ts", M = "packages/db/migrations/1224_resultado_del_reporte.sql";
const SIN_PROMESA = [[AC, "decidirRep"], [`${A}/acciones-negocios.ts`, "novedadOcultar"], [`${A}/acciones-negocios.ts`, "vacanteOcultar"], ["apps/web/lib/apelaciones.ts", "decidirApelacion"]];
const u = (t) => t.replace(/\s+/g, " ");

export function reporteConResultado({ readFileSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [AC, CF, RR, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del resultado de un reporte");
  const trozos = (f) => u(sinComent(f)).split(/(?=export (?:async )?function )/);
  const trozo = (f, fn) => trozos(f).find((t) => t.startsWith(`export async function ${fn}(`)) ?? "";
  // (1)
  const vistos = new Set(); let n = 0;
  for (const f of codigo) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f) || !/update\s+content_reports/.test(sinComent(f))) continue;
    for (const t of trozos(f)) for (const m of t.matchAll(/update content_reports\b/g)) {
      n++;
      const fn = /^export (?:async )?function (\w+)/.exec(t)?.[1] ?? "(suelto)", fin = t.indexOf("`", m.index), sql = t.slice(m.index, fin);
      if (SIN_PROMESA.some(([a, b]) => a === f && b === fn)) { vistos.add(`${f} ${fn}`); continue; }
      if (!/ returning reporter_user_id/.test(sql) || !/await avisarMuchos\(/.test(t.slice(fin))) falla(G, f, 0, `${fn} cierra reportes sin avisar el resultado a quien reportó`);
    }
  }
  if (n < 8) falla(G, AC, 0, `esperaba al menos 8 cierres de content_reports; vi ${n}: ¿se leyó bien?`);
  for (const [f, fn] of SIN_PROMESA) if (!vistos.has(`${f} ${fn}`)) falla(G, f, 0, `la excepción ${fn} ya no cierra reportes: quítala de SIN_PROMESA`);
  // (2)
  const p = trozo(CF, "decidirRepUsr"), d = trozo(AC, "decidirChat");
  for (const [f, t] of [[CF, p], [AC, d]]) if (!t.includes("cuenta_que_queda(y.reporter_user_id)") || !t.includes("from y where not y.by_system")) falla(G, f, 0, "el resultado va una vez por cuenta que queda y nunca por un reporte del sistema");
  const h = d.indexOf("await hechosDeConversacion("), c = d.indexOf("update content_reports");
  if (h < 0 || h > c || !d.includes("huboMedidas(y, r.hechos, r.vecinos)")) falla(G, AC, 0, "«tomamos medidas» se dice sin mirar, antes de cerrar, si de verdad las hubo");
  if (!p.includes('accion === "sancionar" || !y.medida') || !p.includes('u.estado === "banned"') || !d.includes('accion === "resuelto" || huboAlgo(y, r.hechos, r.vecinos)')) falla(G, CF, 0, "a quien reportó se le puede decir que no hubo una falta cuando sí hubo una medida");
  if (/avisarMuchos|rep_rev_/.test(trozo(AC, "chatOcultarMensaje"))) falla(G, AC, 0, "ocultar un mensaje no avisa a quien reportó: se avisa al cerrar el caso");
  const rr = u(sinComent(RR));
  if (!rr.includes("h.en >= r.desde && (vecinos ? h.quien !== r.quien : h.negocio !== r.negocio)") || !rr.includes("(s.by_staff = $2::uuid and s.ref_kind is null and s.starts_at >= q.opened_at) as mia") || !rr.includes("h.mia !== false && h.en")) falla(G, RR, 0, "una medida cuenta solo si es de este caso, después del reporte y sobre la otra parte");
  // (3)
  const L = [...readFileSync(M, "utf8").matchAll(/\('(rep_rev_\w+)'[\s\S]*?'(\{"es":"Lo[^\n]*\})'\)/g)];
  if (L.length !== 3) falla(G, M, 0, `esperaba 3 textos rep_rev_; vi ${L.length}`);
  for (const [, k, t] of L) if (/\{\w+\}|sanci|suspen|banea|sanction|ban /i.test(t)) falla(G, M, 0, `${k} dice de más: ni variables ni la sanción`);
  for (const [f, t] of [[CF, p], [AC, d]]) for (const x of t.matchAll(/avisarMuchos\([^;]*;/g)) if (!x[0].includes("{ es: {}, en: {} })")) falla(G, f, 0, "el resultado del reporte va sin variables ni enlace");
}
