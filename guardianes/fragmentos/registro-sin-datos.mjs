// 23 dic · Seguridad · S-75 · Guardián registroSinDatos (datos personales): lo que nginx deja escrito, en el sandbox y en producción.
//   (1) los formatos: ninguno usa una variable con lo que va detrás del «?» ni el código de un enlace; la ruta y el referer salen de sus dos mapas;
//   (2) cada server dice su registro (con uno de esos formatos, o apagado) y su registro de errores en «emerg»: nada hereda los formatos de fábrica;
//   (3) la prueba con un nginx de verdad está y corre con las demás de infraestructura.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesRegistroSinDatos.cjs. Prueba: pruebas/infra/registro-nginx.test.sh.
const G = "registroSinDatos";
export const NOMBRE = G;
const ENLACES = "envio|e|eventos/+recibir|eventos/+orden|cuenta/+boletos|admin/+eventos/+boleto|compa/+e|beta/+apk|sala|api/+sala|api/+pases/+apple|api/+pases/+v1/+devices";
const RARA = String.raw`(?:%(?:2[5def]|[3-7][0-9a-f])|\x5c|/\.\.?(?:[/?#]|$))`;
const MAPAS = [
  `map $request_uri $tolatino_ruta { "~*^[^?#]*${RARA}" "/-"; "~*^/+teselas/" "/teselas/-"; "~*^(?<tl_enlace>/+(?:${ENLACES})/+)[^/?#]" "$tl_enlace-"; "~^(?<tl_ruta>[^?#]*)" $tl_ruta; }`,
  `map $http_referer $tolatino_viene { "~*^[^?#]*${RARA}" "-"; "~*^(?<tl_venlace>https?://[^/?#]+/+(?:${ENLACES})/+)[^/?#]" "$tl_venlace-"; "~^(?<tl_viene>[^?#]*)" $tl_viene; }`,
];
const PUEDE = new Set(["remote_addr", "remote_user", "time_local", "request_method", "tolatino_ruta", "server_protocol", "status", "body_bytes_sent", "tolatino_viene", "http_user_agent", "request_time", "upstream_addr", "upstream_status", "msec"]);

export function registroSinDatos({ readFileSync, existsSync, archivos, falla }) {
  const C = ["infra/pruebas/nginx-pruebas.conf", "infra/produccion/nginx-produccion.conf"], T = "pruebas/infra/registro-nginx.test.sh", K = "pruebas/infra/correr.sh";
  for (const f of [...C, T, K]) if (!existsSync(f)) return falla(G, f, 0, "falta");
  // Cualquier otra configuración de nginx que aparezca en infra/ entra sola.
  for (const f of new Set([...C, ...archivos.filter((x) => /^infra\/.*\.conf$/.test(x) && existsSync(x) && /^\s*server\s*\{/m.test(readFileSync(x, "utf8")))])) {
    const t = readFileSync(f, "utf8").replace(/(^|\s)#.*$/gm, "$1"), una = t.replace(/\s+/g, " ");
    for (const m of MAPAS) if (!una.includes(m)) falla(G, f, 0, `falta o cambió el mapa ${m.split(" ").slice(1, 3).join(" → ")} (la ruta y el referer, sin lo que va detrás del «?» ni el código de un enlace)`);
    // (1) Los formatos.
    const formatos = new Set();
    for (const m of una.matchAll(/\blog_format (\S+) ([^;]*);/g)) {
      formatos.add(m[1]);
      for (const v of m[2].matchAll(/\$\{?(\w+)/g)) if (!PUEDE.has(v[1])) falla(G, f, 0, `el formato ${m[1]} escribe $${v[1]}: solo lo de la lista del guardián`);
    }
    // (2) Cada server, con lo que tiene directamente y en sus ubicaciones.
    let n = 0;
    for (const m of t.matchAll(/^server\s*\{/gm)) {
      n++;
      let j = m.index + m[0].length, d = 1, propio = "";
      const linea = t.slice(0, m.index).split("\n").length;
      for (; d > 0 && j < t.length; j++) { const c = t[j]; if (c === "{") d++; else if (c === "}") d--; if (d === 1) propio += c; }
      if (!/\baccess_log\s/.test(propio)) falla(G, f, linea, "un server sin su registro: hereda el formato de fábrica");
      if (!/\berror_log\s+\S+\s+emerg\s*;/.test(propio)) falla(G, f, linea, "un server sin su registro de errores en «emerg»");
    }
    if (!n || (t.match(/\bserver\s*\{/g) ?? []).length !== n) falla(G, f, 0, "no reconozco los server de esta configuración");
    for (const m of una.matchAll(/\baccess_log ([^;]*);/g)) {
      const x = m[1].trim();
      if (x !== "off" && !formatos.has(x.split(" ")[1])) falla(G, f, 0, `access_log ${x}: con un formato de este archivo, u off`);
    }
    for (const m of una.matchAll(/\berror_log ([^;]*);/g)) if (!/ emerg$/.test(m[1].trim())) falla(G, f, 0, `error_log ${m[1].trim()}: solo «emerg»`);
  }
  // (3) La prueba.
  if (!/bash pruebas\/infra\/registro-nginx\.test\.sh \|\| mal=1/.test(readFileSync(K, "utf8"))) falla(G, K, 0, "la prueba del registro no corre con las de infraestructura");
  const p = readFileSync(T, "utf8");
  if (!C.every((x) => p.includes(x)) || !p.includes('ok "la marca no está en ningún registro" "$(marcas)" 0') || !p.includes('armar "$c" control && peticiones')) falla(G, T, 0, "la prueba mira los dos entornos, con su control");
}
