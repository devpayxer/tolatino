// 23 dic (Br-1, D9 y D10) · Guardián buscarCasaPorGrupo: «Buscar casa» compara lo mismo con lo mismo y no enseña lo que no debe salir.
//   · Todo tipo de propiedad (PROP) está en un grupo de lib/inventario-grupos.ts y solo en uno, y en un grupo todo se cobra por lo mismo (al mes, por hora o por fecha).
//   · La consulta pide un grupo, solo lo que el dueño tiene a la venta (i.sell) y una vivienda para mayores solo ya revisada por el equipo.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesBuscarCasaPorGrupo.cjs.
const G = "buscarCasaPorGrupo";
export const NOMBRE = G;

export function buscarCasaPorGrupo({ falla, sinComent }) {
  const GR = "apps/web/lib/inventario-grupos.ts", C = "apps/web/lib/inmuebles-comun.ts", B = "apps/web/lib/inventario-buscar.ts";
  const prop = /export const PROP\b[^=]*= \{([\s\S]*?)\n\};/.exec(sinComent(C))?.[1] ?? "";
  const per = new Map([...prop.matchAll(/(\w+): \{ es: "[^"]*", en: "[^"]*", renta: \w+, venta: \w+(?:, per: "(\w+)")? \}/g)].map((m) => [m[1], m[2] ?? "mes"]));
  const grupos = [...sinComent(GR).matchAll(/(\w+): \{ es: "[^"]*", en: "[^"]*", kinds: \[([^\]]*)\] \}/g)].map((m) => [m[1], [...m[2].matchAll(/"(\w+)"/g)].map((k) => k[1])]);
  if (per.size < 20) falla(G, C, 0, "no pude leer los tipos de propiedad (PROP): el guardián se quedó sin qué comprobar");
  if (grupos.length < 2) falla(G, GR, 0, "no pude leer los grupos (GRUPOS_CASA): el guardián se quedó sin qué comprobar");
  const vistos = new Map();
  for (const [g, ks] of grupos) {
    for (const k of ks) { if (vistos.has(k)) falla(G, GR, 0, `«${k}» está en dos grupos (${vistos.get(k)} y ${g})`); vistos.set(k, g); }
    if (new Set(ks.map((k) => per.get(k))).size > 1) falla(G, GR, 0, `el grupo «${g}» mezcla propiedades que se cobran distinto (al mes, por hora o por fecha)`);
  }
  for (const k of per.keys()) if (!vistos.has(k)) falla(G, GR, 0, `el tipo «${k}» no está en ningún grupo: no saldría nunca en Buscar casa`);
  const t = sinComent(B), i = t.indexOf("export async function buscarCasas("), f = i < 0 ? "" : t.slice(i, t.indexOf("\n}", i));
  if (!/and p\.kind = any\(\$7::text\[\]\)/.test(f) || !/kindsDe\(grupo, /.test(f)) falla(G, B, 0, "buscarCasas pide siempre los tipos de un solo grupo");
  if (!/and i\.sell and /.test(f)) falla(G, B, 0, "buscarCasas no enseña lo que el dueño quitó de la venta (i.sell)");
  if (!/ and \$\{MAYORES_OK\("p"\)\}/.test(f) || !/MAYORES_OK = \(pl: string\) => `\$\{pl\}\.senior_status in \('none', 'ok'\)`/.test(sinComent("apps/web/lib/visible-publico.ts"))) falla(G, B, 0, "buscarCasas enseña una vivienda para mayores solo ya revisada (senior_status = 'ok')");
}
