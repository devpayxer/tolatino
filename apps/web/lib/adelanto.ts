import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/* 31 dic (paquete 23) · App nueva del cliente: la primera vez que se tocaba una sección, el código bajaba en tres viajes seguidos (datos → código de la pantalla → código
   del dibujo nuevo con su hoja). Aquí sale la lista de archivos de las secciones de la barra, tal como quedaron en este build, para que el navegador los deje guardados
   cuando la pantalla está quieta (limpio/Adelanto.tsx). Solo código y hojas: ningún dato. Si un manifiesto no está o cambió de forma, la lista sale vacía y la app sigue
   como antes; cliente-limpio-velocidad.cjs comprueba que después de adelantar, tocar una sección ya no pide ni un archivo de código. */
const PAGINAS = ["/(app)/page", "/(app)/negocios/page", "/(app)/comunidad/layout", "/(app)/comunidad/page", "/(app)/eventos/page", "/(app)/buscar/page"];
const PIEZAS = ["limpio/Puerta.tsx -> ./Inicio", "limpio/Puerta.tsx -> ./Negocios", "limpio/Puerta.tsx -> ./Pie", "limpio/PuertaBuscar.tsx -> ./Buscar", "eventos/limpio/PuertaEventos.tsx -> ./Cartelera"];
const MURO = { miembro: "comunidad/limpio/Puerta.tsx -> ./Muro", visita: "comunidad/limpio/Puerta.tsx -> ./Invitado" };

type Manifiestos = { paginas: Record<string, string[]>; piezas: Record<string, { files: string[] }> };
let leidos: Manifiestos | null | undefined;
function manifiestos(): Manifiestos | null {
  if (leidos !== undefined) return leidos;
  const lee = (n: string) => JSON.parse(readFileSync(join(process.cwd(), ".next", n), "utf8"));
  try { leidos = { paginas: lee("app-build-manifest.json").pages, piezas: lee("react-loadable-manifest.json") }; } catch { leidos = null; }
  return leidos;
}

export function archivosAdelanto(miembro: boolean): string[] {
  const m = process.env.NODE_ENV === "production" ? manifiestos() : null;
  if (!m?.paginas) return [];
  const todos = [...PAGINAS.flatMap((p) => m.paginas[p] ?? []), ...[...PIEZAS, MURO[miembro ? "miembro" : "visita"]].flatMap((p) => m.piezas[`app/(app)/${p}`]?.files ?? [])];
  return [...new Set(todos)].filter((f) => /^static\/[\w/().\-\[\]]+\.(js|css)$/.test(f));
}
