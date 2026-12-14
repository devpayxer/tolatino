// 14 dic · Guardián vigiaPorOidc: el sandbox solo atiende la web que llega de Cloudflare y la vigilancia del CI entra por su identidad de GitHub.
//   Seguridad · S-13: nginx del sandbox filtra por el par REAL de la conexión ($realip_remote_addr) con los rangos de infra/comun/cloudflare-rangos.txt
//     (el mapa lo escribe deploy.sh y existe siempre: filtro_origen), y docker no publica nada fuera de 127.0.0.1.
//   Seguridad · S-12: un flujo de .github/workflows solo pide al sandbox rutas públicas (infra/pruebas/access-publicas.json) o la vigía (/api/vigia),
//     con su token OIDC; la vigía (verificarVigia + autenticarVigia) exige su audiencia propia, el repo, las ramas, el evento, el flujo y el jti de un uso.
//     Mirar solo el código de la puerta (curl -o /dev/null con %{http_code}, sin galletas ni cabeceras) no lee nada y se permite.
// Lo integra guardianes/run.mjs por ORDEN_FRAGMENTOS. Al revés: pruebas/alreves/alrevesVigia.cjs.
const G = "vigiaPorOidc";
export const NOMBRE = G;
const NG = "infra/pruebas/nginx-pruebas.conf", DE = "infra/pruebas/deploy.sh", DC = "infra/pruebas/docker-compose.yml", PUB = "infra/pruebas/access-publicas.json";
const O = "apps/web/lib/tiendas/oidc.ts", T = "apps/web/lib/tiendas/tuberia.ts", MG = "packages/db/migrations/0465_vigia_oidc.sql", WF = ".github/workflows";
const RV = "apps/web/app/api/vigia";
const sinAlmohadilla = (t) => t.split("\n").filter((l) => !/^\s*#/.test(l)).map((l) => l.replace(/\s#\s.*$/, "")).join("\n");
// El cuerpo de una función de primer nivel: desde «function NOMBRE(» hasta la primera llave de cierre en la columna 0.
const cuerpo = (t, fn) => { const i = t.indexOf(`function ${fn}(`); if (i < 0) return ""; const j = t.indexOf("\n}\n", i); return j < 0 ? t.slice(i) : t.slice(i, j + 3); };
const VIGIA = "/api/vigia/";

export function vigiaPorOidc({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  for (const f of [NG, DE, DC, PUB, O, T, MG]) if (!existsSync(f)) { falla(G, f, 0, "falta el archivo"); return; }

  // ── S-13 · el filtro de origen ──
  const ng = sinAlmohadilla(readFileSync(NG, "utf8"));
  const srv = ng.slice(ng.indexOf("server {"));
  if (!/^include \/etc\/nginx\/tolatino-cloudflare\.conf;$/m.test(ng.slice(0, ng.indexOf("server {"))))
    falla(G, NG, 0, "Seguridad · S-13: el sitio incluye el mapa del filtro de origen (tolatino-cloudflare.conf) antes del server");
  const filtro = /\n    if \(\$tolatino_desde_cf = 0\) \{ return (444|403); \}\n/.exec(srv);
  if (!filtro || srv.indexOf(filtro[0]) > srv.indexOf("\n    location ")) falla(G, NG, 0, "Seguridad · S-13: el server cierra (444/403) lo que no llega de Cloudflare, antes de cualquier location");
  if (/\$tolatino_desde_cf\s*=\s*1|\$http_cf_connecting_ip|set \$tolatino_desde_cf/.test(ng)) falla(G, NG, 0, "Seguridad · S-13: el filtro no se cambia dentro del sitio ni mira la cabecera CF-Connecting-IP");
  const de = readFileSync(DE, "utf8"), deS = sinAlmohadilla(de);
  if (!deS.includes(`printf 'geo $realip_remote_addr $tolatino_desde_cf {\\n    default 0;\\n    127.0.0.1/32 1;\\n    ::1/128 1;\\n'`)
    || !deS.includes(`grep -E '^[0-9a-f:.]+/[0-9]+$' "$REPO/infra/comun/cloudflare-rangos.txt" | sed 's/^/    /; s/$/ 1;/' && echo "}"; }`))
    falla(G, DE, 0, "Seguridad · S-13: deploy.sh escribe el mapa sobre $realip_remote_addr (el par real), cerrado por omisión, con los rangos de cloudflare-rangos.txt y solo la propia máquina");
  if (/geo \$(remote_addr|http_|binary_remote_addr)/.test(deS) || /geo \$realip_remote_addr \$tolatino_desde_cf \{\\n    default 1;\\n    [0-9]/.test(deS))
    falla(G, DE, 0, "Seguridad · S-13: el mapa mira el par real de la conexión, no la dirección que diga una cabecera");
  const fo2 = deS.slice(deS.indexOf("filtro_origen() {"), deS.indexOf("\n}\n", deS.indexOf("filtro_origen() {")) + 3);
  const iFo = deS.indexOf("\nfiltro_origen || aviso "), iOr = deS.indexOf("\norigen_https || aviso "), iT = deS.indexOf("\nif nginx -t; then\n");
  if (!fo2.includes("if nginx -t >/dev/null 2>&1; then") || !fo2.includes("> \"$e\"") || !/aviso "Seguridad · S-13: el filtro de origen quedó ABIERTO/.test(fo2) || !fo2.includes("mv -f \"$f.cerrado\" \"$f\"")
    || iFo < 0 || iOr < 0 || iT < 0 || !(iOr < iFo && iFo < iT))
    falla(G, DE, 0, "Seguridad · S-13: filtro_origen corre después de origen_https y antes del «nginx -t», prueba el mapa con «nginx -t», lo deja escrito en /estado/ y, si queda abierto, avisa");
  for (const [i, l] of readFileSync(DC, "utf8").split("\n").entries()) {
    const m = /^\s*-\s*"?([^"\s]+)"?\s*$/.exec(l);
    if (m && /^\d|^\$\{/.test(m[1]) && /:\d+(\/\w+)?$/.test(m[1]) && !/^127\.0\.0\.1:\d+:\d+$/.test(m[1])) falla(G, DC, i + 1, `Seguridad · S-13: docker publica «${m[1]}» fuera de 127.0.0.1 (solo nginx escucha hacia fuera)`);
  }

  // ── S-12 · los flujos solo piden al sandbox rutas públicas o la vigía ──
  let publicas = [];
  try { publicas = JSON.parse(readFileSync(PUB, "utf8")).publicas; } catch { falla(G, PUB, 0, "Seguridad · S-12: la lista de rutas públicas del sandbox no se lee"); }
  if (!Array.isArray(publicas) || !publicas.includes(VIGIA + "*")) falla(G, PUB, 0, "Seguridad · S-12: la lista de rutas públicas incluye la vigía");
  const esPublica = (p) => (publicas ?? []).some((x) => (x.endsWith("*") ? p.startsWith(x.slice(0, -1)) : p === x || p === x + "/"));
  for (const n of readdirSync(WF).filter((x) => /\.ya?ml$/.test(x)).sort()) {
    const f = `${WF}/${n}`, ls = readFileSync(f, "utf8").split("\n");
    let usaVigia = false;
    for (const [i, l] of ls.entries()) {
      if (/^\s*#/.test(l)) continue;
      for (const m of l.matchAll(/https:\/\/pruebas\.tolatino\.com([^\s"'`;|)\\]*)/g)) {
        const p = m[1];
        if (p.startsWith(VIGIA)) {
          usaVigia = true;
          if (!/printf 'Authorization: Bearer %s\\n' "\$T" \| curl [^\n]*-H @-/.test(l)) falla(G, f, i + 1, "Seguridad · S-12: la vigía se llama con el token OIDC por la entrada de curl (printf … | curl -H @-)");
          continue;
        }
        if (p && !p.includes("$") && esPublica(p)) continue;
        const soloPuerta = /-o \/dev\/null/.test(l) && /%\{http_code\}/.test(l) && !/\s(-b|--cookie|-H|--header|-L|--location|-d|--data[\w-]*|-F|-u)\s/.test(l);
        if (soloPuerta) continue;
        falla(G, f, i + 1, `Seguridad · S-12: el flujo pide al sandbox «${p || "(la raíz o una ruta armada)"}», que no es pública: va por ${VIGIA} con el token OIDC`);
      }
    }
    if (usaVigia) {
      const y = ls.join("\n");
      if (!/\n\s+id-token: write\n/.test(y) || !/&audience=tolatino-vigia"/.test(y) || !/echo "::add-mask::\$T"/.test(y))
        falla(G, f, 0, "Seguridad · S-12: el flujo de la vigía pide su token (id-token: write, audience=tolatino-vigia) y lo enmascara");
    }
  }

  // ── S-12 · la vigía exige su audiencia, el repo, la rama, el evento, el flujo y el jti de un uso ──
  const o = sinComent(O), v = cuerpo(o, "verificarVigia"), fg = cuerpo(o, "firmaDeGithub");
  const exigeO = [
    [o, /export const AUDIENCIA_VIGIA = "tolatino-vigia";/, "la audiencia propia tolatino-vigia"],
    [o, /export const AUDIENCIA = "tolatino-tiendas";/, "la audiencia de las tiendas, distinta"],
    [o, /export const FLUJOS_VIGIA = \{ "estado-sandbox": "\.github\/workflows\/estado-sandbox\.yml", "ayuda-ediciones": "\.github\/workflows\/ayuda-ediciones\.yml" \} as const;/, "solo los flujos estado-sandbox.yml y ayuda-ediciones.yml"],
    [o, /export const EVENTOS_VIGIA = \["schedule", "workflow_dispatch"\] as const;/, "solo schedule y workflow_dispatch"],
    [fg, /if \(h\.alg !== "RS256"\) return \{ ok: false, motivo: "alg" \};/, "alg EXACTAMENTE RS256"],
    [fg, /if \("crit" in h \|\| "jku" in h \|\| "jwk" in h \|\| "x5u" in h \|\| "x5c" in h\) return/, "sin crit ni llaves incrustadas"],
    [fg, /if \(!llave\) return \{ ok: false, motivo: "kid" \};/, "el kid tiene que estar en el JWKS"],
    [fg, /llave\.asymmetricKeyType !== "rsa" \|\| bits < 2048\) return/, "solo RSA de 2048 bits o más"],
    [fg, /!verify\("sha256", Buffer\.from\(`\$\{p\[0\]\}\.\$\{p\[1\]\}`\), llave, firma\)\) return \{ ok: false, motivo: "firma" \};/, "la firma con la llave del JWKS"],
    [v, /const f = await firmaDeGithub\(token, llaves\);\s*if \(!f\.ok\) return f;/, "primero la firma de GitHub"],
    [v, /if \(c\.iss !== EMISOR\) return/, "el emisor"],
    [v, /if \(c\.aud !== AUDIENCIA_VIGIA && !\(Array\.isArray\(c\.aud\) && c\.aud\.length === 1 && c\.aud\[0\] === AUDIENCIA_VIGIA\)\) return \{ ok: false, motivo: "aud", c \};/, "la audiencia tolatino-vigia y ninguna otra"],
    [v, /if \(ahora > exp \+ HOLGURA_S\) return \{ ok: false, motivo: "vencido", c \};/, "un token vencido no entra"],
    [v, /if \(exp - iat > VIDA_MAX_S \|\| ahora - iat > VIDA_MAX_S\) return/, "vida de una hora como mucho"],
    [v, /if \(c\.repository !== REPO\.nombre \|\| String\(c\.repository_id\) !== REPO\.id\) return/, "el repo y su id"],
    [v, /if \(c\.repository_owner !== REPO\.dueno \|\| String\(c\.repository_owner_id\) !== REPO\.duenoId\) return/, "el dueño y su id"],
    [v, /if \(c\.ref_type !== "branch" \|\| !esperado\.ramas\.includes\(c\.ref\)\) return \{ ok: false, motivo: "rama", c \};/, "la rama permitida"],
    [v, /if \(c\.sub !== `repo:\$\{REPO\.nombre\}:ref:\$\{c\.ref\}`\) return/, "el sub de esa rama"],
    [v, /if \(!\(EVENTOS_VIGIA as readonly string\[\]\)\.includes\(c\.event_name\)\) return/, "el evento"],
    [v, /c\.job_workflow_ref === `\$\{REPO\.nombre\}\/\$\{FLUJOS_VIGIA\[x\]\}@\$\{c\.ref\}` && c\.workflow_ref === `\$\{REPO\.nombre\}\/\$\{FLUJOS_VIGIA\[x\]\}@\$\{c\.ref\}`/, "el flujo de esa rama (job_workflow_ref y workflow_ref)"],
    [v, /if \(!flujo\) return \{ ok: false, motivo: "flujo", c \};/, "sin flujo permitido no entra"],
    [v, /if \(c\.runner_environment !== "github-hosted"\) return/, "un runner de GitHub"],
    [v, /if \(c\.head_ref \|\| c\.base_ref\) return/, "nada de un pull request"],
    [v, /if \(typeof c\.jti !== "string" \|\| !\/\^\[A-Za-z0-9\._:-\]\{8,200\}\$\/\.test\(c\.jti\)/, "el jti con su forma"],
  ];
  for (const [txt, re, que] of exigeO) if (!re.test(txt)) falla(G, O, 0, `Seguridad · S-12: verificarVigia: ${que}`);
  const t = sinComent(T), a = cuerpo(t, "autenticarVigia");
  if (!/export const ramasVigia = \(\): string\[\] => \(PROD \? \[\] : \["refs\/heads\/main", "refs\/heads\/pruebas"\]\);/.test(t)) falla(G, T, 0, "Seguridad · S-12: la vigía solo en el sandbox, ramas main y pruebas");
  if (!/if \(!llegoPorHttps\(req\)\) return no\("sin_https"\);/.test(a) || a.indexOf("llegoPorHttps(req)") > a.indexOf("verificarVigia(")) falla(G, T, 0, "Seguridad · S-12: autenticarVigia: HTTPS antes de mirar el token");
  if (!/const r = await verificarVigia\(token, llavesDe\(URL_JWKS\(\)\), \{ ramas: ramasVigia\(\), flujos \}\);\s*if \(!r\.ok\) return no\(r\.motivo, r\.c\);/.test(a)) falla(G, T, 0, "Seguridad · S-12: autenticarVigia verifica con las ramas de la vigía y los flujos de la ruta");
  if (!/insert into ci_oidc_jti \(jti, exp, run_id, para\) values \(\$1, to_timestamp\(\$2\), \$3, 'vigia'\) on conflict \(jti\) do nothing returning jti/.test(a) || !/if \(!nuevo\) return no\("jti_repetido", c\);/.test(a))
    falla(G, T, 0, "Seguridad · S-12: autenticarVigia gasta el jti en UNA inserción y uno repetido no entra");
  if (!/await anotar\(true, "ok", "vigia", c, /.test(a) || !/return \{ ok: false, status: motivo === "limite" \? 429 : 401, motivo \};/.test(a)) falla(G, T, 0, "Seguridad · S-12: cada lectura anotada; sin token válido, 401");
  const mg = readFileSync(MG, "utf8").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
  if (!/check \(para in \('llaves', 'build', 'archivo', 'vigia'\)\);\nalter table ci_oidc_log/.test(mg) || (mg.match(/'vigia'/g) ?? []).length !== 2) falla(G, MG, 0, "Seguridad · S-12: ci_oidc_jti y ci_oidc_log aceptan 'vigia' y nada más nuevo");
  const rutas = [];
  const recorrer = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) recorrer(p); else if (e.name === "route.ts") rutas.push(p); } };
  if (existsSync(RV)) recorrer(RV);
  if (rutas.length < 2) falla(G, RV, 0, "Seguridad · S-12: faltan las rutas de la vigía (estado y ayuda)");
  for (const f of rutas) {
    const r = sinComent(f);
    if (!/export const dynamic = "force-dynamic";/.test(r) || !/const NO_CACHE = \{ "cache-control": "no-store" \} as const;/.test(r)) falla(G, f, 0, "Seguridad · S-12: la vigía nunca va en caché");
    const ms = [...r.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\(req: NextRequest\) \{\n([^\n]*)\n([^\n]*)/g)];
    if (!ms.length || /export (async )?function (?!GET\b)/.test(r)) falla(G, f, 0, "Seguridad · S-12: la vigía solo lee (GET)");
    for (const m of ms) if (!/^\s*const a = await autenticarVigia\(req, \["(estado-sandbox|ayuda-ediciones)"\], "[a-z]+"\);$/.test(m[2]) || !/^\s*if \(!a\.ok\) return new NextResponse\(null, \{ status: a\.status, headers: NO_CACHE \}\);$/.test(m[3]))
      falla(G, f, 0, `Seguridad · S-12: ${m[1]}: lo primero es autenticarVigia() y, si no, fuera sin detalle`);
  }
}
