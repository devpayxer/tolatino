// Guardián velorioEscondido (Ig-7, 23 dic). Cuando la familia dice «Quitar este aviso», deja de verse y solo una persona del equipo lo devuelve:
//   (1) hidden_at solo se limpia en velorio_decidir, en «devolver» y sobre la última petición que vio; editar conserva el de antes; (2) velorio_quitar esconde y encola en la misma
//   función, sin pedir cuenta; la repetida no cuenta y pasado el tope entra urgente; (3) todo lo público pasa por velorio_visible; (4) conducta: la ruta de la foto da 404 a quien no puede
//   y nunca se guarda en caché; quitar se repite si chocan los candados; (5) la página: noindex de fábrica, neutra si no se ve; la ficha recibe solo si hay;
//   (6) ni el mapa del sitio, ni Buscar, ni El Compa leen estas tablas; (7) avisar mira que se vea y no lleva nada de la persona; (8) la lista de Colas no dice el nombre.
//   (9) desde Negocios 360° se esconde y se devuelve uno ya aprobado, y se dice si no se ve; todo cambio de nombre o foto vuelve a la cola.
// Al revés: pruebas/alreves/alrevesVelorioEscondido.cjs. Lo que pasa de verdad: pruebas/e2e/fe-velorio.cjs.
import { spawnSync } from "node:child_process";
const G = "velorioEscondido";
export const NOMBRE = G;
const AQUI = import.meta.url;
const D = "packages/db/migrations/", M = `${D}1029_iglesias_aviso_de_velorio.sql`, F = `${D}1030_iglesias_velorio_funciones.sql`, Q = `${D}1031_iglesias_velorio_cola.sql`, V = "apps/web/lib/velorio.ts", R = "apps/web/app/api/aviso/foto/[id]/route.ts",
  PG = "apps/web/app/(app)/aviso/[id]/page.tsx", N = "apps/web/next.config.ts", FP = "apps/web/lib/fe-publico.ts", AC = "apps/web/lib/admin-colas.ts";
const plano = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
const LECTORES = new Set([V]);

// Los guardianes corren sin esperar promesas (run.mjs › pasada): la conducta, que es asíncrona, va en un proceso aparte y se espera; si no contesta, falla.
function conductaAparte(falla) {
  const codigo = `import { createRequire } from "node:module"; const { G, AQUI, V, R } = ${JSON.stringify({ G, AQUI, V, R })}, F = []; ${conducta}\nawait conducta((_g, f, _l, msg) => F.push([f, msg])); console.log("CONDUCTA " + JSON.stringify(F));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", codigo], { encoding: "utf8", timeout: 60000 });
  const m = /^CONDUCTA (.*)$/m.exec(r.stdout ?? ""); if (!m) return falla(G, "guardianes/fragmentos", 0, `la conducta no corrió: ${String(r.stderr ?? "").split("\n").find((x) => /Error/.test(x)) ?? ""}`);
  for (const [f, msg] of JSON.parse(m[1])) falla(G, f, 0, msg);
}
export function velorioEscondido({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent, archivos }) {
  for (const f of [M, F, Q, V, R, PG]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del aviso de velorio");
  const pide = (t, s, f, msg) => { if (!t.includes(s)) falla(G, f, 0, msg); };
  // (1)
  const todas = readdirSync(D).filter((x) => x.endsWith(".sql")).map((x) => plano(readFileSync(D + x, "utf8"))).join(" "), dec = plano(ultimaFn("velorio_decidir")), qui = plano(ultimaFn("velorio_quitar")), an = plano(ultimaFn("wake_notices_antes"));
  if ((todas.match(/set hidden_at = null/g) ?? []).length !== 1 || !/elsif p_que = 'devolver' then update wake_removals set decision = 'devolver'[^;]*; update wake_notices set hidden_at = null where id = p_id;/.test(dec)) falla(G, F, 0, "solo «devolver» del equipo vuelve a mostrar un aviso escondido");
  pide(an, "new.hidden_at := old.hidden_at;", M, "editar o aprobar nunca cambia hidden_at");
  pide(dec, "begin perform acceso_exigir_equipo(p_staff, 'velorio_decidir');", F, "decide solo la persona del equipo que se declara");
  pide(dec, "if es_su_negocio(p_staff, array[w.business_id]) then raise exception", F, "quien es del negocio no decide sus avisos");
  pide(dec, "if w.version is distinct from p_version then return 'cambio'; end if;", F, "decide sobre la versión que vio");
  pide(dec, "ult is distinct from p_peticion then return 'cambio'; end if;", F, "devolver y quitar van sobre la última petición que vio");
  // Cualquier cambio de nombre o foto vuelve a la cola, también junto con la cancelación o después; y lo que se devuelve con la foto sin aprobar abre su caso.
  pide(an, "elsif tg_op = 'UPDATE' and old.status in ('published', 'cancelled') then cambia := (new.first_name, new.last_name, new.is_minor, new.photo_id, new.share_photo, new.search_on) is distinct from (old.first_name, old.last_name, old.is_minor, old.photo_id, old.share_photo, old.search_on); if cambia or new.status <> old.status then new.version := old.version + 1; end if;", M, "un cambio de nombre o foto sube la versión en cualquier estado que se ve");
  pide(an, "if not cambia and old.ok_version >= old.version then new.ok_version := new.version; end if;", M, "cancelar da por revisado solo lo que ya lo estaba y no cambió");
  pide(plano(ultimaFn("wake_notices_despues")), "if new.status in ('published', 'cancelled') and new.version is distinct from old.version and new.ok_version < new.version then insert into queue_items", M, "lo que cambió y se ve entra en la cola, también cancelado");
  pide(dec, "n.status in ('published', 'cancelled') and n.hidden_at is null and n.ok_version < n.version); if sigue then insert into queue_items", F, "si queda algo por ver, hay un caso abierto");
  if ((dec.match(/set hidden_at = coalesce\(hidden_at, now\(\)\) where id = p_id;/g) ?? []).length !== 2) falla(G, F, 0, "esconder y quitar no dan por revisado lo que nadie aprobó");
  pide(dec, "update wake_notices set ok_version = least(ok_version, version - 1) where id = p_id and photo_id is distinct from photo_ok_id and photo_id is not null;", F, "devolver con la foto sin aprobar la manda a revisar");
  const kv = sinComent("apps/web/app/admin/ColasVelorio.tsx"), n3 = sinComent("apps/web/app/admin/N360.tsx"), an3 = sinComent("apps/web/lib/admin-negocios.ts"), ac = sinComent("apps/web/app/admin/acciones-velorio.ts");
  if (!/\.\.\.\(!v\.revisada \? \[/.test(kv)) falla(G, "apps/web/app/admin/ColasVelorio.tsx", 0, "«Aprobar» sale también en uno cancelado sin revisar");
  if (!n3.includes('velorioDesdeNegocio(x.id, "esconder", x.version, x.peticion, m)') || !n3.includes('velorioDesdeNegocio(x.id, "devolver", x.version, x.peticion, m)') || !/\.\.\.\(!n\.puedeVelorio \? \[\]/.test(n3) || !/puedeVelorio: !suyo && s\.puede\("colas", "aprobar"\) && s\.colas\.includes\("velorio"\),/.test(an3)) falla(G, "apps/web/app/admin/N360.tsx", 0, "un aviso ya aprobado se esconde y se devuelve desde Negocios 360°, con la puerta de la cola y nunca el de un negocio suyo");
  if (!/que: que === "esconder" \? "esconder" : "devolver"/.test(ac) || !/if \(!s \|\| !s\.puede\("colas", "aprobar"\) \|\| !colasVisibles\(s\)\.includes\("velorio"\)\) return no\(/.test(ac) || !/if \(s\.cities\.length && !s\.cities\.includes\(w\.city\)\) return/.test(ac) || !/action: `velorio\.\$\{que\}`, targetKind: "wake_notice", targetId: sid/.test(ac)) falla(G, "apps/web/app/admin/acciones-velorio.ts", 0, "las dos entradas del equipo pasan por la misma puerta: permiso, cola, ciudad y auditoría");
  if (!n3.includes('x.visible ? "" : E2(" · no se ve", " · not showing")') || !/velorio_visible\(w\.id\) as visible/.test(sinComent(V))) falla(G, "apps/web/app/admin/N360.tsx", 0, "Negocios 360° dice cuándo un aviso publicado no se ve");
  // (2)
  pide(qui, "begin perform acceso_exigir_sistema('velorio_quitar');", F, "quitar lo llama solo la app, no una sesión suelta");
  pide(qui, "if ult.id is not null and ult.decision is null then return case when w.hidden_at is not null then 'ok' else 'cola' end; end if;", F, "la petición repetida del mismo origen no cuenta, y dice que se escondió solo si de verdad no se ve");
  pide(qui, "update wake_notices set hidden_at = now() where id = p_id;", F, "quitar esconde al momento");
  pide(qui, "values ('velorio', 'wake_notice', p_id::text, w.business_id, w.city_id, 'alta') on conflict (queue, subject_kind, subject_id) where status = 'open' do update set priority = 'alta'; return case when esconde or w.hidden_at is not null then 'ok' else 'cola' end;", F, "toda petición entra en la cola urgente, delante de las demás");
  for (const k of ["velorio_quitar_ip_h", "velorio_quitar_aviso_h", "velorio_quitar_total_h"]) pide(qui, `cfg_int('${k}')`, F, `falta el tope ${k}`);
  // (3)
  for (const f of ["velorio_publico", "velorio_lista", "velorio_hay", "velorio_foto_publica", "velorio_guardar", "velorio_guardados", "velorio_por_avisar"]) pide(plano(ultimaFn(f)), "velorio_visible(", F, `${f} pasa por velorio_visible`);
  pide(plano(ultimaFn("velorio_visible")), "w.hidden_at is null and w.closes_on > fecha_en_ciudad(w.city_id, now())", F, "velorio_visible deja fuera lo escondido y lo vencido");
  pide(plano(ultimaFn("velorio_foto_publica")), "w.photo_id = w.photo_ok_id", F, "la foto pública es la que aprobó una persona");
  // (4) Conducta.
  conductaAparte(falla);
  // (5)
  const pg = sinComent(PG), nx = sinComent(N);
  if (!/if \(!v\) return \{ title: es \? "Aviso · To'Latino" : "Notice · To'Latino", robots: NO \};/.test(pg) || !/if \(!v\) return <AvisoNoEsta es=\{es\} \/>;/.test(pg)) falla(G, PG, 0, "escondido o cerrado: título neutro, sin nombre ni imagen");
  if (!/\.\.\.\(v\.busca \? \{ alternates: \{ canonical: url \} \} : \{ robots: NO \}\)/.test(pg) || !/const NO = \{ index: false,/.test(pg)) falla(G, PG, 0, "noindex de fábrica: solo la familia lo cambia");
  if (!/images: v\.comparteFoto \? \[/.test(pg)) falla(G, PG, 0, "la foto va en la vista previa solo si la familia lo autorizó y está aprobada");
  if (!/source: "\/aviso\/:ruta\*", missing: \[[^\]]*key: "buscar", value: "1" \}\], headers: \[\{ key: "X-Robots-Tag", value: "noindex/.test(nx) || !/source: "\/aviso\/:ruta\*", headers: \[\{ key: "Cache-Control", value: "private, no-store" \}\]/.test(nx)) falla(G, N, 0, "/aviso lleva noindex y no-store por cabecera");
  if (!/velorios: await hayVelorios\(b\.id\),/.test(sinComent(FP)) || !/velorios: boolean;/.test(sinComent(FP))) falla(G, FP, 0, "la ficha recibe solo si hay avisos, nunca un nombre");
  // (6)
  for (const f of archivos.filter((x) => /^(apps|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && !LECTORES.has(x) && existsSync(x))) {
    const t = readFileSync(f, "utf8"); if (!t.includes("wake_")) continue;
    const s = sinComent(f).replace(/wake_notice\b/g, "").replace(f === "apps/web/lib/datos/fusionar.ts" ? /^  "wake_saves\.user_id": \{ columnas: \{ notice_id: \{ pasa: "[^"\n]*" \} \} \},$/m : /$^/, ""); // la lista de la fusión solo dice qué pasa con esa fila if (/\bwake_(notices|services|consents|saves)\b/.test(s)) falla(G, f, 0, "las tablas del aviso de velorio las lee solo lib/velorio.ts");
  }
  // (7)
  const v = sinComent(V), i = v.indexOf("select velorio_visible($1::uuid) as v"), j = v.indexOf("await A.avisar(");
  if (i < 0 || j < i || !/A\.avisar\(x\.u, x\.cancelado \? "velorio_cancelado" : "velorio_cambio", \{\}, \{/.test(v)) falla(G, V, 0, "justo antes de avisar se mira que se vea, y el aviso no lleva nada de la persona");
  if (!/\('velorio_cambio', 'tx', null, false, 'nunca', true, true, null, 'cliente'/.test(readFileSync(Q, "utf8")) || !/\('velorio_cancelado', 'tx', null, false, 'nunca', true, true, null, 'cliente'/.test(readFileSync(Q, "utf8"))) falla(G, Q, 0, "los avisos son privados en la pantalla bloqueada y sin SMS");
  // (8)
  if (!/x\.queue === "velorio" \? \{ title: `Aviso de velorio · \$\{b\}`, sub: x\.priority === "alta" \? "[^"$]*" : "[^"$]*", en: \{ title: `Funeral notice · \$\{b\}`, sub: x\.priority === "alta" \? "[^"$]*" : "[^"$]*" \} \}/.test(sinComent(AC))) falla(G, AC, 0, "la lista de Colas no dice de quién es el aviso");
}

async function conducta(falla) {
  try {
    const L = createRequire(AQUI)("../../pruebas/lib/ts-servidor.cjs"), id = "11111111-1111-4111-8111-111111111111", no = async () => { throw new Error("sin base"); };
    class NR { constructor(b, i) { this.status = i?.status ?? 200; this.headers = i?.headers ?? {}; } }
    const ruta = (foto, panel, s) => L.cargarApp(R, { "next/server": { NextResponse: NR }, "apps/web/lib/admin.ts": { staff: async () => s, auditar: async () => undefined }, "apps/web/lib/admin-colas.ts": { colasVisibles: (x) => x.colas }, "apps/web/lib/db.ts": { tx: async () => undefined },
      "apps/web/lib/entrega-privada.ts": { entregarPrivado: async (_r, _l, cab) => new NR(null, { status: 200, headers: cab }) }, "apps/web/lib/fotos-privadas.ts": { llaveDeUrl: () => "privado/o/x.jpg", llavesAEntregar: () => [] },
      "apps/web/lib/panel.ts": { accesoPanel: async () => panel }, "apps/web/lib/velorio.ts": { fotoDeVelorio: async () => foto }, "apps/web/lib/retencion-legal.ts": { fotoRetenida: async () => !!foto?.retenida } }).GET({}, { params: Promise.resolve({ id }) });
    const f = (publica) => ({ id, url: "x", w: [], publica, negocio: "n", ciudad: "hzl" }), st = async (...a) => (await ruta(...a)).status;
    if (await st(null, null, null) !== 404 || await st(f(false), null, null) !== 404) falla(G, R, 0, "la foto de un aviso que no se ve da 404 al público");
    if (await st(f(false), null, { id: "s", colas: ["lic"], cities: [] }) !== 404 || await st(f(false), null, { id: "s", colas: ["velorio"], cities: ["ryd"] }) !== 404) falla(G, R, 0, "el equipo ve la foto solo con la cola y su ciudad");
    if (await st(f(false), {}, null) !== 200 || await st(f(true), null, null) !== 200 || await st(f(false), null, { id: "s", colas: ["velorio"], cities: ["hzl"] }) !== 200) falla(G, R, 0, "la foto le sale al público si se ve, a su negocio y al equipo con la cola");
    if ((await ruta(f(true), null, null)).headers["cache-control"] !== "private, no-store" || (await ruta(null, null, null)).headers["cache-control"] !== "private, no-store") falla(G, R, 0, "la foto nunca se guarda en una caché");
    if (await st({ ...f(true), retenida: true }, {}, { id: "s", colas: ["velorio"], cities: [] }) !== 404) falla(G, R, 0, "una foto retenida por orden legal no sale por aquí para nadie");
    let n = 0; const X = L.cargarApp(V, { "apps/web/lib/db.ts": { db: () => ({ query: no }) }, "apps/web/lib/acceso-db.ts": { qAcceso: async (q) => { if (q.sistema !== "velorio") throw new Error("quitar lo pide el sistema"); if (++n < 3) throw Object.assign(new Error("deadlock"), { code: "40P01" }); return { rows: [{ v: "ok" }] }; }, txAcceso: no }, "apps/web/lib/fotos-privadas.ts": { urlPrivada: String } });
    if (await X.quitarVelorio(id, "familia", null).catch(() => "lanza") !== "ok") falla(G, V, 0, "un choque de candados no pierde la petición de la familia");
  } catch (e) { falla(G, R, 0, `no carga: ${String(e?.message ?? e).split("\n")[0]}`); }
}
