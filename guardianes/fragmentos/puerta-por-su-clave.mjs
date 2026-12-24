// 23 dic (EVT-12) · Guardián puertaPorSuClave: una puerta es UNA en los dos idiomas. El fallo real: el teléfono mandaba el texto del idioma, la base contaba por ese texto y con «Principal»
// llena el portero en inglés seguía dejando entrar por «Main».
//   (1) las puertas sugeridas llevan su clave y la base (puerta_clave, la última) da la misma a los dos textos de cada una;
//   (2) la base guarda la clave la mande quien la mande: los dos triggers (sesión y aforo), y las correcciones buscan el contador por ella;
//   (3) en la app, lo que se abre, se guarda o se filtra por puerta pasa por puertaClave (o puerta_clave en SQL): ninguna cuenta por el texto de la pantalla.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesPuertaPorSuClave.cjs. Lo que pasa de verdad: pruebas/e2e/evt-equipo-dinero.cjs (1).
const G = "puertaPorSuClave";
export const NOMBRE = G;
const C = "apps/web/lib/puerta-comun.ts", M = "packages/db/migrations/0817_puerta_una_sola_clave.sql";
export function puertaPorSuClave({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [C, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la clave de las puertas");
  const ultima = (n) => { const re = new RegExp(`create or replace function ${n}\\(`), f = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && re.test(readFileSync(x, "utf8"))).sort().at(-1) ?? M;
    const q = readFileSync(f, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " "), i = q.indexOf(`create or replace function ${n}(`); return [f, i < 0 ? "" : q.slice(i, q.indexOf("$$;", i) < 0 ? undefined : q.indexOf("$$;", q.indexOf("$$", i) + 2))]; };
  // (1)
  const t = sinComent(C), P = [...t.matchAll(/\{ id: "([^"]+)", l: \{ es: "([^"]+)", en: "([^"]+)" \} \}/g)], [fk, k] = ultima("puerta_clave");
  if (P.length < 4) falla(G, C, 0, "cada puerta sugerida lleva su clave (id), aparte del texto");
  for (const [, id, es, en] of P) for (const x of [es, en]) if (!k.includes(`when '${x.toLowerCase()}' then '${id}'`)) falla(G, fk, 0, `puerta_clave no da la clave de «${x}» («${id}»): la base y la app contarían dos puertas`);
  // (2)
  const sql = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && x >= M && existsSync(x)).map((f) => readFileSync(f, "utf8").replace(/--[^\n]*/g, "")).join("\n");
  const vivo = (x, y) => { const c = sql.lastIndexOf(`create trigger ${x} ${y}`), d = sql.lastIndexOf(`drop trigger if exists ${x} `); return c >= 0 && c > d && !new RegExp(`disable trigger ${x}\\b`).test(sql); };
  if (!vivo("door_sessions_a_clave", "before insert on door_sessions") || !/new\.door_name := puerta_clave\(new\.door_name\)/.test(ultima("door_sessions_clave")[1])) falla(G, M, 0, "la base guarda la sesión de la puerta con su clave, la mande quien la mande");
  if (!vivo("events_a_caps_clave", "before insert or update of door_caps on events") || !/new\.door_caps := puerta_caps_clave\(new\.door_caps\)/.test(ultima("events_caps_clave")[1])) falla(G, M, 0, "la base guarda el aforo por puerta con su clave");
  const [fx, fixes] = ultima("ticket_scan_fixes_despues");
  if ((fixes.match(/door_name = puerta_clave\(sc\.door_name\)/g) ?? []).length < 2) falla(G, fx, 0, "la corrección de un escaneo viejo mueve el contador de su puerta, por la clave");
  // (3)
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && existsSync(x))) {
    const s = readFileSync(f, "utf8");
    if (!/puerta|door_/i.test(s)) continue;
    const z = sinComent(f);
    if (/(?<!puerta_clave\([a-z]\.)\bdoor_name\s*=\s*(\$\d|\$\{)/.test(z.replace(/set door_name/g, ""))) falla(G, f, 0, "una puerta se busca por su clave (puerta_clave), nunca por el texto guardado");
    for (const m of z.matchAll(/\bpuertaAbrir\(\s*[^,()]+,\s*([^,]+),/g)) if (!/^(puertaClave\(|String\(|[a-zA-Z]+: )/.test(m[1])) falla(G, f, 0, "la pantalla abre la puerta por su clave (puertaClave), no por el texto del idioma");
    if (/insert into door_sessions/.test(z) && !/const p = puertaClave\(nombrePuerta\)/.test(z)) falla(G, f, 0, "abrirPuerta guarda la clave de la puerta");
    if (/door_caps = /.test(z) && !/puertaClave\(r\.cap\.puerta\)/.test(z)) falla(G, f, 0, "el aforo de una puerta se guarda por su clave");
  }
}
