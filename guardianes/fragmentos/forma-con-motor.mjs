// 22 dic · Guardián formaConMotor (contrato de formas de cobro, previo a CA-7b; docs/diseno/plan/catalogo-abierto.md). Las formas (svc_kind) que cobra cada
// categoría se escriben en UN sitio, apps/web/lib/cobro/<categoría>.ts, y son de verdad:
//   (1) cada archivo carga, está en indice.ts, y tiene motor si y solo si tiene formas;
//   (2) cada forma está en charge_kinds (migraciones), es del catálogo y se llama igual; el nombre lo trae un solo archivo;
//   (3) su motor la acepta: se carga el validador REAL y se le pasa la muestra de pruebas/cobro/<categoría>.json. La muestra dice además qué hace la forma con
//       $0 (la regla de dinero): «no» (el motor lo rechaza), «si» (puede valer $0), «siempre» (nunca lleva precio) o «aparte» (el precio sale de sus
//       datos); las tres últimas, con su porqué. Así una forma nueva que cae en una regla genérica del validador no se cuela sin que alguien lo diga;
//   (4) el motor rechaza toda forma de charge_kinds que no está en el archivo de SU categoría;
//   (5) ninguna lista de formas aceptadas vuelve a escribirse fuera: ni en las constantes de los motores y de catalogo-kinds.ts, ni en un check de la base. No
//       aplica a los subconjuntos de comportamiento (CURSO_INSC de visible-publico.ts, SHOP_KINDS, FE_FORMA, las listas del panel);
//   (6) la base lo hace cumplir y nadie lo quita: las llaves de items y service_templates, los disparadores, y la app sin escribir charge_kinds.
// Al revés: pruebas/alreves/alrevesFormaConMotor.cjs (un caso por regla).
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { cargarCobro, DIR_COBRO } from "../../scripts/catalogo/cobro.mjs";
const G = "formaConMotor";
export const NOMBRE = G;
const DM = "packages/db/migrations", INDICE = `${DIR_COBRO}/indice.ts`, CK = "apps/web/lib/catalogo-kinds.ts", M3 = "0527_formas_de_cobro_sin_checks.sql";
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* charge_kinds como queda después de todas las migraciones: { clave: { es, en, cat } }. Solo entiende la forma de la receta; otra cosa es un problema. */
function formasDeLaBase(migs, mal) {
  const K = {};
  for (const [f, t] of migs) {
    for (const m of t.matchAll(/insert into charge_kinds\b\s*(?:\(([^)]*)\))?([\s\S]*?);/gi)) {
      const cols = (m[1] ?? "").replace(/\s/g, ""), filas = m[2].replace(/^\s*values/i, "").replace(/on conflict \(key\) do nothing\s*$/i, "");
      const resto = filas.replace(/\(\s*'([a-z0-9_]+)'\s*,\s*'((?:[^']|'')*)'(?:::jsonb)?\s*(?:,\s*(true|false)\s*)?\)/gi, (_, k, n, c) => {
        try { const v = JSON.parse(n.replace(/''/g, "'")); K[k] ??= { es: v.es, en: v.en, cat: c !== "false" }; } catch { mal(f, `el nombre de «${k}» no es JSON`); }
        return "";
      });
      if (!/^key,name(,en_catalogo)?$/.test(cols) || resto.replace(/[\s,]/g, "")) mal(f, "un insert en charge_kinds va como en la receta: (key, name) values ('clave', '{\"es\": …, \"en\": …}') on conflict (key) do nothing");
    }
    for (const m of t.matchAll(/update charge_kinds\b([\s\S]*?);/gi)) {
      const k = /where key = '([a-z0-9_]+)'\s*$/i.exec(m[1])?.[1], n = /\bname = '((?:[^']|'')*)'/i.exec(m[1])?.[1], c = /\ben_catalogo = true\b/i.test(m[1]);
      if (!k || !K[k] || (n === undefined && !c)) { mal(f, "un update de charge_kinds cambia una clave que existe, con «where key = '…'», su name o en_catalogo = true"); continue; }
      if (n !== undefined) try { const v = JSON.parse(n.replace(/''/g, "'")); K[k] = { ...K[k], es: v.es, en: v.en }; } catch { mal(f, `el nombre de «${k}» no es JSON`); }
      if (c) K[k].cat = true;
    }
  }
  return K;
}
/* Cómo se llama cada validador. Uno nuevo con la firma (k, cents, a) no necesita estar aquí. */
const LLAMAR = {
  limpiarOficio: (mod, cat, k, x) => { const r = mod.limpiarOficio(mod.rubroDe(cat), { k, cents: x.cents, dur: x.dur, a: x.a }); return r.ok ? { ok: true, ...r.v } : r; },
  limpiarSP: (mod, cat, k, x) => mod.limpiarSP(mod.rubroSvc(cat), k, x.cents, x.a),
  limpiarInsc: (mod, cat, k, x) => mod.limpiarInsc(k, x.cents, x.a, mod.rubroSvc(cat)),
  limpiarFe: (mod, cat, k, x) => mod.limpiarFe(k, x.cents, x.a, x.fun === true),
};

export function formaConMotor({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  let C;
  try { C = cargarCobro(resolve(".")); } catch (e) { return falla(G, DIR_COBRO, 0, `las formas de cobro no cargan: ${String(e?.message ?? e).split("\n")[0]}`); }
  const migs = readdirSync(DM).filter((f) => f.endsWith(".sql")).sort().map((f) => [`${DM}/${f}`, readFileSync(`${DM}/${f}`, "utf8").replace(/--[^\n]*/g, "")]);
  const K = formasDeLaBase(migs, (f, que) => falla(G, f, 0, que));

  // (1) y (2)
  const arch = Object.entries(C.porArchivo).map(([n, c]) => ({ n, f: `${DIR_COBRO}/${n}.ts`, ...c })), nombra = {};
  if (!igual(C.COBROS.map((c) => c.cat).sort(), arch.map((c) => c.cat).sort()) || new Set(arch.map((c) => c.cat)).size !== arch.length)
    falla(G, INDICE, 0, "indice.ts junta todos los archivos de lib/cobro, uno por categoría y una sola vez");
  for (const c of arch) {
    if (new Set(c.kinds).size !== c.kinds.length) falla(G, c.f, 0, "una forma repetida en kinds");
    if (!!c.motor !== c.kinds.length > 0) falla(G, c.f, 0, "tiene motor si y solo si tiene formas: una forma sin quien la guarde y la cobre no se ofrece");
    for (const k of c.kinds) {
      if (!K[k]) falla(G, c.f, 0, `la forma «${k}» no está en charge_kinds: falta su insert en una migración`);
      else if (!K[k].cat) falla(G, c.f, 0, `la forma «${k}» no es del catálogo (en_catalogo = false): la base la rechaza en plantillas y perfiles`);
    }
    for (const [k, v] of Object.entries(c.etiquetas)) {
      if (!c.kinds.includes(k)) falla(G, c.f, 0, `etiqueta de «${k}», que no es una forma de esta categoría`);
      if (nombra[k]) falla(G, c.f, 0, `«${k}» ya la nombra ${nombra[k]}: el nombre lo trae un solo archivo`);
      nombra[k] = c.f;
      if (K[k] && (v.es !== K[k].es || v.en !== K[k].en)) falla(G, c.f, 0, `«${k}» se llama distinto en charge_kinds («${K[k].es}» / «${K[k].en}»)`);
    }
  }
  for (const c of arch) for (const k of c.kinds) if (!nombra[k]) falla(G, c.f, 0, `la forma «${k}» no tiene etiqueta ES/EN: el Super Admin mostraría la clave`);

  // (3) y (4) · el validador real de cada motor, con la base de mentira (aquí no se consulta nada).
  const L = createRequire(import.meta.url)("../../pruebas/lib/ts-servidor.cjs"), mods = new Map();
  const db = { db: () => { throw new Error("un validador no consulta la base"); }, tx: () => { throw new Error("un validador no consulta la base"); } };
  for (const c of arch.filter((x) => x.motor && x.kinds.length)) {
    const [ruta, fn] = c.motor.split("#"), MU = `pruebas/cobro/${c.n}.json`;
    if (!existsSync(ruta)) { falla(G, c.f, 0, `su motor no existe: ${ruta}`); continue; }
    if (!mods.has(ruta)) { try { mods.set(ruta, L.cargarApp(ruta, { "apps/web/lib/db.ts": db })); } catch (e) { mods.set(ruta, null); falla(G, ruta, 0, `el motor no carga: ${String(e?.message ?? e).split("\n")[0]}`); } }
    const mod = mods.get(ruta);
    if (!mod) continue;
    if (typeof mod[fn] !== "function") { falla(G, c.f, 0, `su motor no exporta ${fn}`); continue; }
    if (!existsSync(MU)) { falla(G, MU, 0, `falta la muestra de cada forma de ${c.cat}`); continue; }
    const M = JSON.parse(readFileSync(MU, "utf8")), pasar = (k, x) => { try { return (LLAMAR[fn] ?? ((m, _c, k2, y) => m[fn](k2, y.cents, y.a)))(mod, c.cat, k, { a: {}, ...x }); } catch (e) { return { ok: false, es: `lanza: ${e.message}` }; } };
    for (const k of Object.keys(M)) if (!c.kinds.includes(k)) falla(G, MU, 0, `muestra de «${k}», que no es una forma de ${c.cat}`);
    for (const k of c.kinds) {
      const m = M[k], en = m?.entrada ?? k;
      if (!m?.va || !["no", "si", "siempre", "aparte"].includes(m.cero)) { falla(G, MU, 0, `«${k}» no tiene su muestra (va) y lo que hace con $0 (cero: no, si, siempre o aparte)`); continue; }
      const r = pasar(en, m.va), r0 = pasar(en, { ...m.va, cents: 0 }), da = m.cero === "siempre" ? 0 : m.da ?? m.va.cents;
      if (!r.ok || r.k !== k) { falla(G, c.f, 0, `${fn} no acepta «${k}» de ${c.cat}: ${r.ok ? `guarda «${r.k}»` : r.es}`); continue; }
      if (r.cents !== da || (m.cero !== "siempre" && !(da > 0))) falla(G, MU, 0, `«${k}»: ${fn} guarda ${r.cents} y la muestra dice ${da}`);
      const real = r.cents === 0 ? "siempre" : !r0.ok ? "no" : r0.cents > 0 ? "aparte" : "si";
      if (m.cero !== real) falla(G, MU, 0, `«${k}» sin regla de dinero clara: a $0 el motor hace «${real}» y la muestra dice «${m.cero}»`);
      if (m.cero !== "no" && !(String(m.por ?? "").trim().length > 9)) falla(G, MU, 0, `«${k}» puede guardarse a $0 y la muestra no dice por qué (por)`);
      if (m.cero === "aparte" && !m.mal?.length) falla(G, MU, 0, `«${k}» saca el precio de sus datos: la muestra trae al menos una sin ellos que el motor rechaza (mal)`);
      for (const x of m.mal ?? []) if (pasar(en, x).ok) falla(G, MU, 0, `«${k}»: ${fn} acepta una muestra que tiene que rechazar (${JSON.stringify(x)})`);
    }
    const deMas = Object.keys(K).filter((k) => !c.kinds.includes(k) && Object.values(M).some((m) => m?.va && pasar(k, m.va).ok));
    if (deMas.length) falla(G, ruta, 0, `${fn} acepta en ${c.cat} formas que no están en ${c.f}: ${deMas.join(", ")}`);
  }

  // (5) Ninguna otra lista. Una constante de estos archivos cuyas cadenas son TODAS formas (dos o más) es una lista de formas (KINDS_EDU, tipos de negocio, no).
  for (const f of new Set([CK, "apps/web/lib/inscripciones-comun.ts", "apps/web/lib/oficios.ts", "apps/web/lib/servicios.ts", ...arch.filter((c) => c.motor).map((c) => c.motor.split("#")[0])])) {
    if (!existsSync(f)) continue;
    for (const m of sinComent(f).matchAll(/\b(?:const|let|var)\s+(\w*(?:KIND|FORMA)\w*)\b[^=;]*=(?!>)([^;]*);/g)) {
      const ks = [...m[2].matchAll(/["'`]([^"'`]*)["'`]/g)].map((x) => x[1]);
      if (ks.length > 1 && ks.every((k) => K[k])) falla(G, f, 0, `${m[1]} vuelve a escribir la lista de formas (${ks.slice(0, 4).join(", ")}…): sale de lib/cobro/<categoría>.ts`);
    }
  }
  if (!/export const KINDS_CAT\b[^=]*= Object\.fromEntries\(COBROS\.map\(\(c\) => \[c\.cat, c\.kinds\]\)\);/.test(sinComent(CK))) falla(G, CK, 0, "KINDS_CAT sale entera de lib/cobro/indice.ts (COBROS)");
  for (const [f, t] of migs.filter(([x]) => x.slice(DM.length + 1) > M3)) {
    const u = t.replace(/\s+/g, " ").toLowerCase();
    if (/check \(+ ?(\w+ is null or )?svc_kind (= any|in\b)|\bkinds <@/.test(u)) falla(G, f, 0, "una lista de formas en un check: agregar una forma es un insert en charge_kinds, no rehacer un check (el último que lo rehace borra lo del otro carril)");
    // (6)
    if (/drop constraint (if exists )?(items|service_templates)_svc_kind_fk|(drop|disable) trigger (if exists )?(subcategory_profiles_formas|service_templates_forma|charge_kinds_fija)\b|grant [^;]*\bon (table )?(public\.)?charge_kinds\b|create or replace function (public\.)?charge_kinds_(fija|del_catalogo)\b/.test(u))
      falla(G, f, 0, "quita o cambia lo que hace cumplir las formas de cobro (llaves, disparadores o permisos de charge_kinds)");
  }
  const todo = migs.filter(([x]) => /\/052[567]_/.test(x)).map(([, t]) => t.replace(/\s+/g, " ")).join(" ");
  for (const [que, re] of [["la llave de items", /alter table items validate constraint items_svc_kind_fk;/], ["la llave de service_templates", /alter table service_templates validate constraint service_templates_svc_kind_fk;/],
    ["el disparador de los perfiles", /create trigger subcategory_profiles_formas before insert or update of kinds on subcategory_profiles for each row execute function charge_kinds_del_catalogo\(\);/],
    ["el disparador de las plantillas", /create trigger service_templates_forma before insert or update of svc_kind on service_templates for each row execute function charge_kinds_del_catalogo\(\);/],
    ["que una clave no se borre ni cambie", /create trigger charge_kinds_fija before update or delete on charge_kinds for each row execute function charge_kinds_fija\(\);/],
    ["que la app no escriba charge_kinds", /revoke insert, update, delete on charge_kinds from tolatino_app;/]]) if (!re.test(todo)) falla(G, `${DM}/${M3}`, 0, `falta ${que} (0525 a 0527)`);
}
