// 23 dic · Guardián llaveDeSubidaUnaVez (apps listas para tiendas, pieza A; reglas 2, 3 y 4 del plan): la primera llave de subida de Android la crea el CI, una
//   sola vez. La ruta pasa por autenticar(); con el candado del tipo puesto se comprueba que no haya ninguna versión, viva o retirada, y se guarda en esa misma
//   transacción; el almacén se revisa entero en guardar(), venga de quien venga, y las huellas de su certificado nacen y se retiran con él; la base solo
//   acepta del CI la versión 1 de esa llave. Al revés: pruebas/alreves/alrevesLlaveDeSubida.cjs. De verdad: pruebas/unidad/apps-tiendas.test.mjs.
const G = "llaveDeSubidaUnaVez";
export const NOMBRE = G;
const RT = "apps/web/app/api/tiendas/llave/route.ts", S = "apps/web/lib/tiendas/llave-subida.ts", A = "apps/web/lib/tiendas/almacen.ts", L = "apps/web/lib/tiendas/llavero.ts", MIG = "packages/db/migrations";
const cuerpo = (t, fn) => { const i = t.indexOf(`function ${fn}(`); if (i < 0) return ""; const j = t.indexOf("\n}\n", i); return j < 0 ? t.slice(i) : t.slice(i, j + 3); };

export function llaveDeSubidaUnaVez({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent, codigo }) {
  for (const f of [RT, S, A, L]) if (!existsSync(f)) { falla(G, f, 0, "falta el archivo"); return; }
  const rt = sinComent(RT), s = sinComent(S), a = sinComent(A), l = sinComent(L);
  // La ruta: autenticar() primero, con su propio valor en el libro, y nada en caché.
  if (!/export async function POST\(req: Request\) \{\n\s*const a = await autenticar\(req, "llave"\);\n\s*if \(!a\.ok\) return /.test(rt)) falla(G, RT, 0, "lo primero es autenticar(req, \"llave\") y, si no, fuera");
  if (!/leerCuerpo\(req, 96 \* 1024\)/.test(rt)) falla(G, RT, 0, "el cuerpo se corta antes de leerlo entero");
  // Una sola vez: candado → ¿hay alguna? → guardar, en la misma transacción.
  if (!/const HAY = `select retired_at is null as viva from store_secrets where kind = \$1`;/.test(s)) falla(G, S, 0, "«ya hay» cuenta cualquier versión, viva o retirada");
  const t = /await tx\(async \(cx\) => \{([\s\S]*?)\n    \}\);/.exec(s)?.[1] ?? "";
  const i = [t.indexOf("await candadoLlave(cx, TIPO);"), t.indexOf("await cx.query<{ viva: boolean }>(HAY, [TIPO])"), t.indexOf('if (h !== "ninguna") return h;'), t.indexOf("return guardar(cx, ")];
  if (i.some((x) => x < 0) || i.some((x, k) => k && x < i[k - 1])) falla(G, S, 0, "con el candado puesto se comprueba que no haya ninguna y se guarda, en ese orden y en la misma transacción");
  const antes = s.indexOf('if (hay !== "ninguna") return ya(hay);'), pide = s.indexOf('if (x.paso === "pedir")');
  if (antes < 0 || pide < 0 || antes > pide) falla(G, S, 0, "con una llave (viva o retirada) no se da la contraseña de otra");
  if (!/if \(x\.version !== version\) return mal\(409,/.test(s)) falla(G, S, 0, "la versión la calcula el servidor: otra se rechaza");
  if (/json: \{[^}]*\barchivo\b/.test(s)) falla(G, S, 0, "esta ruta nunca entrega un almacén");
  if (/mal\([^;]*\bclave\b(?!Almacen)[^;]*\$\{clave\}|\$\{(clave|x\.archivo)\}/.test(s)) falla(G, S, 0, "la contraseña no va en un mensaje ni en el libro");
  // El almacén se revisa en guardar(): ninguna puerta se lo salta, y las huellas van con él.
  const g = cuerpo(l, "guardar");
  const r = g.indexOf('if (x.tipo === "android_upload_keystore") {'), ins = g.indexOf("insert into store_secrets");
  if (r < 0 || ins < r || !/const clave = claveAlmacen\(x\.tipo, version\), a = clave \? revisarAlmacen\(x\.contenido, clave\) : null;\s*if \(!a\?\.ok\) throw new LlaveNoSirve\(/.test(g)) falla(G, L, 0, "guardar(): la llave de subida abre con la contraseña de su versión y pasa revisarAlmacen() antes de guardarse");
  if (!/if \(cert\) await c\.query\(`insert into app_signing_certs/.test(g)) falla(G, L, 0, "guardar(): las huellas del certificado nacen en la misma transacción");
  if (!/values \('system', \$1, 'llavero\.crear'/.test(g)) falla(G, L, 0, "la que crea el CI queda en la auditoría como «system»");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== L && /insert into store_secrets\b/.test(sinComent(f))) falla(G, f, 0, "al llavero solo se entra por guardar() (lib/tiendas/llavero.ts)");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== S && /actor: null, ci: \{/.test(sinComent(f))) falla(G, f, 0, "solo llave-subida.ts guarda una llave a nombre del CI");
  // Lo que se le exige al almacén.
  const v = cuerpo(a, "revisarAlmacen");
  for (const [re, que] of [[/createSecureContext\(\{ pfx: b, passphrase: clave \}\)/, "el sello del archivo con su contraseña"], [/if \(llaves\.length !== 1 \|\| certs\.length !== 1\) throw new No\("entradas"\);/, "una sola entrada"],
    [/if \(llaves\[0\]!\.alias !== ALIAS_SUBIDA\) throw new No\("alias"\);/, "el alias «subida»"], [/privada\.asymmetricKeyType !== "rsa" \|\| \(privada\.asymmetricKeyDetails\?\.modulusLength \?\? 0\) < BITS_MIN\) throw new No\("llave"\);/, "RSA de 2048 o más"],
    [/if \(!cert\.checkPrivateKey\(privada\)\) throw new No\("certificado"\);/, "el certificado de esa llave"], [/>= ahora \+ VIGENCIA_MIN_MS\)\) throw new No\("vigencia"\);/, "vigencia larga"]]) if (!re.test(v)) falla(G, A, 0, `revisarAlmacen(): ${que}`);
  if (Number(/export const BITS_MIN = (\d+);/.exec(a)?.[1] ?? 0) < 2048) falla(G, A, 0, "revisarAlmacen(): RSA de 2048 o más");
  // La base: una viva por tipo, del CI solo la primera de subida, y las huellas se retiran con su llave.
  const migs = readdirSync(MIG).filter((f) => f.endsWith(".sql")).sort(), ultimo = (n) => { let x = ""; for (const f of migs) { const m = readFileSync(`${MIG}/${f}`, "utf8").replace(/--.*$/gm, "").split(`add constraint ${n} `); if (m.length > 1) x = m[m.length - 1].split(";")[0]; } return x; };
  if (!/num_nonnulls\(uploaded_by, uploaded_ci_run\) = 1\s+and \(uploaded_ci_run is null or \(kind = 'android_upload_keystore' and version = 1\)\)/.test(ultimo("store_secrets_quien_check"))) falla(G, MIG, 0, "store_secrets_quien_check: una persona o el CI, y del CI solo la primera llave de subida");
  for (const n of ["ci_oidc_jti_para_check", "ci_oidc_log_para_check"]) if (!/\(para in \('llaves', 'build', 'archivo', 'vigia', 'llave'\)\)/.test(ultimo(n))) falla(G, MIG, 0, `${n}: llaves, build, archivo, vigia y llave, nada más`);
  if (!/if old\.retired_at is null and new\.retired_at is not null then\s+update app_signing_certs set retired_at = now\(\)/.test(ultimaFn("store_secrets_retira_certs"))) falla(G, MIG, 0, "retirar la llave retira sus huellas en la misma transacción");
  const an = ultimaFn("app_signing_certs_antes");
  if (!/raise exception 'app_signing_certs: una huella no se borra/.test(an) || !/raise exception 'app_signing_certs: una huella solo se retira, una vez'/.test(an)) falla(G, MIG, 0, "app_signing_certs: no se borra ni cambia; se retira una vez");
}
