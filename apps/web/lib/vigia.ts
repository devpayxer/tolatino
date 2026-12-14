import "server-only";
import { readFile } from "node:fs/promises";

/* Seguridad · S-12 · Lo que la vigilancia del CI lee del sandbox desde dentro (Cloudflare Access cierra la entrada de fuera). Lo pide
   /api/vigia/estado DESPUÉS de autenticarVigia() (lib/tiendas/tuberia.ts):
   · La página de estado del servidor: los archivos de /var/www/estado montados de solo lectura en el contenedor (infra/pruebas/docker-compose.yml,
     /srv/estado). Solo los de esta lista, por su nombre fijo; nunca una ruta que llegue en el pedido.
   · Código y tiempo de las rutas principales y de las pedidas, medidos contra la propia app (127.0.0.1, el puerto del contenedor), sin seguir
     redirecciones. Solo GET; solo páginas y /api/salud (nada de /api/ fuera de esa, ni lo que nginx no sirve de fuera); dirección del mismo origen
     después de normalizarla; tope de rutas, de tamaño y de tiempo. La galleta que se pase solo lleva pares nombre=valor simples. */
const DIR = "/srv/estado";
export const ARCHIVOS_ESTADO = { estado: "index.html", diag: "diag.txt", demos: "demos.txt", avisos: "avisos.txt", sync: "sync.txt", https: "https.txt", filtro: "filtro-origen.txt" } as const;
const TOPE_ARCHIVO = 256 * 1024, TOPE_PAGINA = 2 * 1024 * 1024, MAX_RUTAS = 12;
export const RUTAS_BASE = ["/", "/negocios", "/admin", "/api/salud"] as const;
const BASE = `http://127.0.0.1:${/^[0-9]{2,5}$/.test(process.env.PORT ?? "") ? process.env.PORT : "3000"}`;

const recortar = (t: string, n: number, desde: "inicio" | "fin") => { const l = t.split("\n"); return (desde === "inicio" ? l.slice(0, n) : l.slice(-n)).join("\n"); };
async function leerEstado(nombre: string): Promise<string | null> {
  try { const b = await readFile(`${DIR}/${nombre}`); return b.subarray(0, TOPE_ARCHIVO).toString("utf8"); } catch { return null; }
}
export async function archivosEstado(): Promise<Record<keyof typeof ARCHIVOS_ESTADO, string | null>> {
  const A = ARCHIVOS_ESTADO;
  const [estado, diag, demos, avisos, sync, https, filtro] = await Promise.all([A.estado, A.diag, A.demos, A.avisos, A.sync, A.https, A.filtro].map(leerEstado)) as (string | null)[];
  const texto = estado == null ? null : recortar(estado.replace(/<[^>]*>/g, "").split("\n").filter((l) => l.trim()).join("\n"), 40, "fin");
  return { estado: texto, diag: diag == null ? null : recortar(diag, 120, "inicio"), demos: demos == null ? null : recortar(demos, 45, "fin"),
    avisos: avisos == null ? null : recortar(avisos, 40, "fin"), sync: sync ?? null, https: https ?? null, filtro: filtro ?? null };
}

/* Una ruta que se puede medir: empieza con una sola «/», caracteres de URL simples, ≤ 300; tras normalizar sigue en el mismo origen y no es de
   /api/ (salvo /api/salud), de /medios/, de /_next/ ni un mapa de fuente, y su query no lleva una URL. null = no se mide. */
export function rutaMedible(p: unknown): string | null {
  if (typeof p !== "string" || p.length > 300 || !/^\/(?!\/)[A-Za-z0-9\-._~%/?=&,+:@]*$/.test(p)) return null;
  let u: URL;
  try { u = new URL(p, BASE); } catch { return null; }
  if (u.origin !== BASE) return null;
  const ruta = u.pathname.toLowerCase();
  if ((ruta.startsWith("/api/") || ruta === "/api") && ruta !== "/api/salud") return null;
  if (ruta.startsWith("/medios/") || ruta.startsWith("/_next/") || ruta === "/_next" || ruta.endsWith(".map")) return null;
  if (/https?:|%3a|\/\/|%2f%2f/i.test(u.search)) return null;
  return u.pathname + u.search;
}
export const galletaValida = (g: unknown): string | null =>
  typeof g === "string" && g.length <= 600 && /^[A-Za-z0-9_]{1,40}=[A-Za-z0-9_.-]{0,200}(?:; [A-Za-z0-9_]{1,40}=[A-Za-z0-9_.-]{0,200}){0,4}$/.test(g) ? g : null;

export type Medida = { ruta: string; codigo: number | null; ms: number; titulo: string | null; texto: boolean | null; bytes: number };
export async function medir(rutas: readonly string[], galleta: string | null, texto: string | null): Promise<Medida[]> {
  const out: Medida[] = [];
  for (const r of rutas.slice(0, MAX_RUTAS)) {
    const t0 = performance.now();
    try {
      const res = await fetch(BASE + r, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(30_000),
        headers: { "x-forwarded-proto": "https", ...(galleta ? { cookie: galleta } : {}) } });
      const cuerpo = (await res.text()).slice(0, TOPE_PAGINA);
      const ms = Math.round(performance.now() - t0);
      out.push({ ruta: r, codigo: res.status, ms, titulo: /<title>([^<]{0,200})/.exec(cuerpo)?.[1] ?? null, texto: texto ? cuerpo.includes(texto) : null, bytes: cuerpo.length });
    } catch { out.push({ ruta: r, codigo: null, ms: Math.round(performance.now() - t0), titulo: null, texto: null, bytes: 0 }); }
  }
  return out;
}
export async function salud(): Promise<string | null> {
  try { return (await (await fetch(`${BASE}/api/salud`, { cache: "no-store", signal: AbortSignal.timeout(30_000) })).text()).slice(0, 2000); } catch { return null; }
}
