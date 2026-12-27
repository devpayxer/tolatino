// 27 dic (fallo real de despliegue: la imagen del paquete 14 no se construyó en el repaso 52123032818) · Guardián imagenAvisaAntesDelTope: construir la app no vuelve a llegar a su
// tope de memoria sin que nadie lo viera venir. imagenConTopeDeMemoria cuida que el tope exista y no crezca; este, que se vea cuánto falta. Afirma:
//   (1) el build de verdad no usa la caché de webpack en memoria y lleva la opción de Next que pide menos (con el proceso aparte, que Next apaga al ver un «webpack» propio);
//   (2) cada proceso que compila anota su pico, y la medida viaja en la imagen.
// Al revés: pruebas/alreves/alrevesPicoMemoria.cjs.
export const NOMBRE = "imagenAvisaAntesDelTope";

export function imagenAvisaAntesDelTope({ existsSync, readFileSync, falla, sinComent }) {
  const G = NOMBRE, N = "apps/web/next.config.ts", L = "apps/web/lib/pico-memoria.ts", D = "infra/pruebas/Dockerfile";
  for (const f of [N, L, D]) if (!existsSync(f)) return falla(G, f, 0, "falta (la medida de lo que pide construir la app)");
  const n = sinComent(N), l = sinComent(L), d = readFileSync(D, "utf8").split("\n").filter((x) => !/^\s*#/.test(x)).join("\n");
  if (!n.includes("webpackMemoryOptimizations: true, webpackBuildWorker: true") || !n.includes("webpack: (c, { dev }) => { if (!dev) { c.cache = false; medirPico(__dirname); } return c; },") || (n.match(/\bwebpack:/g) ?? []).length !== 1 || (n.match(/\bexperimental:/g) ?? []).length !== 1)
    falla(G, N, 0, "el build de la app va sin la caché de webpack en memoria, con la opción de Next que pide menos y midiendo su pico: con la caché llega a su tope de 3072 MB y la imagen no sale");
  if (!l.includes("used_heap_size <= pico") || !l.includes("writeFileSync(join(carpeta, `${process.pid}.json`)") || !l.includes('join(dir, ".next", "pico-memoria")') || !l.includes("setInterval(anota, 500)"))
    falla(G, L, 0, "cada proceso que compila anota su pico en .next/pico-memoria, uno por proceso");
  if (!d.includes("\nCOPY --from=build --chown=app:app /repo/apps/web/.next/pico-memoria ./apps/web/.next/pico-memoria\n")) falla(G, D, 0, "la medida del pico viaja en la imagen: sin ella el CI no tiene qué leer");
}
