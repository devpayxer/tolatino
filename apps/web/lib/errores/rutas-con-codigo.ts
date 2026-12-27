/* Seguridad · S-75 · La lista única de las rutas que llevan un código detrás: lo que va después de ellas no se guarda en ningún registro. La usan la familia de
   una ruta (tapar.ts y lib/nativo/reporte.ts), el texto de los errores (tapar.ts) y los dos nginx, que la repiten en sus map: su guardián (registroSinDatos, que sube con ellos) los
   compara con esta. Sin «/» al principio ni al final; en minúsculas. */
export const RUTAS_CON_CODIGO = [
  "envio",
  "e",
  "eventos/recibir",
  "eventos/orden",
  "cuenta/boletos",
  "admin/eventos/boleto",
  "compa/e",
  "beta/apk",
  "sala",
  "api/sala",
  "api/pases/apple",
  "api/pases/v1/devices",
  "api/pases/v1/passes",
  "venta/p",
] as const;
const PARTIDAS = RUTAS_CON_CODIGO.map((r) => r.split("/"));

/* Los tramos de una ruta (sin «?» ni «#», sin vacíos, con «.» y «..» resueltos y lo codificado ya leído) y desde cuál son un código. null si no se puede leer. */
export function tramos(ruta: string): { t: string[]; codigo: number } | null {
  let p = ruta.split(/[?#]/)[0]!;
  for (let i = 0; i < 3 && p.includes("%"); i++) { try { p = decodeURIComponent(p).split(/[?#]/)[0]!; } catch { return null; } }
  const t: string[] = [];
  for (const s of p.split(/[/\\]+/)) { if (s === "..") t.pop(); else if (s && s !== ".") t.push(s); }
  const r = PARTIDAS.find((x) => t.length > x.length && x.every((y, i) => t[i]!.toLowerCase() === y));
  return { t, codigo: r ? r.length : t.length };
}

/* La ruta con cada tramo que «tapa» diga, y todos los que van detrás de una ruta con código, como «:n». */
export function rutaTapada(ruta: string, tapa: (s: string) => boolean): string {
  const x = tramos(ruta);
  return x ? `/${x.t.map((s, i) => (i >= x.codigo || tapa(s) ? ":n" : s)).join("/")}` : "/:n";
}
