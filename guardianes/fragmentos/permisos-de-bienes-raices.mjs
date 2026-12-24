// 23 dic (Br-2; docs/diseno/plan/bienes-raices-completa.md §5 «Licencias»; decisiones GT, DG y DH) · Guardián permisosDeBienesRaices:
// (1) agente, administración, hipoteca, avalúo y título piden su licencia, y lo del abogado sigue en abogado (1048);
// (2) ninguna migración posterior quita, cambia ni apaga esos controles, y los servicios de la categoría no se cargan antes que ellos.
// (3) un agente o administrador no publica una propiedad, ni nueva ni vuelta a publicar, sin su licencia (faltaLicencia en lib/inmuebles.ts).
// Al revés: pruebas/alreves/alrevesPermisosDeBienesRaices.cjs. Prueba: pruebas/e2e/br2-permisos.cjs.
import { readdirSync, readFileSync } from "node:fs";
const G = "permisosDeBienesRaices", DIR = "packages/db/migrations", M = `${DIR}/1048_permisos_de_bienes_raices.sql`;
export const NOMBRE = G;
const PIDE = { "01": "corredor_inmuebles", "02": "corredor_inmuebles", "03": "corredor_inmuebles", "04": "corredor_inmuebles", 28: "corredor_inmuebles", 22: "prestamista_hipotecario", 23: "prestamista_hipotecario", 24: "prestamista_hipotecario", 25: "avaluo_inmuebles", 27: "titulo_y_cierre" };
const ABOGADO = ["30", "31", "32", "33", "34"];

export function permisosDeBienesRaices({ falla, sinComent }) {
  const limpio = (f) => readFileSync(f, "utf8").replace(/^\s*--.*$/gm, ""), s = limpio(M);
  for (const [n, c] of Object.entries(PIDE)) if (!s.includes(`('NEG-INMUEBLE-${n}', 'permiso', '${c}', null)`)) falla(G, M, 0, `NEG-INMUEBLE-${n} pide la licencia ${c}: sin ella verificada no se ofrece`);
  for (const n of ABOGADO) if (!s.includes(`('NEG-INMUEBLE-${n}', 'abogado', null, '{"es":`)) falla(G, M, 0, `NEG-INMUEBLE-${n} espera al abogado: ninguna licencia la abre`);
  for (const f of readdirSync(DIR).filter((x) => x.endsWith(".sql"))) {
    const ruta = `${DIR}/${f}`, n = Number(f.slice(0, 4));
    if (ruta === M) continue;
    for (const orden of limpio(ruta).split(";")) {
      if (/\binto service_templates\b/.test(orden) && orden.includes("NEG-INMUEBLE") && n < 1048) falla(G, ruta, 0, "los servicios de Bienes Raíces se cargan después de su permiso (1048), nunca antes");
      if (n > 1048 && /\binto subcategory_controls\b/i.test(orden) && orden.includes("NEG-INMUEBLE") && /do update/i.test(orden)) falla(G, ruta, 0, "un permiso de Bienes Raíces no se pisa desde otra migración");
      if (n > 1048 && /\blicense_rules\b/.test(orden) && /'(?:corredor_inmuebles|avaluo_inmuebles|titulo_y_cierre)'[^)]*'US'/.test(orden)) falla(G, ruta, 0, "esa licencia la da cada estado: su regla no vale para todo el país");
      if (n > 1048 && /^\s*(?:update|delete from)\s+(?:only\s+)?(?:public\.)?subcategory_controls\b/i.test(orden) && (orden.includes("INMUEBLE") || !/NEG-[A-Z]+/.test(orden))) falla(G, ruta, 0, "un permiso de Bienes Raíces se cambia desde Super Admin › Catálogo (motivo y auditoría), no por migración");
    }
  }
  const I = "apps/web/lib/inmuebles.ts", t = sinComent(I).replace(/\s+/g, " ");
  if (!/subcategorias_piden_permiso k on k\.subcategory_id = any\(b\.subcategory_ids\).{0,120}not permiso_vigente\(b\.id, k\.license_need\)/.test(t)) falla(G, I, 0, "faltaLicencia mira lo que pide el catálogo y si la licencia está vigente hoy");
  if (!/if \(visible\(estado\)\) \{ const f = await faltaLicencia\(c, negocio\); if \(f\) return f; \}/.test(t)) falla(G, I, 0, "guardar una propiedad a la vista pasa por faltaLicencia");
  if (!/const t = \(await faltaLicencia\(c, negocio\)\) \?\? \(await topeFree/.test(t)) falla(G, I, 0, "volver a publicar una propiedad pasa por faltaLicencia");
}
