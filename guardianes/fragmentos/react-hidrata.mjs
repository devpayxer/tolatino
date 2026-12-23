// 22 dic · reactHidrata: el React que trae Next 15.5 (19.2, agosto de 2025) pierde el hilo al hidratar cuando un trozo grande de la página llega aparte: la
// pantalla se cae y se vuelve a pintar entera (error #418), a veces sí y a veces no (/c/comida: 14 de 200 cargas). React lo arregló en la 19.3
// (replaySuspendedUnitOfWork). Ninguna Next 15.5 lo trae (mirado hasta la 15.5.31), así que se aplica ese arreglo, tal cual, con el parche de pnpm.
// Lo que se teme es que el parche deje de aplicarse sin que nadie lo note. Afirma:
// (1) package.json declara UN parche de next, el lockfile resuelve next solo con él, y nada le deja a pnpm seguir sin aplicarlo (con eso, instalar otra
//     versión de Next o un parche que no casa falla: ERR_PNPM_UNUSED_PATCH, ERR_PNPM_PATCH_FAILED, lockfile desfasado).
// (2) El parche trae el arreglo en los cuatro archivos del navegador (producción y desarrollo, react-dom y react-dom-experimental).
// (3) La imagen instala con él (Dockerfile antes de pnpm install, .dockerignore) y el arranque de la sesión reinstala si cambia.
// (4) El Next instalado, el que se va a compilar, trae el arreglo.
// CUÁNDO SE RETIRA: al subir a una Next cuyo react-dom compilado ya traiga «hydrationParentFiber» en replaySuspendedUnitOfWork (React
// 19.3 o más nuevo). Se borra patches/, patchedDependencies, este guardián y su al revés, en la misma subida que cambia Next.
// Al revés: pruebas/alreves/alrevesReactHidrata.cjs. De punta a punta: pruebas/e2e/react-hidrata.cjs.
export const NOMBRE = "reactHidrata";

export function reactHidrata({ readFileSync, existsSync, falla }) {
  const G = NOMBRE, P = "package.json", L = "pnpm-lock.yaml", D = "infra/pruebas/Dockerfile", I = ".dockerignore", H = ".claude/hooks/session-start.sh";
  const lee = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "");
  const pnpm = JSON.parse(lee(P) || "{}").pnpm ?? {}, parches = Object.entries(pnpm.patchedDependencies ?? {}).filter(([k]) => /^next(@|$)/.test(k));
  const [clave, archivo] = parches[0] ?? [];
  if (parches.length !== 1 || !/^next@\d+\.\d+\.\d+$/.test(clave) || archivo !== `patches/${clave}.patch`)
    return falla(G, P, 0, "patchedDependencies declara un solo parche de next, con su versión exacta (next@X.Y.Z → patches/next@X.Y.Z.patch)");
  const v = clave.slice(5);
  // (1) Nada deja seguir a pnpm con un parche que no se aplicó.
  if (/allowUnusedPatches|allowNonAppliedPatches|ignorePatchFailures|allow-unused-patches|allow-non-applied-patches|ignore-patch-failures/.test(lee(P) + lee("pnpm-workspace.yaml") + lee(".npmrc")))
    falla(G, P, 0, "pnpm falla si un parche no se aplica: sin allowUnusedPatches, allowNonAppliedPatches ni ignorePatchFailures");
  const l = lee(L), hash = (new RegExp(`^patchedDependencies:\\n(?:  .*\\n)*?  next@${v.replace(/\./g, "\\.")}:\\n    hash: ([0-9a-f]{64})\\n    path: ${archivo.replace(/[.]/g, "\\.")}\\n`, "m").exec(l) ?? [])[1];
  if (!hash) falla(G, L, 0, `el lockfile lleva el parche de next@${v} (patchedDependencies con su hash)`);
  const usos = [...l.matchAll(/^ +(?:version: |')?(?:next@)?(\d+\.\d+\.\d+)\(([^\n]*react-dom@[^\n]*)$/gm)].filter((m) => /next@|version: /.test(m[0]) && (m[0].includes("next@") || m[1] === v));
  if (!usos.length || usos.some((m) => m[1] !== v || !m[2].startsWith(`patch_hash=${hash})`))) falla(G, L, 0, `todo next del lockfile es el ${v} con su parche (patch_hash)`);
  // (2) El arreglo, en los cuatro archivos.
  const ARREGLO = (x) => `resetHooksOnUnwind(${x});var fiber = ${x};fiber === hydrationParentFiber &&(isHydrating? (popToNextHostParent(fiber),5 === fiber.tag &&null != fiber.stateNode &&(nextHydratableInstance = fiber.stateNode)): (popToNextHostParent(fiber), (isHydrating = !0)));default:`;
  const llano = (t) => t.replace(/\/\*[^*]*\*\//g, "").split("\n").map((x) => x.trim()).join("");
  const F = ["react-dom", "react-dom-experimental"].flatMap((d) => [[`dist/compiled/${d}/cjs/react-dom-client.production.js`, "next"], [`dist/compiled/${d}/cjs/react-dom-client.development.js`, "unitOfWork"]]);
  const trozos = lee(archivo).split(/^diff --git /m);
  for (const [f, x] of F) {
    const tr = trozos.find((q) => q.startsWith(`a/${f} b/${f}\n`)) ?? "";
    const queda = llano(tr.split("\n").filter((q) => /^[+ ]/.test(q) && !q.startsWith("+++")).map((q) => q.slice(1)).join("\n"));
    if (!queda.includes(ARREGLO(x))) falla(G, archivo, 0, `el parche no trae el arreglo de React 19.3 en ${f}`);
  }
  // (3) La imagen y el arranque de la sesión.
  const d = lee(D), iC = d.search(/^COPY patches patches\/$/m), iI = d.indexOf("pnpm install --frozen-lockfile");
  if (iC < 0 || iI < 0 || iC > iI) falla(G, D, 0, "la imagen copia patches/ antes de instalar (sin él, el servidor no puede construir)");
  if (!/^!patches$/m.test(lee(I))) falla(G, I, 0, "el .dockerignore deja entrar patches");
  if (!/^manifiestos=\([^)]*patches\/\*\.patch[^)]*\)/m.test(lee(H))) falla(G, H, 0, "el arranque de la sesión reinstala si cambia un parche (patches/*.patch en su huella)");
  // (4) Lo instalado es lo que se compila. Sin instalar (una copia sin node_modules) no hay nada que mirar.
  const N = "apps/web/node_modules/next/";
  if (existsSync(`${N}package.json`)) {
    if (JSON.parse(lee(`${N}package.json`)).version !== v) falla(G, P, 0, `el next instalado no es el ${v}: corre pnpm install`);
    for (const [f, x] of F) if (!llano(lee(N + f)).includes(ARREGLO(x))) falla(G, P, 0, `el next instalado no trae el arreglo en ${f}: corre pnpm install`);
  }
}
