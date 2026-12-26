// Guardián velorioSeBorra (Ig-7, 23 dic). Un aviso se cierra solo y no deja rastro de la persona: (1) closes_on lo calcula siempre la base: última fecha + 30 (borrador: creado + 30);
//   (2) velorio_cerrar bloquea la fila y vuelve a mirar la fecha; cerrado es final; (3) borra nombre, foto, lugares, guardados y avisos enviados, y la huella, aunque haya una petición;
//   (4) del permiso quedan familiar, parentesco y fecha, sin el negocio, con plazo de Configuración; un borrador no guarda nada; (5) la foto que se va queda para salir del almacén;
//   (6) conducta: el barrido cierra, saca las fotos (maestra, variantes y copia de revisión) y olvida, también con el interruptor apagado, y devuelve la marca si el aviso no salió;
//   (7) lo corre el barrido; el mapa de datos y RLS conocen las tablas.
// Al revés: pruebas/alreves/alrevesVelorioSeBorra.cjs. Lo que pasa de verdad: pruebas/e2e/fe-velorio.cjs.
import { spawnSync } from "node:child_process";
const G = "velorioSeBorra";
export const NOMBRE = G;
const AQUI = import.meta.url;
const D = "packages/db/migrations/", M = `${D}1029_iglesias_aviso_de_velorio.sql`, F = `${D}1030_iglesias_velorio_funciones.sql`, Q = `${D}1031_iglesias_velorio_cola.sql`, V = "apps/web/lib/velorio.ts", B = "apps/web/lib/barrido.ts", J = "packages/db/mapa-de-datos.json", RL = "packages/db/rls.json";
const plano = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
const TABLAS = ["wake_notices", "wake_services", "wake_consents", "wake_consents_kept", "wake_removals", "wake_saves"];

// Los guardianes corren sin esperar promesas (run.mjs › pasada): la conducta, que es asíncrona, va en un proceso aparte y se espera; si no contesta, falla.
function conductaAparte(falla) {
  const codigo = `import { createRequire } from "node:module"; const { G, AQUI, V } = ${JSON.stringify({ G, AQUI, V })}, F = []; ${conducta}\nawait conducta((_g, f, _l, msg) => F.push([f, msg])); console.log("CONDUCTA " + JSON.stringify(F));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", codigo], { encoding: "utf8", timeout: 60000 });
  const m = /^CONDUCTA (.*)$/m.exec(r.stdout ?? ""); if (!m) return falla(G, "guardianes/fragmentos", 0, `la conducta no corrió: ${String(r.stderr ?? "").split("\n").find((x) => /Error/.test(x)) ?? ""}`);
  for (const [f, msg] of JSON.parse(m[1])) falla(G, f, 0, msg);
}
export function velorioSeBorra({ readFileSync, existsSync, falla, ultimaFn, sinComent }) {
  for (const f of [M, F, Q, V]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del aviso de velorio");
  const an = plano(ultimaFn("wake_notices_antes")), ce = plano(ultimaFn("velorio_cerrar")), ol = plano(ultimaFn("velorio_olvidar")), de = plano(ultimaFn("wake_notices_despues")), sd = plano(ultimaFn("wake_services_despues"));
  const pide = (t, s, f, msg) => { if (!t.includes(s)) falla(G, f, 0, msg); };
  pide(an, "new.closes_on := case when new.status = 'draft' or ult is null then fecha_en_ciudad(new.city_id, new.created_at) else ult end + 30;", M, "closes_on es la última fecha + 30 y la calcula la base");
  pide(sd, "update wake_notices set version = version +", M, "tocar una fecha vuelve a calcular el cierre");
  pide(an, "if old.status = 'closed' then raise exception", M, "cerrado es final");
  const bl = ce.indexOf("and n.status <> 'closed' for update skip locked;"), mi = ce.indexOf("if w.closes_on > hoy then return false; end if;"), bo = ce.indexOf("delete from wake_services");
  if (bl < 0 || mi < bl || bo < mi) falla(G, F, 0, "cerrar bloquea la fila y vuelve a mirar la fecha antes de borrar");
  pide(ce, "begin perform acceso_exigir_sistema('velorio_cerrar');", F, "cierra solo el sistema");
  for (const [s, q] of [["first_name = null, last_name = null, photo_id = null", "el nombre y la foto"], ["delete from wake_services s where s.notice_id = p_id;", "los lugares"], ["delete from wake_saves s where s.notice_id = p_id;", "los guardados"], ["delete from wake_consents k where k.notice_id = p_id;", "el permiso que ve el negocio"],
    ["update notifications set title = '', body = '', href = null, ref_id = null where ref_kind = 'wake_notice'", "los avisos enviados"], ["update wake_removals set ip_hash = null", "la huella de la red"]]) pide(ce, s, F, `al cerrar se borra ${q}`);
  if (/decision is null\) then return false|pendiente/.test(ce)) falla(G, F, 0, "una petición sin resolver no frena el borrado");
  pide(ce, "if w.published_at is not null then insert into wake_consents_kept (notice_id, business_id, relative_name, relation, given_on, closed_on)", F, "del permiso quedan familiar, parentesco y fecha; de un borrador, nada");
  pide(ol, "delete from wake_consents_kept k where k.closed_on < (now() - make_interval(months => cfg_int('velorio_permiso_meses')))::date", F, "el permiso guardado vence con su plazo de Configuración");
  pide(ol, "make_interval(days => cfg_int('velorio_huella_dias'))", F, "la huella vence con su plazo");
  if (!/\('velorio_permiso_meses', 1, 84, 12,[^\n]*\n\s*'\{"es":"Valor provisional\./.test(readFileSync(Q, "utf8"))) falla(G, Q, 0, "el plazo del permiso se dice provisional mientras el fundador no lo decida");
  pide(de, "update media set status = 'removed', removed_reason = 'replaced', removed_at = now() where id = old.photo_id and owner_kind = 'wake'", M, "la foto que se va queda para salir del almacén");
  // (6) Conducta.
  conductaAparte(falla);
  const ba = sinComent(V).slice(sinComent(V).indexOf("export async function barrerVelorios")); if (/flag_en_ciudad|FLAG_VEL/.test(ba)) falla(G, V, 0, "cerrar y borrar no dependen del interruptor");
  // La copia de revisión: la saca el barrido de huérfanas, bajo su candado, porque la fila quedó purgada (conducta de decidir, con el código de verdad).
  const AH = "apps/web/lib/almacen-huerfanas.ts"; if (!/PREFIJOS: readonly string\[\] = \[[^\]]*"privado\/rev\/"[^\]]*\];/.test(sinComent(AH)) || !/sacarCopiaRevision\(f!\.uuid, \{ sinFilaViva: dec\.d === "sacar" \}\)/.test(sinComent(AH)) || !/\["almacenHuerfanas", async/.test(sinComent(B))) falla(G, AH, 0, "la copia de revisión de una foto borrada la saca el barrido de huérfanas");
  // La campana no enseña ni cuenta un aviso vaciado.
  const CA = "apps/web/lib/avisos.ts"; if (!/const VISIBLE_AVISO = `n\.title <> '' and \(/.test(sinComent(CA))) falla(G, CA, 0, "un aviso vaciado al cerrar no se ve ni se cuenta en la campana");
  // (7)
  if (!/\["velorios", async \(\) => \(await import\("\.\/velorio"\)\)\.barrerVelorios\(\)\]/.test(sinComent(B))) falla(G, B, 0, "el barrido corre los avisos de velorio");
  const mapa = JSON.parse(readFileSync(J, "utf8")), rls = JSON.parse(readFileSync(RL, "utf8"));
  for (const t of TABLAS) { if (!mapa.tablas?.[t] && !mapa.sinPersona?.[t]) falla(G, J, 0, `${t} no está en el mapa de datos`); if (!rls.activas?.[t]) falla(G, RL, 0, `${t} no está en la lista de RLS`); }
  if (rls.activas?.wake_consents_kept?.politica !== "sistema" || rls.activas?.wake_removals?.politica !== "sistema") falla(G, RL, 0, "lo que queda del permiso y las peticiones los ve solo el equipo");
}

async function conducta(falla) {
  try {
    const L = createRequire(AQUI)("../../pruebas/lib/ts-servidor.cjs"), Qs = [], fuera = [];
    const q = async (_a, t, v) => { Qs.push([t, v]); if (/select w\.id::text from wake_notices/.test(t)) return { rows: v[0].length ? [] : [{ id: "a" }] }; if (/velorio_cerrar/.test(t)) return { rows: [{ v: true }] };
      if (/from media m where m\.owner_kind = 'wake'/.test(t)) return { rows: v[0].length ? [] : [{ id: "f", url: "/api/medios/privada/f", w: null, var_widths: [320], rev_llave: "privado/rev/f.jpg" }] };
      if (/velorio_por_avisar/.test(t)) return { rows: [{ n: "a", u: "u", antes: 0, cancelado: false }] }; return { rows: [], rowCount: 1 }; };
    const X = L.cargarApp(V, { "apps/web/lib/acceso-db.ts": { qAcceso: q, txAcceso: q }, "apps/web/lib/db.ts": { db: () => ({ query: async (t, v) => { Qs.push([t, v]); return { rows: [{ v: true }], rowCount: 1 }; } }), tx: async (fn) => fn({ query: async (t, v) => { Qs.push([t, v]); return { rows: [{ x: false }], rowCount: 1 }; } }) }, "apps/web/lib/fotos-privadas.ts": { urlPrivada: String, llaveDeUrl: () => "privado/o/f.jpg", borrarConVariantes: async (l, w, a) => { fuera.push([l, a]); } },
      "apps/web/lib/medios.ts": { mediosListos: () => true }, "apps/web/lib/avisos.ts": { avisar: async () => false } });
    await X.barrerVelorios();
    const hay = (re) => Qs.some(([t]) => re.test(t));
    if (!hay(/velorio_cerrar\(\$1::uuid\)/)) falla(G, V, 0, "el barrido cierra lo vencido");
    if (fuera[0]?.[0] !== "privado/o/f.jpg" || fuera[0]?.[1]?.[0] !== 320 || !hay(/update media set status = 'removed'[^`]*url = 'privado\/borrada', rev_llave = null, purged_at = now\(\)/)) falla(G, V, 0, "la foto sale con sus variantes, y su fila queda purgada");
    if (!hay(/velorio_olvidar\(\)/)) falla(G, V, 0, "el barrido olvida el permiso y la huella vencidos");
    if (!Qs.some(([t, v]) => /update wake_saves set notified = least/.test(t) && v[2] === 0)) falla(G, V, 0, "si el aviso no salió, se devuelve la marca y se reintenta");
    const id = "11111111-1111-4111-8111-111111111111", H = L.cargarApp("apps/web/lib/almacen-huerfanas.ts", { "apps/web/lib/config.ts": {}, "apps/web/lib/db.ts": {}, "apps/web/lib/barrido-uno.ts": {}, "apps/web/lib/borde.ts": {}, "apps/web/lib/fotos-revision-copia.ts": { sirveLoPublico: () => false }, "apps/web/lib/medios.ts": {},
      "apps/web/lib/fotos-privadas.ts": { llaveDeUrl: () => null, llavePrivada: (x) => `privado/o/${x}.jpg`, urlPrivada: (x) => `/api/medios/privada/${x}` } });
    const d = H.decidir({ clave: `privado/rev/${id}.jpg`, bytes: 9, fecha: new Date(0) }, Date.now(), 1, [{ id, url: "privado/borrada", purgada: true, rev_llave: null, status: "removed" }], []);
    if (d.d !== "sacar") falla(G, V, 0, `la copia de revisión de una foto purgada no saldría (${d.d})`);
  } catch (e) { falla(G, V, 0, `el barrido no corre: ${String(e?.message ?? e).split("\n")[0]}`); }
}
