// 22 dic · Guardián puertosLibres: una prueba de infraestructura no toma un puerto al azar sin mirar si está ocupado (salía roja en el CI sin que nada
// fallara). Los pide a pruebas/infra/puertos-libres.sh, que los recibe del sistema. Al revés: pruebas/alreves/alrevesPuertosLibres.cjs.
const G = "puertosLibres";
export const NOMBRE = G;
export function puertosLibres({ readFileSync, readdirSync, existsSync, falla }) {
  const D = "pruebas/infra", P = `${D}/puertos-libres.sh`;
  if (!existsSync(P) || !/x\.bind\(\("0\.0\.0\.0", 0\)\)/.test(readFileSync(P, "utf8"))) falla(G, P, 0, "los puertos libres los da el sistema (bind al puerto 0)");
  for (const f of readdirSync(D).filter((x) => x.endsWith(".sh"))) readFileSync(`${D}/${f}`, "utf8").split("\n").forEach((l, i) => {
    if (!/^\s*#/.test(l) && /\bP[A-Z]?=\$\(\([^)]*RANDOM/.test(l)) falla(G, `${D}/${f}`, i + 1, "puerto al azar sin mirar si está libre: usa puertos_libres (pruebas/infra/puertos-libres.sh)");
  });
}
