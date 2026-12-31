// 27 dic (fallo real de despliegue: la imagen del paquete 14 no se construyó en el repaso 52123032818) · Guardián imagenAvisaAntesDelTope: construir la app no vuelve a llegar a su
// tope de memoria sin que nadie lo viera venir. imagenConTopeDeMemoria cuida que el tope exista y no crezca; este, que se vea cuánto falta. Afirma:
//   (1) el build de verdad no usa la caché de webpack en memoria y lleva la opción de Next que pide menos (con el proceso aparte, que Next apaga al ver un «webpack» propio);
//   (2) cada proceso que compila anota su pico, y la medida viaja en la imagen;
//   (3) el CI lee la de la imagen que acaba de construir, justo después, y no puede saltársela;
//   (4) los umbrales: aviso al 80 % o antes, rojo al 90 % o antes, contra el MISMO tope que la receta; sin medida, rojo.
// Al revés: pruebas/alreves/alrevesPicoMemoria.cjs.
export const NOMBRE = "imagenAvisaAntesDelTope";

export function imagenAvisaAntesDelTope({ existsSync, readFileSync, falla, sinComent }) {
  const G = NOMBRE, N = "apps/web/next.config.ts", L = "apps/web/lib/pico-memoria.ts", D = "infra/pruebas/Dockerfile", Y = ".github/workflows/ci.yml", P = "scripts/ci/pico-memoria.mjs";
  for (const f of [N, L, D, Y, P]) if (!existsSync(f)) return falla(G, f, 0, "falta (la medida de lo que pide construir la app)");
  const n = sinComent(N), l = sinComent(L), p = sinComent(P), d = readFileSync(D, "utf8").split("\n").filter((x) => !/^\s*#/.test(x)).join("\n"), y = readFileSync(Y, "utf8");
  if (!n.includes("webpackMemoryOptimizations: true, webpackBuildWorker: true") || !n.includes("webpack: (c, { dev }) => { if (!dev) { c.cache = false; medirPico(__dirname); } return c; },") || (n.match(/\bwebpack:/g) ?? []).length !== 1 || (n.match(/\bexperimental:/g) ?? []).length !== 1)
    falla(G, N, 0, "el build de la app va sin la caché de webpack en memoria, con la opción de Next que pide menos y midiendo su pico: con la caché llega a su tope de 3072 MB y la imagen no sale");
  if (!l.includes("used_heap_size <= pico") || !l.includes("writeFileSync(join(carpeta, `${process.pid}.json`)") || !l.includes('join(dir, ".next", "pico-memoria")') || !l.includes("setInterval(anota, 500)"))
    falla(G, L, 0, "cada proceso que compila anota su pico en .next/pico-memoria, uno por proceso");
  if (!d.includes("\nCOPY --from=build --chown=app:app /repo/apps/web/.next/pico-memoria ./apps/web/.next/pico-memoria\n")) falla(G, D, 0, "la medida del pico viaja en la imagen: sin ella el CI no tiene qué leer");
  const paso = `        run: docker build -f infra/pruebas/Dockerfile -t tolatino/web:ci .
${"" /* los renglones de comentario entre los dos pasos no cuentan */}      - name: El pico de memoria del build queda lejos de su tope
        run: |
          id=$(docker create tolatino/web:ci) && docker cp "$id:/app/apps/web/.next/pico-memoria" "$RUNNER_TEMP/pico-memoria" && docker rm "$id" > /dev/null
          node scripts/ci/pico-memoria.mjs "$RUNNER_TEMP/pico-memoria"
      - name:`;
  if (!y.split("\n").filter((x) => !/^\s*#/.test(x)).join("\n").includes(paso)) falla(G, Y, 0, "el CI mira el pico de la imagen que acaba de construir, justo después, sin condición y sin tragarse el error");
  const num = (k) => Number(new RegExp(`\\b${k} = ([\\d.]+)`).exec(p)?.[1]), tope = Number(/max-old-space-size=(\d+)/.exec(d)?.[1]);
  if (!(num("AVISO") > 0 && num("AVISO") <= 0.8) || !(num("ROJO") > num("AVISO") && num("ROJO") <= 0.9)) falla(G, P, 0, "avisa desde el 80 % del tope y es rojo desde el 90 %: más tarde es enterarse cuando ya no cabe");
  if (num("TOPE_MB") !== tope) falla(G, P, 0, "el tope contra el que se mide es el mismo que el escrito en la receta de la imagen");
  if (!p.includes("return { ok: parte < ROJO, aviso: parte >= AVISO && parte < ROJO, texto };") || !p.includes("if (pico < 500) return { ok: false,") || !/if \(!r\.ok\) \{[^\n]*process\.exit\(1\); \}/.test(p))
    falla(G, P, 0, "llegar al 90 %, o quedarse sin medida, sale con error");
}
