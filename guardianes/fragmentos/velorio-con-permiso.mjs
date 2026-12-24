// Guardián velorioConPermiso (Ig-7, 23 dic; dato de una familia en duelo: nace con el suyo, CE). Un aviso de velorio sale solo de quien puede y con el permiso de la familia:
//   (1) publicar exige la fila del permiso y una fecha de hoy en adelante; (2) crear y cada cambio exigen velorio_publicador y el interruptor; (3) funeraria: la licencia
//   de SU estado, válida, del negocio y sin vencer en la fecha de su ciudad; iglesia: el sello y un lugar de culto; (4) la foto y los buscadores piden su casilla, las dos en
//   no de fábrica; (5) lo visible lo mira en vivo; (6) el interruptor nace apagado; (7) la pantalla y la acción pasan por accesoPanel y mismoOrigen;
//   (8) conducta: cambiarVelorio declara al negocio, y la auditoría lleva solo ids y estados.
// Al revés: pruebas/alreves/alrevesVelorioConPermiso.cjs. Lo que pasa de verdad: pruebas/e2e/fe-velorio.cjs.
import { spawnSync } from "node:child_process";
const G = "velorioConPermiso";
export const NOMBRE = G;
const AQUI = import.meta.url;
const D = "packages/db/migrations/", M = `${D}1029_iglesias_aviso_de_velorio.sql`, F = `${D}1030_iglesias_velorio_funciones.sql`, Q = `${D}1031_iglesias_velorio_cola.sql`, V = "apps/web/lib/velorio.ts", A = "apps/web/app/panel/acciones-velorio.ts";
const plano = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");

// Los guardianes corren sin esperar promesas (run.mjs › pasada): la conducta, que es asíncrona, va en un proceso aparte y se espera; si no contesta, falla.
function conductaAparte(falla) {
  const codigo = `import { createRequire } from "node:module"; const { G, AQUI, V } = ${JSON.stringify({ G, AQUI, V })}, F = []; ${conducta}\nawait conducta((_g, f, _l, msg) => F.push([f, msg])); console.log("CONDUCTA " + JSON.stringify(F));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", codigo], { encoding: "utf8", timeout: 60000 });
  const m = /^CONDUCTA (.*)$/m.exec(r.stdout ?? ""); if (!m) return falla(G, "guardianes/fragmentos", 0, `la conducta no corrió: ${String(r.stderr ?? "").split("\n").find((x) => /Error/.test(x)) ?? ""}`);
  for (const [f, msg] of JSON.parse(m[1])) falla(G, f, 0, msg);
}
export function velorioConPermiso({ readFileSync, existsSync, falla, ultimaFn, sinComent }) {
  for (const f of [M, F, Q, V, A]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del aviso de velorio");
  const antes = plano(ultimaFn("wake_notices_antes")), pub = plano(ultimaFn("velorio_publicador")), srv = plano(ultimaFn("wake_services_antes")), ver = plano(ultimaFn("velorio_visible")), m = plano(readFileSync(M, "utf8"));
  const pide = (t, s, f, msg) => { if (!t.includes(s)) falla(G, f, 0, msg); };
  pide(antes, "if p.notice_id is null then raise exception", M, "sin el permiso de la familia anotado no se publica");
  pide(antes, "if ult is null or ult < hoy then raise exception", M, "publicar pide una fecha de hoy en adelante");
  pide(antes, "if not m and new.status <> 'cancelled' and not (velorio_publicador(new.business_id) and flag_en_ciudad('iglesias_velorio', new.city_id)) then raise exception", M, "crear y cambiar un aviso exigen quién puede publicar y el interruptor");
  pide(srv, "if not (velorio_publicador(n.business_id) and flag_en_ciudad('iglesias_velorio', n.city_id)) then raise exception", M, "tocar una fecha exige quién puede publicar y el interruptor");
  pide(pub, "b.status = 'active' and b.category_id = 'NEG-FE'", M, "publica solo un negocio activo de Iglesias");
  pide(pub, "l.member_id is null and l.kind = lower(c.state) || '_funeraria' and l.status = 'valid'", M, "la funeraria publica con la licencia de su estado, válida y del negocio");
  pide(pub, "l.status = 'valid' and (l.state is null or upper(l.state) = upper(c.state)) and licencia_vale(l.id)", M, "una licencia vencida en la fecha de su ciudad no publica");
  pide(pub, "coalesce((select st.verified from business_stats_cache st where st.business_id = b.id), false) and case", M, "la iglesia publica con su sello de verificada y siendo un lugar de culto");
  pide(antes, "if new.photo_id is not null and not coalesce(p.photo_ok, false) then raise exception", M, "la foto pide la casilla de la familia");
  pide(antes, "if new.search_on and not coalesce(p.search_ok, false) then raise exception", M, "los buscadores piden la casilla de la familia");
  if (!/photo_ok boolean not null default false, search_ok boolean not null default false/.test(m) || !/share_photo boolean not null default false/.test(m) || !/search_on boolean not null default false/.test(m)) falla(G, M, 0, "foto, buscadores y foto al compartir nacen en no");
  pide(ver, "velorio_publicador(w.business_id) and flag_en_ciudad('iglesias_velorio', w.city_id)", F, "lo visible mira en vivo la licencia o el sello y el interruptor");
  pide(plano(readFileSync(Q, "utf8")), "('iglesias_velorio', false, true,", Q, "el interruptor nace apagado");
  for (const t of ["wake_notices_antes before insert or update or delete on wake_notices", "wake_services_antes before insert or update or delete on wake_services", "wake_consents_antes before insert or update or delete on wake_consents"]) pide(m, `create trigger ${t} for each row`, M, `falta el disparador ${t.split(" ")[0]}`);
  const a = sinComent(A);
  if (!/if \(!\(await mismoOrigen\(\)\)\) return SIN_ACCESO;/.test(a) || !/await accesoPanel\(negocio, "cat"\)/.test(a) || !/if \(!a\) return SIN_ACCESO;/.test(a)) falla(G, A, 0, "la acción del panel exige mismo sitio y acceso a «Lo que vendes»");
  // (8) Conducta: el código de verdad con una base de mentira.
  conductaAparte(falla);
}

async function conducta(falla) {
  try {
    const L = createRequire(AQUI)("../../pruebas/lib/ts-servidor.cjs"), id = "11111111-1111-4111-8111-111111111111", visto = [];
    const c = { query: async (q, v) => { visto.push([q, v]); return /^select status as s/.test(q) ? { rows: [{ s: "draft", v: 0 }], rowCount: 1 } : { rows: [{ id }], rowCount: 1 }; } };
    let quien = null; const no = async () => { throw new Error("sin base"); };
    const X = L.cargarApp(V, { "apps/web/lib/acceso-db.ts": { txAcceso: async (q, f) => { quien = q; return f(c); }, qAcceso: no }, "apps/web/lib/db.ts": { db: () => ({ query: no }), tx: no }, "apps/web/lib/fotos-privadas.ts": { urlPrivada: (x) => `/api/medios/privada/${x}` } });
    const r = await X.cambiarVelorio({ id: "neg-1", city: "hzl" }, "22222222-2222-4222-8222-222222222222", { op: "permiso", id, familiar: "Rosa Inventada", parentesco: "hijo", fecha: "2026-12-01", foto: true, busca: false });
    if (!r.ok || quien?.negocio !== "neg-1") falla(G, V, 0, "cada cambio declara al negocio del panel");
    const au = visto.find(([q]) => /insert into audit_entries/.test(q));
    if (!au || JSON.stringify(au[1]).includes("Rosa") || JSON.stringify(au[1]).includes("hijo")) falla(G, V, 0, "la auditoría de un aviso lleva solo ids y estados");
    const mal = await X.cambiarVelorio({ id: "neg-1", city: "hzl" }, "22222222-2222-4222-8222-222222222222", { op: "crear", menor: true, nombre: "Ana María Pérez", apellido: "" });
    if (mal.ok) falla(G, V, 0, "de un menor, una o dos palabras");
  } catch (e) { falla(G, V, 0, `el motor no carga: ${String(e?.message ?? e).split("\n")[0]}`); }
}
