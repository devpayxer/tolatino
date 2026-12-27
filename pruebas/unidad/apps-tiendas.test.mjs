// Apps listas para tiendas, pieza A: el almacén de la llave de subida, la primera llave que crea el CI, los cuatro datos de Firebase por app y con_firebase.
// Corre el código de verdad (lib/tiendas/*, lib/db.ts) contra una base APARTE, copia del esquema de la local (nada queda en la base de trabajo). Las llaves
// son de prueba, hechas aquí con keytool y openssl, y se borran. Corre con: node --test pruebas/unidad/apps-tiendas.test.mjs
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ENT = createRequire(import.meta.url)("../lib/entorno.cjs"); // los secretos de la corrida (la llave que envuelve el llavero)
const RAIZ = fileURLToPath(new URL("../../", import.meta.url)), WEB = join(RAIZ, "apps/web");
const req = createRequire(join(WEB, "package.json")), ts = req("typescript");
const CONT = ENT.DB, BASE = `tl_unidad_apps_${process.pid}`, D = mkdtempSync(join(tmpdir(), "tl-apps-"));
const cont = (...a) => execFileSync("docker", ["exec", "-i", CONT, ...a], { stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 28 }).toString().trim();
const sql = (q) => execFileSync("docker", ["exec", "-i", CONT, "psql", "-U", "tolatino", "-d", BASE, "-qAt", "-v", "ON_ERROR_STOP=1"], { input: q, stdio: ["pipe", "pipe", "pipe"] }).toString().trim();
const falla = (q) => { try { sql(q); return ""; } catch (e) { return String(e.stderr); } };

// Un cargador chico: compila cada .ts de apps/web al vuelo y sigue sus importaciones; lo de Next y el rótulo de la petición lo pone la prueba.
let rotulo = null;
const cache = new Map(), auditar = async (c, a) => { await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.before ? JSON.stringify(a.before) : null, a.after ? JSON.stringify(a.after) : null, a.reason ?? null]); };
const FIJOS = { "server-only": {}, "next/headers": { headers: async () => new Map([["user-agent", rotulo ?? ""]]), cookies: async () => new Map() } };
const DE_PRUEBA = { "lib/admin.ts": { auditar }, "lib/config.ts": { valor: async () => 60, valores: async () => ({}) }, "lib/medios.ts": {} };
function cargar(f) {
  if (cache.has(f)) return cache.get(f).exports;
  const rel = f.slice(WEB.length + 1), m = { exports: {} };
  cache.set(f, m);
  if (DE_PRUEBA[rel]) return (m.exports = DE_PRUEBA[rel]);
  if (f.endsWith(".json")) return (m.exports = JSON.parse(readFileSync(f, "utf8")));
  const js = ts.transpileModule(readFileSync(f, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const pide = (n) => {
    if (FIJOS[n]) return FIJOS[n];
    if (!n.startsWith(".") && !n.startsWith("@/")) return req(n);
    const p = n.startsWith("@/") ? join(WEB, n.slice(2)) : resolve(dirname(f), n);
    return cargar([p, `${p}.ts`, `${p}.tsx`].find((x) => /\.(tsx?|json)$/.test(x) && existsSync(x)));
  };
  new Function("exports", "module", "require", js)(m.exports, m, pide);
  return m.exports;
}
const T = (f) => cargar(join(WEB, f));

const ADMIN = "00000000-0000-4000-8000-0000000000a1", RUN = { repository: "prueba/prueba", ref: "refs/heads/pruebas", environment: "tiendas", event_name: "push", run_id: "1234567", sha: "a".repeat(40) };
const claims = (run_id = RUN.run_id) => ({ ...RUN, run_id });
let A, L, S, TU, CLAVE;
const APPS = JSON.parse(readFileSync(join(RAIZ, "apps/mobile/apps.json"), "utf8")).apps;

const keytool = (nombre, { clave = CLAVE, alias = "subida", bits = 2048, dias = 10950, algo = "RSA" } = {}) => {
  const f = join(D, nombre);
  execFileSync("keytool", ["-genkeypair", "-keystore", f, "-storetype", "PKCS12", "-alias", alias, "-keyalg", algo, ...(algo === "RSA" ? ["-keysize", String(bits)] : ["-groupname", "secp256r1"]),
    "-validity", String(dias), "-dname", "CN=Llave de prueba", "-storepass", clave, "-keypass", clave], { stdio: "pipe" });
  return f;
};
const pide = (b, run) => S.llaveDeSubida(claims(run), b);
const vivas = () => sql("select count(*) from store_secrets where kind = 'android_upload_keystore' and retired_at is null");
const vaciar = () => sql(`begin; set local session_replication_role = replica; delete from app_signing_certs; delete from store_secret_reads; delete from store_secrets; delete from audit_entries; delete from ci_oidc_log; delete from app_builds; commit;`);

const PROY = "tolatino-de-prueba", NUM = "123456789012";
const cliente = (pkg, i, x = {}) => ({ client_info: { mobilesdk_app_id: `1:${x.num ?? NUM}:android:${"abcdef0123456789".slice(0, 15)}${i}`, android_client_info: { package_name: pkg } }, api_key: [{ current_key: `llave-de-prueba-${"x".repeat(16)}${i}` }] });
const firebase = (x = {}) => ({ project_info: { project_number: NUM, project_id: x.proyecto ?? PROY }, client: APPS.map((a, i) => cliente(a.android, i)), configuration_version: "1" });
const buf = (j) => Buffer.from(JSON.stringify(j));
const tx = (f) => T("lib/db.ts").tx(f);
const subirAdmin = (tipo, contenido, nombre = "x.json") => { const r = L.revisarArchivo(tipo, nombre, contenido, {}); if (!r.ok) return Promise.reject(new Error(r.msg)); return tx((c) => L.guardar(c, { tipo, contenido, meta: r.meta, vence: null, actor: ADMIN, motivo: "Prueba de la pieza A" })); };

before(() => {
  cont("createdb", "-U", "tolatino", BASE);
  cont("bash", "-c", `set -o pipefail; pg_dump -U tolatino -s tolatino | psql -q -U tolatino -d ${BASE}`);
  sql(`set session_replication_role = replica; insert into users (id, phone) values ('${ADMIN}', '+15705550000'); insert into feature_flags (key, enabled) values ('app.tiendas.publico', false) on conflict do nothing;`);
  process.env.DATABASE_URL = ENT.DBURL.replace(/\/[^/]*$/, `/${BASE}`); process.env.TOLATINO_ENTORNO = "pruebas";
  A = T("lib/tiendas/almacen.ts"); L = T("lib/tiendas/llavero.ts"); TU = T("lib/tiendas/tuberia.ts"); S = T("lib/tiendas/llave-subida.ts");
  CLAVE = L.claveAlmacen("android_upload_keystore", 1);
});
after(async () => {
  await T("lib/db.ts").db().end().catch(() => undefined);
  cont("dropdb", "-U", "tolatino", "--if-exists", "--force", BASE);
  rmSync(D, { recursive: true, force: true });
});

test("el almacén: solo uno bueno pasa, y su huella es la del certificado", () => {
  const f = keytool("bueno.p12"), b = readFileSync(f), r = A.revisarAlmacen(b, CLAVE);
  const der = execFileSync("keytool", ["-exportcert", "-keystore", f, "-alias", "subida", "-storepass", CLAVE], { stdio: "pipe" });
  assert.deepEqual(r, { ok: true, sha256: createHash("sha256").update(new X509Certificate(der).raw).digest("hex") });
  assert.equal(A.revisarAlmacen(b, `${CLAVE}x`).motivo, "clave");
  assert.equal(A.revisarAlmacen(readFileSync(keytool("alias.p12", { alias: "otra" })), CLAVE).motivo, "alias");
  assert.equal(A.revisarAlmacen(readFileSync(keytool("corta.p12", { bits: 1024 })), CLAVE).motivo, "llave");
  assert.equal(A.revisarAlmacen(readFileSync(keytool("ec.p12", { algo: "EC" })), CLAVE).motivo, "llave");
  assert.equal(A.revisarAlmacen(readFileSync(keytool("breve.p12", { dias: 365 })), CLAVE).motivo, "vigencia");
  keytool("dos.p12");
  assert.equal(A.revisarAlmacen(readFileSync(keytool("dos.p12", { alias: "segunda" })), CLAVE).motivo, "entradas");
  assert.equal(A.revisarAlmacen(Buffer.alloc(65 * 1024, 0x30), CLAVE).motivo, "grande");
  for (const x of [Buffer.alloc(0), Buffer.from("hola"), b.subarray(0, b.length - 1), Buffer.concat([b, Buffer.from([0])]), randomBytes(900)]) assert.equal(A.revisarAlmacen(x, CLAVE).ok, false);
  // Un byte cambiado en cualquier parte no pasa (el sello del archivo) y nunca lanza.
  for (let i = 5; i < b.length; i += 97) { const m = Buffer.from(b); m[i] ^= 0x41; assert.equal(A.revisarAlmacen(m, CLAVE).ok, false, `byte ${i}`); }
});

test("el almacén: también el que hace openssl; con el certificado de otra llave o la llave sin cifrar, no", () => {
  const o = (...a) => execFileSync("openssl", a, { cwd: D, stdio: "pipe" });
  for (const n of ["u", "v"]) o("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", `${n}.pem`, "-out", `${n}.crt`, "-days", "10950", "-subj", `/CN=Prueba ${n}`);
  o("pkcs12", "-export", "-inkey", "u.pem", "-in", "u.crt", "-name", "subida", "-out", "o.p12", "-passout", `pass:${CLAVE}`);
  assert.equal(A.revisarAlmacen(readFileSync(join(D, "o.p12")), CLAVE).ok, true);
  o("pkcs12", "-export", "-inkey", "u.pem", "-in", "u.crt", "-name", "subida", "-out", "abierta.p12", "-keypbe", "NONE", "-passout", `pass:${CLAVE}`);
  assert.equal(A.revisarAlmacen(readFileSync(join(D, "abierta.p12")), CLAVE).motivo, "entradas");
  o("pkcs12", "-export", "-inkey", "u.pem", "-in", "u.crt", "-certfile", "v.crt", "-name", "subida", "-out", "mas.p12", "-passout", `pass:${CLAVE}`);
  assert.equal(A.revisarAlmacen(readFileSync(join(D, "mas.p12")), CLAVE).motivo, "entradas");
});

test("reglas 2 y 3: dos trabajos a la vez dejan UNA llave viva; con ella no se crea otra; retirada, tampoco", async () => {
  vaciar();
  const p = await pide({ app: "cliente", paso: "pedir" });
  assert.deepEqual([p.status, p.json.version, p.json.alias, p.json.clave], [200, 1, "subida", CLAVE]);
  const archivos = APPS.map((a, i) => ({ app: a.key, paso: "guardar", version: 1, archivo: readFileSync(keytool(`carrera${i}.p12`)).toString("base64") }));
  const R = await Promise.all(archivos.map((x, i) => pide(x, String(900 + i))));
  assert.deepEqual(R.map((r) => r.status).sort(), [201, 409, 409, 409], JSON.stringify(R));
  assert.ok(R.filter((r) => r.status === 409).every((r) => r.json.motivo === "ya_hay"));
  const gana = R.find((r) => r.status === 201).json;
  assert.equal(sql("select count(*) || '|' || count(*) filter (where retired_at is null) from store_secrets"), "1|1");
  assert.equal(sql("select fingerprint || '|' || (uploaded_by is null) || '|' || (uploaded_ci_run ~ '^90[0-3]$') || '|' || (meta->>'alias') from store_secrets"), `${gana.huella}|true|true|subida`);
  // Las huellas del certificado: una por app, en la misma transacción; la auditoría dice «system».
  assert.equal(sql("select string_agg(app || ':' || origin, ',' order by app) || '|' || min(sha256) || '|' || count(distinct sha256) from app_signing_certs where retired_at is null"), `checkin:subida,cliente:subida,delivery:subida,negocio:subida|${gana.certificado}|1`);
  assert.equal(sql("select actor_kind || '|' || action || '|' || (actor_id like 'ci:90_') from audit_entries"), "system|llavero.crear|true");
  // Con una viva: ni la contraseña ni guardar otra.
  const otra = await pide({ app: "cliente", paso: "pedir" });
  assert.deepEqual([otra.status, otra.json.motivo, "clave" in otra.json], [409, "ya_hay", false]);
  assert.equal((await pide(archivos[1])).json.motivo, "ya_hay");
  // Los demás reciben la del ganador por donde siempre, y es la misma.
  const l = (await TU.llavesDelJob(claims(), { job: "android", app: "negocio" })).json;
  assert.deepEqual([l.llaves.length, l.llaves[0].huella, l.llaves[0].clave, l.llaves[0].meta.alias, l.faltan.length], [1, gana.huella, CLAVE, "subida", 0]);
  // Retirada por un Admin: sus huellas se retiran con ella, y el CI no crea otra.
  await L.retirar(sql("select id from store_secrets"), ADMIN, "Prueba: se retira");
  assert.equal(sql("select count(*) || '|' || count(*) filter (where retired_at is not null and retired_reason = 'Prueba: se retira') from app_signing_certs"), "4|4");
  for (const x of [{ app: "cliente", paso: "pedir" }, archivos[2]]) { const r = await pide(x); assert.deepEqual([r.status, r.json.motivo], [409, "admin"]); }
  assert.equal(vivas(), "0");
});

test("regla 3: un almacén que no sirve no se guarda (ni deja huella)", async () => {
  vaciar();
  keytool("doble.p12"); keytool("doble.p12", { alias: "segunda" });
  const con = (f, x = {}) => ({ app: "cliente", paso: "guardar", version: 1, archivo: readFileSync(f).toString("base64"), ...x });
  for (const [f, motivo] of [[keytool("mala.p12", { clave: "otraContrasena123" }), "clave"], [join(D, "doble.p12"), "entradas"], [keytool("c.p12", { bits: 1024 }), "llave"], [keytool("a.p12", { alias: "upload" }), "alias"], [keytool("b.p12", { dias: 30 }), "vigencia"]]) {
    const r = await pide(con(f));
    assert.deepEqual([r.status, r.json.motivo], [422, motivo]);
    assert.ok(!JSON.stringify(r.json).includes(CLAVE));
    // La misma revisión está en guardar(): por la puerta del Admin tampoco entra.
    await assert.rejects(subirAdmin("android_upload_keystore", readFileSync(f), "subida.p12"), (e) => e.name === "LlaveNoSirve" && e.codigo === motivo);
  }
  const buena = keytool("buena.p12");
  assert.equal((await pide(con(buena, { version: 2 }))).json.motivo, "version");
  assert.equal((await pide(con(buena, { app: "otra" }))).status, 400);
  assert.equal((await pide(con(buena, { archivo: "no es base64" }))).status, 400);
  assert.equal((await pide(null)).status, 400);
  assert.equal(sql("select (select count(*) from store_secrets) || '|' || (select count(*) from app_signing_certs)"), "0|0");
  assert.equal(sql("select count(*) from ci_oidc_log where detalle like '%' || $x$" + CLAVE + "$x$ || '%'"), "0");
  // La de un Admin que sí abre con la contraseña derivada entra, con sus huellas; reemplazarla retira las de antes en la misma transacción.
  await subirAdmin("android_upload_keystore", readFileSync(buena), "subida.p12");
  await subirAdmin("android_upload_keystore", readFileSync(keytool("v2.p12", { clave: L.claveAlmacen("android_upload_keystore", 2) })), "subida.p12");
  assert.equal(sql("select string_agg(v, ',') from (select s.version || ':' || count(*) || ':' || count(*) filter (where a.retired_at is null) as v from app_signing_certs a join store_secrets s on s.id = a.secret_id group by s.version order by 1) x"), "1:4:0,2:4:4");
});

test("las paredes de la base: quién subió una llave, las huellas y con_firebase", () => {
  vaciar();
  const ins = (k, v, por, run) => `insert into store_secrets (kind, version, blob_enc, fingerprint, size_bytes, uploaded_by, uploaded_ci_run) values ('${k}', ${v}, decode(repeat('00', 80), 'hex'), repeat('a', 64), 10, ${por ? `'${ADMIN}'` : "null"}, ${run ? "'77'" : "null"})`;
  for (const q of [ins("android_upload_keystore", 1, false, false), ins("android_upload_keystore", 1, true, true), ins("asc_api_key", 1, false, true), ins("android_upload_keystore", 2, false, true)]) assert.match(falla(q), /store_secrets_quien_check/);
  sql(ins("android_upload_keystore", 1, false, true)); sql(ins("firebase_android", 1, true, false));
  const h = (app, sha, o, s) => `insert into app_signing_certs (app, sha256, origin, secret_id) values ('${app}', repeat('${sha}', 64), '${o}', ${s})`, ID = "(select id from store_secrets where kind = 'android_upload_keystore')";
  sql(h("cliente", "b", "subida", ID)); sql(h("cliente", "b", "play", "null"));
  assert.match(falla(h("cliente", "b", "subida", ID)), /una_viva/);
  assert.match(falla(h("negocio", "b", "subida", "null")), /app_signing_certs/);
  assert.match(falla(h("negocio", "b", "subida", "(select id from store_secrets where kind = 'firebase_android')")), /llave de subida viva/);
  assert.match(falla("delete from app_signing_certs"), /no se borra/);
  assert.match(falla("update app_signing_certs set sha256 = repeat('c', 64)"), /solo se retira/);
  sql("update app_signing_certs set retired_at = now(), retired_reason = 'Prueba' where origin = 'play'");
  assert.match(falla("update app_signing_certs set retired_at = null, retired_reason = null where origin = 'play'"), /solo se retira/);
  sql(h("cliente", "b", "play", "null")); // la misma huella puede volver: la historia queda
  assert.match(falla("insert into app_builds (app, platform, version, build, channel, con_firebase) values ('cliente', 'ios', '1.0.0', 5, 'testflight_interno', true)"), /firebase_check/);
  sql("insert into app_builds (app, platform, version, build, channel) values ('cliente', 'android', '1.0.0', 5, 'apk_propio')");
  assert.match(falla("update app_builds set con_firebase = true"), /no cambia/);
});

test("el google-services.json: los cuatro paquetes de un solo proyecto; si falta uno, se dice cuál", async () => {
  vaciar();
  const F = T("lib/tiendas/firebase-android.ts"), rev = (j) => F.revisarFirebase(Buffer.isBuffer(j) ? j : buf(j)), bueno = rev(firebase());
  assert.equal(bueno.ok, true);
  assert.deepEqual(Object.keys(bueno.apps).sort(), APPS.map((a) => a.key).sort());
  const sin = firebase(); sin.client = sin.client.filter((c) => c.client_info.android_client_info.package_name !== "com.tolatino.negocios");
  assert.match(rev(sin).msg.es, /Falta en Firebase: com\.tolatino\.negocios\./); assert.match(rev(sin).msg.en, /Missing in Firebase: com\.tolatino\.negocios\./);
  const mezcla = firebase(); mezcla.client[2] = cliente(APPS[2].android, 2, { num: "999999999999" }); assert.match(rev(mezcla).msg.es, /mezcla dos proyectos/);
  const doble = firebase(); doble.client.push(cliente(APPS[0].android, 9)); assert.match(rev(doble).msg.es, /más de una vez/);
  const feo = firebase(); feo.client[1].api_key[0].current_key = 'x"/><string name="y">zzzzzzzzzzzz'; assert.equal(rev(feo).ok, false);
  for (const x of [Buffer.from("{"), {}, [], { type: "service_account", project_id: PROY }, { project_info: null, client: [null] }]) assert.equal(rev(x).ok, false);
  // El mismo proyecto que la cuenta de servicio, se suba primero la que se suba.
  const sa = (p) => buf({ type: "service_account", project_id: p, private_key: "x", client_email: `a@${p}.iam.gserviceaccount.com` }), distinto = (e) => e.name === "LlaveNoSirve" && e.codigo === "proyecto";
  await subirAdmin("fcm_service_account", sa("otro-proyecto"));
  await assert.rejects(subirAdmin("firebase_android", buf(firebase())), distinto);
  await assert.rejects(subirAdmin("firebase_android", buf(sin)), (e) => e.codigo === "firebase" && /com\.tolatino\.negocios/.test(e.msg.es)); // guardar() lo revisa entero
  vaciar();
  await subirAdmin("firebase_android", buf(firebase()));
  await assert.rejects(subirAdmin("fcm_service_account", sa("otro-proyecto")), distinto);
  await subirAdmin("fcm_service_account", sa(PROY));
  assert.equal(sql("select count(*) from store_secrets where retired_at is null"), "2");
});

test("reglas 1 y 9: solo los cuatro datos de SU app, nunca el archivo; con_firebase solo si el servidor los entregó", async () => {
  vaciar();
  const pedirJob = async (x, run) => (await TU.llavesDelJob(claims(run), { job: "android", app: "negocio", ...x })).json;
  // Sin el archivo: no cuenta como llave que falta.
  let j = await pedirJob({ firebase: true });
  assert.deepEqual([j.firebase, j.faltan], [null, ["android_upload_keystore"]]);
  await subirAdmin("firebase_android", buf(firebase()));
  // El CI anterior no lo pide y no lo recibe; el trabajo de iPhone, tampoco.
  assert.ok(!("firebase" in (await pedirJob({}, "51")))); assert.ok(!("firebase" in (await pedirJob({ job: "ios", firebase: true }, "51"))));
  j = await pedirJob({ firebase: true }, "52");
  const i = APPS.findIndex((a) => a.key === "negocio"), suyo = cliente(APPS[i].android, i);
  assert.deepEqual(j.firebase, { google_app_id: suyo.client_info.mobilesdk_app_id, gcm_defaultSenderId: NUM, project_id: PROY, google_api_key: suyo.api_key[0].current_key });
  const todo = JSON.stringify(j);
  for (const [k, a] of APPS.entries()) if (k !== i) assert.ok(!todo.includes(cliente(a.android, k).client_info.mobilesdk_app_id), `lleva datos de ${a.key}`);
  assert.ok(!todo.includes("project_info") && !todo.includes(buf(firebase()).toString("base64").slice(0, 60)));
  assert.equal(sql("select count(*) from ci_oidc_log where detalle ~ 'llave-de-prueba'"), "0");

  const reg = (x, run) => TU.registrarBuild(claims(run), { app: "negocio", plataforma: "android", canal: "apk_propio", version: "1.0.4", estado: "compilando", ...x });
  const lleva = (b, canal = "apk_propio", app = "negocio") => sql(`select con_firebase from app_builds where app = '${app}' and channel = '${canal}' and build = ${b}`);
  assert.equal((await reg({ build: 10 }, "52")).status, 201); assert.equal(lleva(10), "f"); // el CI anterior no lo dice
  await reg({ build: 11, con_firebase: true }, "51"); assert.equal(lleva(11), "f"); // lo dice, pero a esa corrida no se le entregó
  await reg({ build: 12, app: "cliente", con_firebase: true }, "52"); assert.equal(lleva(12, "apk_propio", "cliente"), "f"); // ni a esa app
  await reg({ build: 13, con_firebase: true }, "52"); assert.equal(lleva(13), "t");
  assert.equal((await reg({ build: 13, con_firebase: false }, "52")).status, 200); assert.equal(lleva(13), "t"); // se dice una vez
  assert.equal((await reg({ build: 14, con_firebase: "true" }, "52")).status, 400);
  await reg({ build: 13, plataforma: "ios", canal: "testflight_interno", con_firebase: true }, "52"); assert.equal(lleva(13, "testflight_interno"), "f");

  // avisosClave (por appConFirebase): sí solo al build de Android que lo lleva.
  const { appConFirebase } = T("lib/app-nativa.ts"), con = (r) => { rotulo = r; return appConFirebase(); };
  assert.equal(await con("Mozilla TLApp/negocio/android/1.0.4 (13)"), true);
  for (const r of ["Mozilla TLApp/negocio/android/1.0.4 (10)", "Mozilla TLApp/negocio/ios/1.0.4 (13)", "Mozilla TLApp/cliente/android/1.0.4 (13)", "Mozilla TLApp/negocio/android/1.0.4 (99)", "Mozilla", ""]) assert.equal(await con(r), false, r);
  sql("insert into app_builds (app, platform, version, build, channel) values ('negocio', 'android', '1.0.4', 13, 'play_interno')"); // uno de los dos no lo lleva: no
  assert.equal(await con("Mozilla TLApp/negocio/android/1.0.4 (13)"), false);
});

test("un build que se queda compilando vence; los demás, no", async () => {
  vaciar();
  sql(`set session_replication_role = replica; insert into app_builds (app, platform, version, build, channel, status, is_test, updated_at) values
    ('cliente', 'android', '1.0.0', 1, 'apk_propio', 'compilando', false, now() - interval '4 hours'), ('cliente', 'android', '1.0.0', 2, 'apk_propio', 'compilando', false, now() - interval '2 hours'),
    ('cliente', 'android', '1.0.0', 3, 'apk_propio', 'compilando', true, now() - interval '4 hours'), ('cliente', 'android', '1.0.0', 4, 'play_interno', 'subido', false, now() - interval '4 hours')`);
  assert.equal(await TU.vencerCompilando(), 1); assert.equal(await TU.vencerCompilando(), 0);
  assert.equal(sql("select string_agg(status, ',' order by build) || '|' || max(fail_reason) from app_builds"), "fallo,compilando,compilando,subido|Venció: el CI no avisó en 3 horas");
});

test("0810 y 0811: dos veces igual", () => {
  for (let i = 0; i < 2; i++) for (const m of ["0810_llavero_firebase_y_llave_del_ci", "0811_certificados_y_firebase_por_build"]) sql(readFileSync(join(RAIZ, `packages/db/migrations/${m}.sql`), "utf8"));
});
