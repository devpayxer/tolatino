// 23 dic · Guardián declaradoVerificaElEquipo (permisos; CE): lo que un taller declara (ASE, inspector, seguros) solo lo verifica el equipo de To'Latino.
//   (1) especialidadVerificar (Super Admin) pasa por hacer(…, "editar", motivo): permiso, ciudad, motivo y «no sobre lo suyo»; deja auditoría y exige que hoy lo declare;
//   (2) lo que el negocio declara (especialidadDeclarar) no toca filter_values: declararlo no lo verifica;
//   (3) nadie más en app/ escribe filter_values: el panel los recalcula por sus funciones de lib/, que no tocan estas tres etiquetas.
// Al revés: pruebas/alreves/alrevesDeclaradoVerifica.cjs. Prueba: pruebas/e2e/adm-auto-declarado.cjs.
const G = "declaradoVerificaElEquipo";
export const NOMBRE = G;
const A = "apps/web/app/admin/acciones-negocios.ts", P = "apps/web/app/panel/acciones-oficios.ts", O = "apps/web/lib/oficios.ts", C = "apps/web/lib/catalogo-auto-comun.ts";
const u = (t) => t.replace(/\s+/g, " ");
const cuerpo = (t, n) => { const i = t.indexOf(`export async function ${n}(`); if (i < 0) return ""; const j = t.indexOf("\nexport ", i + 10); return u(t.slice(i, j < 0 ? t.length : j)); };

export function declaradoVerificaElEquipo({ readdirSync, existsSync, falla, sinComent }) {
  for (const f of [A, P, O, C]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de lo que declara un taller");
  const v = cuerpo(sinComent(A), "especialidadVerificar"), d = cuerpo(sinComent(P), "especialidadDeclarar");
  if (!v.includes('return hacer(id, "editar", motivo, async (c, s, b, m) =>')) falla(G, A, 0, "especialidadVerificar no pasa por hacer(…, \"editar\", motivo)");
  if (!v.includes("if (si && r.dec !== true) return")) falla(G, A, 0, "se puede verificar lo que el negocio no declara");
  if (!/await auditar\(c, \{ actor: s\.id, action: si \? "negocio\.declarado\.verificar" : "negocio\.declarado\.quitar".*reason: m \}\)/.test(v)) falla(G, A, 0, "verificar lo declarado no deja su auditoría con motivo");
  if (!d || /filter_values/.test(d)) falla(G, P, 0, "lo que el negocio declara toca la etiqueta verificada (filter_values)");
  for (const r of readdirSync("apps/web/app", { recursive: true })) {
    const f = `apps/web/app/${r}`;
    if (!/\.tsx?$/.test(f)) continue;
    let t = u(sinComent(f)); if (f === A) t = t.replace(v, "");
    if (/set [^`]*filter_values *=/.test(t)) falla(G, f, 0, "escribe filter_values fuera de especialidadVerificar: podría verificar lo que nadie comprobó");
  }
  const o = u(sinComent(O)), der = o.match(/const DERIVADAS = \[([^\]]*)\]/)?.[1] ?? "\"ase\"", esp = u(sinComent(C)).match(/const ESP_FILTRO[^=]*= \{([^}]*)\}/)?.[1] ?? "\"ase\"";
  if (/"(ase|inspector|seguro)"/.test(der + esp)) falla(G, O, 0, "el recálculo de filtros del panel pone o quita una etiqueta verificada");
}
