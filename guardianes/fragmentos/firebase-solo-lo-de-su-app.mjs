// 23 dic · Guardián firebaseSoloLoDeSuApp (apps listas para tiendas, pieza A; reglas 1 y 9 del plan): el google-services.json no sale del servidor (el trabajo de
//   Android de una app recibe sus cuatro datos), es opcional, y es del mismo proyecto que la cuenta de servicio; un build lleva Firebase solo si el servidor
//   le entregó el dato a esa corrida para esa app, se dice al nacer y no cambia; y la app solo pide el token de avisos si SU build lo lleva.
//   Al revés: pruebas/alreves/alrevesFirebaseDeSuApp.cjs. De verdad: pruebas/unidad/apps-tiendas.test.mjs.
const G = "firebaseSoloLoDeSuApp";
export const NOMBRE = G;
const F = "apps/web/lib/tiendas/firebase-android.ts", T = "apps/web/lib/tiendas/tuberia.ts", L = "apps/web/lib/tiendas/llavero.ts", N = "apps/web/lib/app-nativa.ts", AC = "apps/web/app/_cascara/acciones-avisos.ts", MIG = "packages/db/migrations";
const cuerpo = (t, fn) => { const i = t.indexOf(`function ${fn}(`); if (i < 0) return ""; const j = t.indexOf("\n}\n", i); return j < 0 ? t.slice(i) : t.slice(i, j + 3); };

export function firebaseSoloLoDeSuApp({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent, codigo }) {
  for (const f of [F, T, L, N, AC]) if (!existsSync(f)) { falla(G, f, 0, "falta el archivo"); return; }
  const fb = sinComent(F), t = sinComent(T), l = sinComent(L), n = sinComent(N), ac = sinComent(AC);
  if (!/export const DATOS_FIREBASE = \["google_app_id", "gcm_defaultSenderId", "project_id", "google_api_key"\] as const;/.test(fb)) falla(G, F, 0, "los cuatro datos de una app, y nada más");
  if (!/faltan\.push\(a\.android\)/.test(fb) || !/id\.split\(":"\)\[1\] !== numero/.test(fb)) falla(G, F, 0, "al subirlo: los cuatro paquetes (si falta uno, se dice cuál) de un solo proyecto");
  const del = /export const DEL_JOB = (\{[^\n]*\}) as const/.exec(t)?.[1] ?? "";
  if (!del || /firebase|fcm/.test(del)) falla(G, T, 0, "Firebase es opcional: no está entre las llaves del trabajo (su falta no frena la compilación)");
  const d = cuerpo(t, "firebaseDeLaApp"), j = cuerpo(t, "llavesDelJob");
  if (!/return f\.apps\[app\];/.test(d) || /toString\(|base64|f\.apps;|return f;|return b/.test(d)) falla(G, T, 0, "el trabajo recibe solo los datos de su app, nunca el archivo");
  if (!/if \(!f\?\.ok\) return null;\s*await anotar\(true, "ok", "llaves", c, entregaFirebase\(app\)\);/.test(d)) falla(G, T, 0, "lo entregado queda en el libro, y solo si se entregó");
  if (!/const firebase = job === "android" && x\.firebase === true \? \{ firebase: await firebaseDeLaApp\(c, app\) \} : \{\};/.test(j)) falla(G, T, 0, "solo el trabajo de Android que lo pide recibe los datos de Firebase");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== T && /\bleer\(\s*["']firebase_android["']/.test(sinComent(f))) falla(G, f, 0, "el google-services.json solo lo abre la tubería");
  if (!/const conFirebase = plat === "android" && x\.con_firebase === true && \(await firebaseEntregado\(c, app\)\);/.test(cuerpo(t, "registrarBuild"))) falla(G, T, 0, "con_firebase: solo si el CI lo dice y el servidor se lo entregó a esa corrida para esa app");
  if (!/where ok and para = 'llaves' and run_id = \$1 and detalle = \$2/.test(cuerpo(t, "firebaseEntregado"))) falla(G, T, 0, "lo entregado se busca por la corrida y la app");
  if (!/await mismoProyecto\(c, x\.tipo, meta\);/.test(cuerpo(l, "guardar")) || !/const FIREBASE: readonly TipoLlave\[\] = \["fcm_service_account", "firebase_android"\];/.test(l) || !/if \(f && \(!f\.p \|\| f\.p !== meta\.proyecto\)\) throw/.test(cuerpo(l, "mismoProyecto")))
    falla(G, L, 0, "las dos de Firebase son del mismo proyecto, se suba primero la que se suba");
  if (!/if \(x\.tipo === "firebase_android"\) \{\s*const f = \(await import\("\.\/firebase-android"\)\)\.revisarFirebase\(x\.contenido\);\s*if \(!f\.ok\) throw new LlaveNoSirve/.test(cuerpo(l, "guardar"))) falla(G, L, 0, "guardar(): el google-services.json se revisa entero antes de guardarse");
  const p = cuerpo(n, "appConFirebase");
  if (!/if \(!a \|\| a\.plataforma !== "android"\) return false;/.test(p) || !/coalesce\(bool_and\(con_firebase\), false\) as si from app_builds where app = \$1 and platform = \$2 and build = \$3/.test(p) || !/\.rows\[0\]\?\.si === true;/.test(p)) falla(G, N, 0, "appConFirebase(): por app, plataforma y build; uno desconocido = no");
  if (!/fcm: lista && lleva \}/.test(cuerpo(ac, "avisosClave")) || !/appConFirebase\(\)/.test(cuerpo(ac, "avisosClave"))) falla(G, AC, 0, "avisosClave: sí solo si el build que pregunta lleva Firebase");
  if (!/if new\.con_firebase is distinct from old\.con_firebase then raise exception/.test(ultimaFn("app_builds_firebase"))) falla(G, MIG, 0, "app_builds.con_firebase se dice al nacer y no cambia");
  if (!readdirSync(MIG).some((f) => f.endsWith(".sql") && /add column if not exists con_firebase boolean not null default false;/.test(readFileSync(`${MIG}/${f}`, "utf8")))) falla(G, MIG, 0, "con_firebase nace en falso");
}
