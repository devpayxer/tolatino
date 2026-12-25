// 23 dic · Seguridad · S-75 · Guardián registroSinDatos (datos personales): lo que nginx deja escrito, en el sandbox y en producción.
//   (1) los formatos: ninguno usa una variable con lo que va detrás del «?» ni el código de un enlace; la ruta y el referer salen de sus dos mapas;
//   (2) cada server dice su registro (con uno de esos formatos, o apagado) y su registro de errores en «emerg»: nada hereda los formatos de fábrica;
//       Las rutas con código son las de apps/web/lib/errores/rutas-con-codigo.ts, la lista única: la misma en los dos nginx y en los errores de la app;
//       También los nginx provisionales que escriben los guiones de infra/: sin registro de acceso;
//   (3) la prueba con un nginx de verdad está y corre con las demás de infraestructura;
//   (4) 24 dic · Postgres: cada sitio donde arranca la base lleva la misma lista (POSTGRES), sin la fila, la consulta ni sus parámetros, y nada la cambia;
//   (5) 24 dic · lo que psql dice en un despliegue (va a su registro y a /estado/): en «terse», y migrar.sh, que pide el código, sin el detalle.
//   (6) 24 dic · la app: cada pool atiende sus cortes (lib/db.ts › atenderCortes), y cada conexión suelta (LISTEN) el suyo antes de conectar, con el código del error y nada más.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesRegistroSinDatos.cjs. Prueba: pruebas/infra/registro-nginx.test.sh.
const G = "registroSinDatos";
export const NOMBRE = G;
const LISTA = "apps/web/lib/errores/rutas-con-codigo.ts";
const RARA = String.raw`(?:%(?:2[5def]|[3-7][0-9a-f])|\x5c|/\.\.?(?:[/?#]|$))`;
const mapas = (ENLACES) => [
  `map $request_uri $tolatino_ruta { "~*^[^?#]*${RARA}" "/-"; "~*^/+teselas/" "/teselas/-"; "~*^(?<tl_enlace>/+(?:${ENLACES})/+)[^/?#]" "$tl_enlace-"; "~^(?<tl_ruta>[^?#]*)" $tl_ruta; }`,
  `map $http_referer $tolatino_viene { "~*^[^?#]*${RARA}" "-"; "~*^(?<tl_venlace>https?://[^/?#]+/+(?:${ENLACES})/+)[^/?#]" "$tl_venlace-"; "~^(?<tl_viene>[^?#]*)" $tl_viene; }`,
];
const POSTGRES = ["log_error_verbosity=terse", "log_min_error_statement=panic", "log_statement=none", "log_min_duration_statement=-1", "log_min_duration_sample=-1", "log_transaction_sample_rate=0",
  "log_parameter_max_length=0", "log_parameter_max_length_on_error=0", "log_line_prefix=%m [%p] %u@%d %e "];
const BASES = ["infra/pruebas/docker-compose.yml", "infra/produccion/compose-base.yml", "infra/produccion/compose-replica.yml", "infra/comun/respaldos/restaurar-prueba.sh", "pruebas/servir/base.sh", ".github/workflows/carga.yml"];
const PUEDE = new Set(["remote_addr", "remote_user", "time_local", "request_method", "tolatino_ruta", "server_protocol", "status", "body_bytes_sent", "tolatino_viene", "http_user_agent", "request_time", "upstream_addr", "upstream_status", "msec"]);

export function registroSinDatos({ readFileSync, existsSync, archivos, falla }) {
  const C = ["infra/pruebas/nginx-pruebas.conf", "infra/produccion/nginx-produccion.conf"], T = "pruebas/infra/registro-nginx.test.sh", K = "pruebas/infra/correr.sh";
  for (const f of [...C, T, K, LISTA]) if (!existsSync(f)) return falla(G, f, 0, "falta");
  // La lista única, tal como la escribe la app; en nginx cada «/» admite varias.
  const lista = [...(/RUTAS_CON_CODIGO = \[([^\]]*)\] as const;/.exec(readFileSync(LISTA, "utf8"))?.[1] ?? "").matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  if (lista.length < 10 || lista.some((r) => !/^[a-z0-9]+(?:\/[a-z0-9]+)*$/.test(r))) return falla(G, LISTA, 0, "no reconozco la lista de rutas con código (en minúsculas, sin «/» a los lados)");
  const MAPAS = mapas(lista.map((r) => r.replaceAll("/", "/+")).join("|"));
  // Cualquier otra configuración de nginx que aparezca en infra/ entra sola.
  for (const f of new Set([...C, ...archivos.filter((x) => /^infra\/.*\.conf$/.test(x) && existsSync(x) && /^\s*server\s*\{/m.test(readFileSync(x, "utf8")))])) {
    const t = readFileSync(f, "utf8").replace(/(^|\s)#.*$/gm, "$1"), una = t.replace(/\s+/g, " ");
    for (const m of MAPAS) if (!una.includes(m)) falla(G, f, 0, `falta o cambió el mapa ${m.split(" ").slice(1, 3).join(" → ")} (la ruta y el referer, sin lo que va detrás del «?» ni el código de un enlace; las rutas, las de ${LISTA})`);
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
  // Los que escribe un guion (el provisional de /estado/, el de una máquina que se reconstruye).
  let guiones = 0;
  for (const f of archivos.filter((x) => /^infra\/.*\.sh$/.test(x) && existsSync(x))) {
    const t = readFileSync(f, "utf8").replace(/^\s*#.*$/gm, "").replace(/\\n/g, "\n");
    for (const m of t.matchAll(/\bserver\s*\{([\s\S]*?)(?:\n\}|$)/g)) {
      guiones++;
      if (!/^\s*access_log off;$/m.test(m[1]) || !/^\s*error_log \S+ emerg;$/m.test(m[1]) || (m[1].match(/access_log/g) ?? []).length !== 1) falla(G, f, t.slice(0, m.index).split("\n").length, "un nginx provisional registra peticiones: access_log off y error_log en «emerg»");
    }
  }
  // Y los que levanta un compose: cada servicio con la imagen de nginx escribe su server así.
  let servicios = 0;
  for (const f of archivos.filter((x) => /^infra\/.*\.yml$/.test(x) && existsSync(x)))
    for (const b of readFileSync(f, "utf8").replace(/^\s*#.*$/gm, "").split(/\n(?=  [a-z][\w-]*:\s*\n)/)) {
      if (!/\n\s+image: nginx[:@]/.test(b)) continue;
      servicios++;
      if (!/\bserver \{ listen [^{}]*?access_log off; error_log \S+ emerg; /.test(b) || (b.match(/access_log/g) ?? []).length !== 1) falla(G, f, 0, `el nginx de «${b.trim().split(":")[0]}» registra peticiones: access_log off y error_log en «emerg»`);
    }
  if (servicios < 3) falla(G, "infra/produccion/compose-base.yml", 0, "no reconozco los nginx de los compose");
  if (guiones < 2) falla(G, "infra/produccion/nginx-sitio.sh", 0, "no reconozco los nginx provisionales de infra/");
  // (3) La prueba.
  if (!/bash pruebas\/infra\/registro-nginx\.test\.sh \|\| mal=1/.test(readFileSync(K, "utf8"))) falla(G, K, 0, "la prueba del registro no corre con las de infraestructura");
  const p = readFileSync(T, "utf8");
  if (!C.every((x) => p.includes(x)) || !p.includes('ok "la marca no está en ningún registro" "$(marcas)" 0') || !p.includes('armar "$c" control && peticiones')) falla(G, T, 0, "la prueba mira los dos entornos, con su control");
  // (4) Postgres.
  const TP = "pruebas/infra/registro-postgres.test.sh";
  for (const f of BASES) {
    if (!existsSync(f)) { falla(G, f, 0, "falta"); continue; }
    const s = readFileSync(f, "utf8").replace(/^\s*#.*$/gm, ""), hay = [...s.matchAll(/(?:- -c\n\s*- |-c )(?:(["'])(log_\w+=.*?)\1|(log_\w+=\S+))/g)].map((m) => m[2] ?? m[3]);
    for (const p of POSTGRES) if (hay.filter((x) => x === p).length !== 1) falla(G, f, 0, `Postgres arranca sin ${p.trim()}: su registro guardaría la fila o la consulta (o perdería el código del error)`);
    for (const x of hay) if (!POSTGRES.includes(x)) falla(G, f, 0, `Postgres arranca con ${x}: solo lo de la lista del guardián`);
  }
  for (const f of archivos.filter((x) => /^(infra|packages\/db)\/.*\.(sh|sql|yml|conf)$/.test(x) && existsSync(x))) {
    const s = readFileSync(f, "utf8").replace(/^\s*(?:#|--).*$/gm, "");
    const m = /alter\s+(?:system|database\s+\S+|role\s+\S+(?:\s+in\s+database\s+\S+)?|user\s+\S+)\s+(?:set|reset)\s+(?:log_\w+|all\b)|\bauto_explain\b/i.exec(s);
    if (m) falla(G, f, s.slice(0, m.index).split("\n").length, "cambia el registro de Postgres para una base o un rol: la lista es la de cada arranque");
    if (/image: (?:postgis\/postgis|tolatino\/base)/.test(s) && !BASES.includes(f)) falla(G, f, 0, "otro sitio donde arranca la base: con la lista de su registro (y en BASES de este guardián)");
  }
  if (!/bash pruebas\/infra\/registro-postgres\.test\.sh \|\| mal=1/.test(readFileSync(K, "utf8"))) falla(G, K, 0, "la prueba del registro de Postgres no corre con las de infraestructura");
  const tp = existsSync(TP) ? readFileSync(TP, "utf8") : "";
  if (!BASES.every((x) => tp.includes(x)) || !tp.includes('ok "la marca no está en el registro" "$(grep -c "$M" "$T/registro")" 0') || !tp.includes("arrancar log_min_duration_statement=100 && errores") || !tp.includes("quien se conecta recibe lo de siempre")) falla(G, TP, 0, "la prueba del registro de Postgres mira los seis sitios, lo que recibe la app y su control");
  // (5) psql en los despliegues.
  const MG = "packages/db/migrar.sh", TM = "pruebas/infra/migrar.test.sh";
  for (const f of archivos.filter((x) => /^(infra|packages\/db)\/.*\.sh$/.test(x) && existsSync(x)))
    readFileSync(f, "utf8").split("\n").forEach((l, i) => {
      if (/^\s*#/.test(l)) return;
      if ((l.match(/ON_ERROR_STOP=1/g) ?? []).length !== (l.match(/ON_ERROR_STOP=1 -v VERBOSITY=terse/g) ?? []).length) falla(G, f, i + 1, "psql sin «-v VERBOSITY=terse»: un error dejaría la fila en el registro del despliegue");
      if (/VERBOSITY[= ]'?(?:verbose|default)/.test(l) && !(f === MG && l.includes('-f - 2>"$todo" || rc=$?'))) falla(G, f, i + 1, "psql con el error completo: solo migrar.sh, que lo pasa por sin_detalle");
    });
  const mg = readFileSync(MG, "utf8");
  if (!mg.includes(`awk '/^psql:<stdin>:[0-9]+: / || /^(SCHEMA|TABLE|COLUMN|DATATYPE|CONSTRAINT) NAME:  / { fuera = 0 }
       /^(DETAIL|HINT|QUERY|CONTEXT|LOCATION):  / || /^LINE [0-9]+: / { fuera = 1 }
       !fuera'`) || !mg.includes('|| rc=$?\n      sin_detalle < "$todo" > "$err" || true; : > "$todo"\n') || (mg.match(/"\$todo"/g) ?? []).length !== 5) falla(G, MG, 0, "migrar.sh pasa el error por sin_detalle antes de enseñarlo o de sacar su motivo");
  const tm = readFileSync(TM, "utf8");
  for (const x of ['ok "clave repetida: sin la fila" "$(sin)" "3:0:0"', "con un salto de línea en la fila", "una consulta armada dentro de un do", "una semilla que falla, igual", "y el refresco del final"]) if (!tm.includes(x)) falla(G, TM, 0, `la prueba de migrar.sh perdió «${x}»`);
  // (6) Los pools de la app.
  const DB = "apps/web/lib/db.ts";
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && existsSync(x))) {
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/\bnew (?:pg\.)?(?:Pool|Client)\(/g)) if (m[0].includes("Client") ? !/\.on\("error", /.test(s.slice(m.index).split(/\.connect\(\)/)[0]) : !s.slice(0, m.index).endsWith("atenderCortes(")) falla(G, f, s.slice(0, m.index).split("\n").length, "una conexión a la base sin atenderCortes (lib/db.ts): un reinicio de la base suelta un error sin tratar, entero, en el registro");
  }
  if (!/p\.on\("connect", \(c\) => \{ c\.on\("error", \(\) => \{[^}]*\}\); \}\);\n  p\.on\("error", \(e\) => \{ console\.warn\(`base: se cortó una conexión \(\$\{\(e as \{ code\?: string \}\)\.code \?\? "sin código"\}\);[^$`]*`\); \}\);/.test(readFileSync(DB, "utf8"))) falla(G, DB, 0, "atenderCortes atiende el pool y cada conexión, y anota solo el código");
}
