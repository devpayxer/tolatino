#!/usr/bin/env node
/* 18 dic · Catálogo por subcategoría: de packages/db/catalogo/<categoría>.json sale la migración de contenido (familias, perfiles y sugeridos).
   CA-2b (21 dic, plan «catalogo-abierto») · Sirve a CUALQUIER categoría: el archivo dice su «categoria» (NEG-<CAT>) y lo que acepta sale de
   apps/web/lib/cobro/<categoría>.ts (formas de cobrar) y apps/web/lib/catalogo-kinds.ts (claves de ask y de biz_fields). Determinista y sin red. Valida antes
   de escribir (falla con el detalle):
     · familias (opcional): [{key ^[a-z0-9_]{2,40}$, es 2–40, en ≤ 40}] → catalog_families (0519). Las familias válidas de un perfil son las del JSON
       más las que ya cargó una migración para esa categoría (Auto: las 10 de 0519);
     · subcategoría NEG-<CAT>-NN de la semilla, familia de su categoría, botón de la lista cerrada, formas de cobrar dentro de las de su categoría
       (vacío solo donde la categoría lo admite), «ask» solo con las claves de su categoría y valores cerrados (pq: flota o traslado, 0499),
       biz_fields de su categoría y equipo;
     · cada sugerido: key único en su subcategoría (^[a-z0-9_]{2,40}$), nombre ES 2–60 y EN ≤ 60, descripción ≤ 200. Un SERVICIO (sin «module» o
       module "svc"): forma de cobrar dentro de los kinds de su subcategoría, duración 5–480 o nula, attrs solo con las claves y valores de
       attrs-plantilla.ts (los de la base, 0535) y con lo que su motor exige (`pide`, lib/cobro), «w» válido, la forma en Iglesias (fuera.forma), máximo 3 preguntas {es, en}. Un PRODUCTO (module "menu" o "shop", según main_module y allowed_modules de su
       categoría en la semilla): unit y shop_kind de los checks de items (0022, 0064; «peso» = por libra), sin kind, duración, attrs ni preguntas.
   «coordina»: true = se coordina por teléfono. Sin precio: el precio lo pone el negocio.
   CA-7a, porción H (22 dic) · Lo demás que trae la lista (columnas de la 0528), solo si el archivo lo trae (auto.json sigue generando la 0502 al byte):
     · «control» {grupo: normal | permiso | abogado, porque, aviso, permiso: {license_kind_propuesta}}: lo que no es normal se escribe APAGADO (status off) con su
       motivo; la clase de permiso tiene que tener nombre en PERMISO_ETIQ (catalogo-sub-comun.ts). «apagado_abogado» (dentro de subcategoria.fuera, y arriba con sus
       subcategorías) entra igual, apagado: no se omite;
     · «control» de la subcategoría {grupo: permiso, permiso}: va a subcategory_profiles (control, license_need; 0533).
     · «fuera»: seccion, alias (separados por coma), marcas (lib/marcas; 18+, 21+ y edad21 van a age_min), grupos (las opciones, con la forma de items.svc_opts y sin precio; se guardan, no se
       copian al negocio) y forma (Iglesias). El inglés que la lista no trae (motivos, opciones) vive en scripts/catalogo/en/<categoría>.json: si falta, falla.
     · «fuera.preguntas_en_espera»: preguntas aprobadas que NO se cargan porque el guardián plantillaSinDireccion las rechaza en lo que se cotiza (llegan a varios
       negocios antes de elegir). Se quedan en la lista, tal cual, hasta que se decida; la migración dice cuántas son.
     · «fuera.key_de_la_lista»: la clave con que vino en la lista cuando aquí tiene otra (el guardián ninosSinDatosSensibles lee «diagnostico_de» como un dato médico).
       La clave no se ve; una versión nueva de la lista tiene que conservar la de aquí o el sugerido entraría dos veces (la carga compara por clave).
   CA-7a, porción C (22 dic; docs/diseno/plan/ca7a-c.md; columnas de la 0571):
     · una clave que el generador no conoce detiene la carga, en cualquier nivel (claves.mjs; las que se ignoran a propósito están ahí con su motivo);
     · un producto trae clase_impuesto (con clase_impuesto_duda, la clase queda nula y la propuesta va a tax_class_guess) y sus reglas en fuera.marcas_porcion_c (ebt, tienda, tabaco,
       alcohol:<clase>), que van a su columna (lib/marcas/reglas.ts, columnasDeReglas);
     · fuera.forma_lista: bandeja, caja y desde entran como un producto normal; medida y cita son shop_kind serv (solo en la tienda); lb (ropa por libra) pasa a serv, unidad u y «(por libra)»
       en el nombre; cotiza y renta entran apagadas con su motivo (hold_reason), igual que una barra con varias clases de alcohol;
     · una subcategoría entera de permiso o de abogado va a subcategory_controls (0570), tenga perfil o no;
     · las opciones guardan si el grupo es obligatorio («ob») y si es la talla («talla»).
   Ninguna migración de contenido enciende la categoría (catalog_on): la enciende el fundador en el Super Admin.
   Corregir lo que ya está servido (un nombre, una descripción, una pregunta, una familia) NO se hace aquí: la migración solo inserta lo que falta
   («on conflict … do nothing» no corrige lo ya cargado), así que la corrección va como UPDATE en una migración aparte, escrita a mano y con su vuelta atrás.
   La migración se llama NNNN_catalogo_<nombre>_v<version>.sql (NNNN: el siguiente número libre, saltando los reservados de scripts/estado.mjs). Una
   migración servida no se edita: si ya existe la de esa versión y el contenido cambió, falla (sube «version» en el JSON).
   Uso: node scripts/catalogo/generar.mjs [auto]                 escribe (o confirma) la migración
        node scripts/catalogo/generar.mjs [auto] --revisar        solo valida y compara (sale con 1 si algo no cumple)
        node scripts/catalogo/generar.mjs --fuente <ruta.json> --sql   valida y escribe el SQL en la salida, SIN migración (lo usan las pruebas:
                                                                     pruebas/catalogo/prueba.json se aplica solo en la base de pruebas) */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { siguienteMigracion } from "../estado.mjs";
import { cargarCobro, cargarPuro, cargarMarcas } from "./cobro.mjs";
import { clavesDesconocidas, INGLES_CLAVES, LISTA_CLAVES } from "./claves.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DM = join(RAIZ, "packages/db/migrations");
const args = process.argv.slice(2), revisar = args.includes("--revisar"), soloSql = args.includes("--sql");
const iF = args.indexOf("--fuente"), fuenteArg = iF >= 0 ? args[iF + 1] : null;
const libres = args.filter((a, i) => !a.startsWith("--") && !(iF >= 0 && i === iF + 1));
const rubro = fuenteArg ? basename(fuenteArg).replace(/\.json$/, "") : libres[0] ?? "auto";
if (!/^[a-z]+$/.test(rubro)) throw new Error(`nombre inválido: ${rubro}`);
if (fuenteArg && !soloSql) throw new Error("--fuente solo con --sql: un archivo fuera de packages/db/catalogo no hace migraciones");

const CTAS = ["reservar", "cotizar", "pedir", "llamar", "piezas"];
const ASK3 = ["veh", "vin", "fotos", "ubic"], ASKB = ["sintomas", "seguro"], W = ["espera", "deja", "ambos", "dom", "call"];
const PQ = ["flota", "traslado"]; // ask.pq: la misma regla que subcategory_profiles_ask_check (0499)
const UNIDADES = ["u", "lb", "hora", "dia", "semana", "mes", "persona"], SHOP_KINDS = ["peso", "unid", "plato", "talla", "plan", "serv"]; // items (0022, 0064)
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");

// ── Lo que acepta cada categoría: las formas de cobro, cargadas de apps/web/lib/cobro/<categoría>.ts (cobro.mjs); ask y biz_fields, de catalogo-kinds.ts ──
const COBROS = cargarCobro(RAIZ).COBROS, KINDS_CAT = Object.fromEntries(COBROS.map((c) => [c.cat, c.kinds]));
const ck = leer("apps/web/lib/catalogo-kinds.ts");
function resolver(nom) { // una lista de catalogo-kinds.ts (ASK_AUTO, ASK_COMUN)
  const m = new RegExp(`export const ${nom} = \\[([^\\]]*)\\]`).exec(ck);
  if (!m) throw new Error(`no encuentro ${nom} en apps/web/lib/catalogo-kinds.ts`);
  return [...m[1].matchAll(/"([a-z_]+)"/g)].map((x) => x[1]);
}
const ternario = (fn) => { const m = new RegExp(`export const ${fn} = \\(cat: string\\)[^=]*=> \\(?cat === "(NEG-[A-Z]+)" \\? ([^:]+) : ([^;)]+)\\)?;`).exec(ck); if (!m) throw new Error(`no encuentro ${fn} en catalogo-kinds.ts`); return { cat: m[1], si: m[2].trim(), no: m[3].trim() }; };
const ASK_CAT = ternario("askDe"), BIZ_CAT = ternario("bizDe"), MIN_CAT = ternario("kindsMinDe");

// Las claves de attrs y la regla de cada una, de attrs-plantilla.ts (las mismas de la base, 0535); las de biz_fields de Auto, de ESP (catalogo-auto-comun.ts).
const { CLAVES_ATTRS, malAttrs } = cargarPuro(RAIZ, "apps/web/lib/attrs-plantilla.ts");
const espTxt = /export const ESP: Record<string, EspClave> = \{([\s\S]*?)\n\};/.exec(leer("apps/web/lib/catalogo-auto-comun.ts"))?.[1];
if (!espTxt) throw new Error("no encuentro ESP en apps/web/lib/catalogo-auto-comun.ts");
const ESP = [...espTxt.matchAll(/^\s{2}([a-z0-9_]+): \{/gm)].map((m) => m[1]);
const valorDe = (e) => (e === "Object.keys(ESP)" ? ESP : e === "[]" ? [] : /^\d+$/.test(e) ? Number(e) : resolver(e));
const reglas = (cat) => ({ kinds: KINDS_CAT[cat] ?? [], ask: valorDe(cat === ASK_CAT.cat ? ASK_CAT.si : ASK_CAT.no), biz: valorDe(cat === BIZ_CAT.cat ? BIZ_CAT.si : BIZ_CAT.no),
  min: valorDe(cat === MIN_CAT.cat ? MIN_CAT.si : MIN_CAT.no), ...(({ pide, formas }) => ({ pide, formas }))(COBROS.find((c) => c.cat === cat) ?? {}) });

// Las subcategorías y los módulos de cada categoría, de la semilla del catálogo; las familias ya cargadas, de las migraciones.
const semilla = leer("packages/db/seeds/catalogo.sql");
const SUBS = new Set([...semilla.matchAll(/'(NEG-[A-Z]+-\d{2,3})'/g)].map((m) => m[1]));
const MODS = Object.fromEntries([...semilla.matchAll(/values \('(NEG-[A-Z]+)', \d+, '[^']*'::jsonb, '[^']*'::jsonb, '[^']*', '[^']*'::jsonb, '(\[[^\]]*\])'::jsonb, '([a-z]+)'/g)]
  .map((m) => [m[1], { mods: JSON.parse(m[2]), main: m[3] }]));
const yaCargadas = (cat) => new Set(readdirSync(DM).filter((f) => f.endsWith(".sql")).flatMap((f) =>
  [...readFileSync(join(DM, f), "utf8").matchAll(new RegExp(`\\('${cat}', '([a-z0-9_]{2,40})', +\\d+, +'\\{"es"`, "g"))].map((m) => m[1])));

const fuente = fuenteArg ? resolve(fuenteArg) : join(RAIZ, `packages/db/catalogo/${rubro}.json`);
const d = JSON.parse(readFileSync(fuente, "utf8"));
const errores = [];
const mal = (donde, que) => errores.push(`${donde}: ${que}`);
const bi = (v, min, max) => v && typeof v === "object" && typeof v.es === "string" && v.es.trim().length >= min && v.es.length <= max && (v.en === undefined || (typeof v.en === "string" && v.en.length <= max));
const cat = String(d.categoria ?? "");
for (const [donde, k] of clavesDesconocidas(LISTA_CLAVES, d)) mal(donde, `«${k}» es una clave que el generador no conoce: se carga, o entra en scripts/catalogo/claves.mjs con el motivo de ignorarla`);
// CA-7a · Lo de «abogado» entra apagado, en su subcategoría: lo de dentro (subcategoria.fuera.apagado_abogado) y lo de arriba (apagado_abogado.subcategorias; si
// la subcategoría no está en la lista, sus sugeridos entran sin perfil: nadie los usa).
const deAbogado = (ts, w) => (Array.isArray(ts) ? ts : (mal(w, "apagado_abogado tiene que ser una lista"), [])).map((t) => (t?.control?.grupo === "abogado" ? t : (mal(`${w} · ${t?.key}`, "en apagado_abogado, control.grupo es «abogado»"), t)));
if (Array.isArray(d.subcategorias)) {
  d.subcategorias = d.subcategorias.map((s) => (s?.fuera?.apagado_abogado && Array.isArray(s.servicios) ? { ...s, servicios: [...s.servicios, ...deAbogado(s.fuera.apagado_abogado, s.id)] } : s));
  if (d.apagado_abogado != null && !Array.isArray(d.apagado_abogado.subcategorias)) mal("apagado_abogado", "arriba trae sus subcategorias");
  for (const x of d.apagado_abogado?.subcategorias ?? []) {
    const ts = deAbogado(x.servicios ?? [], x.id), s = d.subcategorias.find((y) => y.id === x.id);
    if (s) s.servicios = [...s.servicios, ...ts]; else d.subcategorias.push({ ...x, servicios: ts, sinPerfil: true });
  }
}
const rEn = join(RAIZ, `scripts/catalogo/en/${rubro}.json`), EN = existsSync(rEn) ? JSON.parse(readFileSync(rEn, "utf8")) : {};
for (const [donde, k] of clavesDesconocidas(INGLES_CLAVES, EN)) mal(`scripts/catalogo/en/${rubro}.json, ${donde}`, `«${k}» es una clave que el generador no conoce`);
const comun = leer("apps/web/lib/catalogo-sub-comun.ts");
const claves = (nom) => { const m = new RegExp(`export const ${nom}: Record<string, Bi2> = \\{([\\s\\S]*?)\\n\\};`).exec(comun)?.[1]; if (!m) throw new Error(`no encuentro ${nom} en apps/web/lib/catalogo-sub-comun.ts`); return [...m.matchAll(/^\s{2}([a-z0-9_]+): \{/gm)].map((x) => x[1]); };
const { claveDeMarca, reglaDeMarca, columnasDeReglas, EDAD_DE_MARCA } = cargarMarcas(RAIZ);
const PERMISOS = claves("PERMISO_ETIQ"), FORMAS = ["gratis", "don", "tot", "curso"];
// Las clases de impuesto (service_templates.tax_class, 0571) y las formas de la lista de un producto: lo que cada una quiere decir aquí.
const IMPUESTOS = ["ropa", "comida_preparada", "comida_casa", "bebida_azucarada", "general", "exento"], FORMAS_LISTA = ["bandeja", "caja", "desde", "medida", "cita", "lb", "cotiza", "renta"];
/* Por qué un sugerido entra apagado aunque nadie lo controle (hold_reason): la app todavía no lo puede vender como es. La base no deja encenderlo con el motivo puesto. */
const ESPERA = {
  cotiza: { es: "Se cotiza según el pedido y la app todavía no cotiza comida. Queda apagado hasta que exista esa forma.", en: "It’s quoted per order and the app doesn’t quote food yet. It stays off until that option exists." },
  renta: { es: "Se renta por día y la app lo vendería como un producto. Queda apagado hasta que la renta de equipos tenga su lugar.", en: "It’s rented by the day and the app would sell it as a product. It stays off until equipment rental has its own place." },
  barra: { es: "Es una barra con varias clases de alcohol, y la app vende cada bebida con una sola clase y sus mililitros. Queda apagada.", en: "It’s a bar with several kinds of alcohol, and the app sells each drink with a single kind and its volume. It stays off." },
};
const NADA_PROD = { ebt: false, tienda: false, restringido: null, alcohol: null, imp: null, duda: null, espera: null };
/* Lo propio de un plato o producto (0571): sus reglas, su clase de impuesto y su forma. Cambia el sugerido en su sitio cuando la forma lo pide (la ropa por libra). */
function producto(s, t, q, x) {
  const f = t.fuera ?? {}, p = { ...NADA_PROD }, forma = f.forma_lista ?? null;
  if (f.marcas_porcion_c != null && !Array.isArray(f.marcas_porcion_c)) { mal(q, "marcas_porcion_c es una lista"); return p; }
  const c = columnasDeReglas((f.marcas_porcion_c ?? []).map(String));
  if (c.mala) mal(q, `marcas_porcion_c: «${c.mala}» no es ebt, tienda, tabaco ni alcohol con su clase`);
  Object.assign(p, { ebt: c.ebt, tienda: c.tienda, restringido: c.restringido, alcohol: c.alcohol });
  if (c.edad !== x.edad) mal(q, c.edad ? "tabaco y alcohol llevan su marca 21+" : `un producto con ${x.edad} años dice por qué en marcas_porcion_c (tabaco o alcohol)`);
  if (!IMPUESTOS.includes(t.clase_impuesto)) mal(q, `clase_impuesto «${t.clase_impuesto}» fuera de ${IMPUESTOS.join(", ")}`);
  if (t.clase_impuesto_duda != null && !(typeof t.clase_impuesto_duda === "string" && t.clase_impuesto_duda.trim())) mal(q, "clase_impuesto_duda dice cuál es la duda");
  p[t.clase_impuesto_duda ? "duda" : "imp"] = t.clase_impuesto ?? null;
  if (forma !== null && !FORMAS_LISTA.includes(forma)) mal(q, `forma_lista «${forma}» fuera de ${FORMAS_LISTA.join(", ")}`);
  if (["medida", "cita"].includes(forma) && t.shop_kind !== "serv") mal(q, `la forma «${forma}» es un servicio en la tienda (shop_kind serv)`);
  if (forma === "lb") {
    if (t.module !== "shop") mal(q, "la forma «lb» es de la tienda; un plato por libra lleva unit lb");
    Object.assign(t, { shop_kind: "serv", unit: "u", es: `${t.es} (por libra)`, en: `${t.en} (per pound)` });
  }
  if (t.shop_kind === "serv") p.tienda = true;
  if (p.ebt && !(cat === "NEG-MERC" && ["peso", "unid"].includes(t.shop_kind))) mal(q, "EBT solo va en productos de Mercados, por libra o por unidad");
  const k = forma === "cotiza" || forma === "renta" ? forma : p.restringido === "alcohol" && !p.alcohol ? "barra" : null;
  if (k) { p.espera = ESPERA[k]; x.status = "off"; }
  return p;
}
/* Lo que la lista trae además de lo de siempre, listo para sus columnas (0528); anota en `mal` lo que no cumple. */
function extra(s, t, q) {
  const f = t.fuera ?? {}, c = t.control ?? {}, control = c.grupo ?? "normal", x = { control, status: control === "normal" ? "on" : "off", motivo: null, permiso: null, seccion: null, opts: [], alias: [], marcas: [], edad: 0, aviso: c.aviso ?? f.aviso ?? null, forma: f.forma ?? (t.kind && R.formas?.[t.kind] === t.kind ? t.kind : null) };
  if (!["normal", "permiso", "abogado"].includes(control)) mal(q, `control.grupo «${control}» fuera de normal, permiso, abogado`);
  if (control !== "normal") {
    x.motivo = { es: String(c.porque ?? ""), en: EN.motivos?.[c.porque] ?? "" };
    if (!(bi(x.motivo, 5, 400) && x.motivo.en.length >= 5)) mal(q, `falta el motivo (control.porque, 5–400) o su inglés en scripts/catalogo/en/${rubro}.json (motivos)`);
  }
  if (control === "permiso") {
    x.permiso = c.permiso?.license_kind_propuesta ?? null;
    if (!PERMISOS.includes(x.permiso)) mal(q, `la clase de permiso «${x.permiso}» no tiene nombre en PERMISO_ETIQ (${PERMISOS.join(", ")})`);
  }
  if (x.aviso !== null && !(bi(x.aviso, 5, 400) && (x.aviso.en ?? "").length >= 5)) mal(q, "el aviso (control.aviso o fuera.aviso): {es, en} de 5 a 400");
  if (f.seccion != null) {
    const z = (s.fuera?.secciones ?? []).find((y) => y.es === f.seccion);
    x.seccion = { es: String(f.seccion), en: z?.en ?? "" };
    if (!z || !bi(x.seccion, 2, 40)) mal(q, `la sección «${f.seccion}» no está en las de su subcategoría (fuera.secciones), o no va de 2 a 40`);
  }
  if (f.grupos != null) {
    const prod = (t.module ?? "svc") !== "svc";
    if (!Array.isArray(f.grupos) || f.grupos.length > 3) mal(q, "hasta 3 grupos de opciones");
    else x.opts = f.grupos.map((g) => {
      const G = d.fuera?.grupos?.[g.k], ops = typeof G?.op === "string" ? G.op.split(", ").map((es) => ({ es, en: EN.opciones?.[es] ?? "" })) : G?.op ?? [];
      if (!G) mal(q, `el grupo «${g.k}» no está en fuera.grupos`);
      else if (ops.length < 2 || ops.length > 9) mal(q, `el grupo «${g.k}» lleva de 2 a 9 opciones`);
      for (const o of ops) if (!bi(o, 1, 60) || !o.en) mal(q, `la opción «${o.es}» del grupo «${g.k}» no tiene su inglés (scripts/catalogo/en/${rubro}.json, opciones)`);
      if (g.op != null && JSON.stringify(typeof g.op === "string" ? g.op.split(", ") : g.op) !== JSON.stringify(ops.map((o) => o.es))) mal(q, `las opciones de «${g.k}» no son las de fuera.grupos`);
      // Un grupo que salió de otro («de») es tan obligatorio como ese. La talla (t_…, o n_… para el número del zapato) es la que se copia al artículo
      // (regla 8); la del colchón no lo es: cambia el precio.
      const mas = prod ? { ...(G?.ob ?? d.fuera?.grupos?.[G?.de]?.ob ? { ob: true } : {}), ...(t.module === "shop" && /^[tn]_(?!colchon)/.test(g.k) ? { talla: true } : {}) } : {};
      if (mas.talla) for (const o of ops) if (o.es.length > 16) mal(q, `la talla «${o.es}» pasa de 16 letras (item_variants.label)`);
      return { t: { es: g.es, en: g.en ?? "" }, o: ops.map((o) => ({ n: { es: o.es, en: o.en }, p: 0, m: 0 })), ...mas };
    });
  }
  if (f.alias != null) {
    x.alias = [...new Set((Array.isArray(f.alias) ? f.alias : String(f.alias).split(",")).map((a) => a.trim()).filter(Boolean))];
    if (x.alias.length > 12 || x.alias.join(" ").length > 400) mal(q, "alias: hasta 12, 400 letras en total");
  }
  // Las marcas de la lista: la edad va a su columna (age_min, la mayor), una regla de la app no es una marca (lib/marcas/reglas.ts) y las demás existen en catalog_marks.
  if (f.marcas != null && !Array.isArray(f.marcas)) mal(q, "marcas es una lista");
  else for (const m of new Set((f.marcas ?? []).map(String))) {
    const regla = reglaDeMarca(cat, m), k = claveDeMarca(cat, m);
    if (Object.hasOwn(EDAD_DE_MARCA, m)) x.edad = Math.max(x.edad, EDAD_DE_MARCA[m]);
    else if (regla) mal(q, `«${m}» no es una marca: ${regla}`);
    else if (!k) mal(q, `la marca «${m}» no existe para ${cat}: va en apps/web/lib/marcas y en catalog_marks (docs/mapas/catalogo-por-subcategoria.md, «Agregar una marca»)`);
    else if (!x.marcas.includes(k)) x.marcas.push(k);
  }
  if (x.forma !== null && !FORMAS.includes(x.forma)) mal(q, `forma «${x.forma}» fuera de ${FORMAS.join(", ")}`);
  return x;
}
const EXTRA = new Map(), PROD = new Map();
/* Una subcategoría entera en permiso (P3; subcategory_profiles.control, 0533): la clase es la que la lista propone o, si la subcategoría solo nombra la clave del
   registro (license_kind), la que la propia lista le da a esa clave en sus sugeridos. Sin clase con nombre, falla. */
const CLASE_DE = new Map();
for (const s of d.subcategorias ?? []) for (const t of s.servicios ?? []) { const p = t.control?.permiso; if (p?.license_kind && p.license_kind_propuesta) CLASE_DE.set(p.license_kind, (CLASE_DE.get(p.license_kind) ?? new Set()).add(p.license_kind_propuesta)); }
const SUB_PERMISO = new Map(), SUB_CONTROL = new Map();
/* Belleza se sirvió (0601) antes de que una subcategoría entera pudiera llevar control: el suyo (1 de permiso y 5 de abogado) llega en la 0570. Fiestas (0538) lo lleva en su
   perfil (0533), que la 0570 pasa a la tabla. Las dos son migraciones servidas; una lista nueva no entra aquí: su control va a subcategory_controls. */
const CARGADA_ANTES = new Set(["NEG-BELL"]), EN_EL_PERFIL = new Set(["NEG-FIESTA"]);
for (const s of CARGADA_ANTES.has(cat) ? [] : d.subcategorias ?? []) {
  const g = s.control?.grupo ?? "normal", p = s.control?.permiso, w = `${s.id} · control de la subcategoría`;
  if (g === "normal") continue;
  if (!["permiso", "abogado"].includes(g)) { mal(w, `«${g}» fuera de normal, permiso, abogado`); continue; }
  let clase = null;
  if (g === "permiso") {
    const de = [...(CLASE_DE.get(p?.license_kind) ?? [])];
    clase = p?.license_kind_propuesta ?? (de.length === 1 ? de[0] : null);
    if (!PERMISOS.includes(clase)) { mal(w, `la clase de permiso «${clase ?? p?.license_kind}» no tiene nombre en PERMISO_ETIQ (${PERMISOS.join(", ")})`); continue; }
  }
  if (EN_EL_PERFIL.has(cat)) { if (g === "permiso") SUB_PERMISO.set(s.id, clase); else mal(w, "el perfil no admite «abogado»: va en subcategory_controls"); continue; }
  let motivo = { es: String(s.control.porque ?? ""), en: EN.motivos?.[s.control.porque] ?? "" };
  if (g === "permiso" && cat === "NEG-PRO") motivo = null; // servida así (0602): en permiso, sin motivo. Una lista nueva no entra aquí: lo trae
  else if (!(bi(motivo, 5, 400) && motivo.en.length >= 5)) mal(w, `falta el motivo (control.porque, 5–400) o su inglés en scripts/catalogo/en/${rubro}.json (motivos)`);
  SUB_CONTROL.set(s.id, { control: g, clase, motivo });
}
if (!/^NEG-[A-Z]+$/.test(cat)) mal("categoria", `«${cat}» no es NEG-<CAT>`);
if (!MODS[cat]) mal("categoria", `«${cat}» no está en packages/db/seeds/catalogo.sql`);
if (!Number.isInteger(d.version) || d.version < 1) mal("version", "entero desde 1");
if (!Array.isArray(d.subcategorias) || !d.subcategorias.length) mal("subcategorias", "vacía");
const R = reglas(cat), MOD = MODS[cat] ?? { mods: [], main: "" };
// Los platos o productos, solo los que el panel de la categoría sabe editar: apps/web/lib/modulos-editor.ts (la misma lista de modulosDe; hallazgo G, 22 dic).
const edTxt = /export const EDITOR_PRODUCTOS[^=]*= \{([\s\S]*?)\n\};/.exec(leer("apps/web/lib/modulos-editor.ts"))?.[1];
if (!edTxt) throw new Error("no encuentro EDITOR_PRODUCTOS en apps/web/lib/modulos-editor.ts");
const EDITOR = Object.fromEntries([...edTxt.matchAll(/"(NEG-[A-Z]+)": "(menu|shop)"/g)].map((m) => [m[1], m[2]]))[cat];
const MODULOS = [...(R.kinds.length && MOD.mods.includes("svc") ? ["svc"] : []), ...(EDITOR && (EDITOR === "menu" ? MOD.main === "menu" : MOD.mods.includes("shop")) ? [EDITOR] : [])];
const familias = d.familias ?? [];
if (!Array.isArray(familias)) mal("familias", "tiene que ser una lista");
const famVistas = new Set();
(Array.isArray(familias) ? familias : []).forEach((f, i) => {
  const w = `familia ${i + 1} (${f?.key ?? "sin key"})`;
  if (!/^[a-z0-9_]{2,40}$/.test(String(f?.key ?? ""))) mal(w, "key ^[a-z0-9_]{2,40}$");
  if (famVistas.has(f?.key)) mal(w, "familia repetida");
  famVistas.add(f?.key);
  if (!bi({ es: f?.es, en: f?.en }, 2, 40)) mal(w, "nombre: es 2–40, en ≤ 40");
});
const FAMILIAS = [...new Set([...famVistas, ...yaCargadas(cat)])];
const vistos = new Set();
for (const s of d.subcategorias ?? []) {
  const id = String(s.id ?? ""), w = id || "(sin id)";
  if (!new RegExp(`^${cat}-\\d{2,3}$`).test(id)) mal(w, `el id no es ${cat}-NN`);
  if (vistos.has(id)) mal(w, "subcategoría repetida");
  if (!SUBS.has(id)) mal(w, "no existe en packages/db/seeds/catalogo.sql");
  vistos.add(id);
  if (!FAMILIAS.includes(s.familia)) mal(w, `familia «${s.familia}» fuera de las de ${cat} (${FAMILIAS.join(", ") || "ninguna"})`);
  if (!CTAS.includes(s.cta)) mal(w, `cta «${s.cta}» fuera de ${CTAS.join(", ")}`);
  if (!Array.isArray(s.kinds) || s.kinds.length < R.min) mal(w, "kinds vacío");
  for (const k of s.kinds ?? []) if (!R.kinds.includes(k)) mal(w, `kind «${k}» fuera de los de ${cat} (${R.kinds.join(", ") || "ninguno"})`);
  const ask = s.ask ?? {};
  for (const [k, v] of Object.entries(ask)) {
    if (![...ASK3, ...ASKB, "pq"].includes(k)) { mal(w, `ask.${k}: clave fuera de ${[...ASK3, ...ASKB, "pq"].join(", ")}`); continue; }
    if (!R.ask.includes(k)) { mal(w, `ask.${k}: ${cat} no pide ese dato (${R.ask.join(", ")})`); continue; }
    if (ASK3.includes(k)) { if (!["req", "opt", "no"].includes(v)) mal(w, `ask.${k} = «${v}» (req, opt o no)`); }
    else if (ASKB.includes(k)) { if (typeof v !== "boolean") mal(w, `ask.${k} va true o false`); }
    else if (k === "pq") { if (!PQ.includes(v)) mal(w, `ask.pq = «${v}» (${PQ.join(" o ")})`); }
  }
  if (!Array.isArray(s.biz_fields) || s.biz_fields.length > 20 || s.biz_fields.some((x) => !/^[a-z0-9_]{2,40}$/.test(x))) mal(w, "biz_fields: hasta 20 claves ^[a-z0-9_]{2,40}$");
  else for (const x of s.biz_fields) if (!R.biz.includes(x)) mal(w, `biz_fields: «${x}» no es de ${cat} (${R.biz.join(", ") || "ninguna"})`);
  if (!Array.isArray(s.servicios)) mal(w, "servicios tiene que ser una lista");
  if (s.edad_min !== undefined && ![18, 21].includes(s.edad_min)) mal(w, "edad_min va 18 o 21 (0600: subcategory_profiles.min_age)");
  if (s.equipo != null && !bi(s.equipo, 2, 40)) mal(w, "equipo: {es 2–40, en ≤ 40}");
  const keys = new Set();
  (Array.isArray(s.servicios) ? s.servicios : []).forEach((t, i) => {
    const q = `${w} · servicio ${i + 1} (${t.key ?? "sin key"})`;
    if (!/^[a-z0-9_]{2,40}$/.test(String(t.key ?? ""))) mal(q, "key ^[a-z0-9_]{2,40}$");
    if (keys.has(t.key)) mal(q, "key repetida en la subcategoría");
    keys.add(t.key);
    const mod = t.module ?? "svc";
    if (t.fuera || t.control || R.formas || mod !== "svc") EXTRA.set(t, extra(s, t, q));
    if (mod !== "svc") PROD.set(t, producto(s, t, q, EXTRA.get(t)));
    else for (const [k, v] of [["clase_impuesto", t.clase_impuesto], ["clase_impuesto_duda", t.clase_impuesto_duda], ["fuera.marcas_porcion_c", t.fuera?.marcas_porcion_c], ["fuera.forma_lista", t.fuera?.forma_lista]]) if (v != null) mal(q, `${k} es de un plato o producto, no de un servicio`);
    if (!bi({ es: t.es, en: t.en }, 2, 60)) mal(q, "nombre: es 2–60, en ≤ 60");
    if (t.desc != null && !(typeof t.desc === "object" && (t.desc.es ?? "").length <= 200 && (t.desc.en ?? "").length <= 200)) mal(q, "desc: {es, en} ≤ 200");
    if (!MODULOS.includes(mod)) { mal(q, `module «${mod}» fuera de los de ${cat} (${MODULOS.join(", ") || "ninguno"})`); return; }
    if (mod !== "svc") {
      const unit = t.unit ?? "u", sk = t.shop_kind ?? null;
      if (!UNIDADES.includes(unit)) mal(q, `unit «${unit}» fuera de ${UNIDADES.join(", ")}`);
      if (sk !== null && (mod !== "shop" || !SHOP_KINDS.includes(sk))) mal(q, `shop_kind «${sk}» solo en la tienda (${SHOP_KINDS.join(", ")})`);
      if (sk !== null && (sk === "peso") !== (unit === "lb")) mal(q, "shop_kind «peso» va por libra (unit lb), y por libra solo «peso»");
      if (t.kind != null || t.dur != null || (t.attrs && Object.keys(t.attrs).length) || (t.preguntas ?? []).length || t.coordina === true) mal(q, "un producto no lleva kind, dur, attrs, preguntas ni coordina");
      return;
    }
    if (t.unit != null || t.shop_kind != null) mal(q, "un servicio no lleva unit ni shop_kind");
    if (!R.kinds.includes(t.kind)) mal(q, `kind «${t.kind}» fuera de los de ${cat}`);
    else if (!(s.kinds ?? []).includes(t.kind)) mal(q, `kind «${t.kind}» fuera de los kinds de su subcategoría`);
    if (t.dur != null && !(Number.isInteger(t.dur) && t.dur >= 5 && t.dur <= 480)) mal(q, "dur: 5–480 o null");
    const a = t.attrs ?? {};
    if (typeof a !== "object" || Array.isArray(a)) mal(q, "attrs es un objeto");
    const mA = malAttrs(String(t.kind), a);
    if (mA) mal(q, mA.que === null ? `attrs.${mA.clave}: clave fuera de las de una plantilla (${CLAVES_ATTRS.join(", ")})` : `attrs.${mA.clave}: ${mA.que}`);
    // Lo que su motor exige para esa forma (`pide`, lib/cobro/<categoría>.ts): sin eso nunca se sugeriría ni se crearía.
    const faltan = (R.pide?.[t.kind] ?? []).filter((k) => a[k] === undefined);
    if (faltan.length) mal(q, `una plantilla de «${t.kind}» lleva en attrs ${faltan.join(", ")}: sin eso su motor la rechaza`);
    if (cat === "NEG-HOGAR" && t.kind === "area" && !a.u) mal(q, "una plantilla por medida dice su unidad (attrs.u): sin ella, el editor se la tiene que preguntar al negocio");
    if (R.formas) { const f = t.fuera?.forma ?? null; if (!f && t.kind !== R.formas[t.kind]) mal(q, `falta su forma (fuera.forma: ${Object.keys(R.formas).join(", ")})`); else if (f && R.formas[f] !== t.kind) mal(q, `la forma «${f}» se guarda como «${R.formas[f]}», no como «${t.kind}»`); }
    else if (t.fuera?.forma != null) mal(q, `${cat} no lleva forma (fuera.forma)`);
    if (a.w !== undefined && !W.includes(a.w)) mal(q, `attrs.w «${a.w}» fuera de ${W.join(", ")}`);
    const p = t.preguntas ?? [];
    if (!Array.isArray(p) || p.length > 3) mal(q, "máximo 3 preguntas");
    else p.forEach((x, j) => { if (!bi(x, 2, 200)) mal(`${q} · pregunta ${j + 1}`, "{es 2–200, en ≤ 200}"); });
    if (t.coordina !== undefined && typeof t.coordina !== "boolean") mal(q, "coordina va true o false");
  });
}
if (errores.length) { console.error(`catálogo ${rubro}: ${errores.length} problemas\n  ${errores.join("\n  ")}`); process.exit(1); }

// ── La migración ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const js = (v) => `${lit(JSON.stringify(v))}::jsonb`;
const arr = (a) => `array[${a.map(lit).join(", ")}]::text[]`;
// Doctores: los sinónimos («vacuna del perro», «prueba de alergia») son nombres de servicios que la gente busca, no datos de nadie. Van entre comillas dobles, que es
// como el guardián ninosSinDatosSensibles distingue un texto de un campo; las demás categorías siguen generando lo mismo, al byte.
const arrTexto = (a) => (cat === "NEG-SALUD" && a.length ? `${lit(`{${a.map((z) => `"${z.replace(/["\\\\]/g, "\\\\$&")}"`).join(",")}}`)}::text[]` : arr(a));
const subs = d.subcategorias, nT = subs.reduce((n, s) => n + s.servicios.length, 0);
const esSvc = (t) => (t.module ?? "svc") === "svc";
// El orden (sort) de cada sugerido es su lugar en la lista de su subcategoría, servicio o producto. Servicios y productos van en inserts aparte: el de
// servicios es el de siempre (auto.json genera exactamente lo mismo que antes de CA-2b).
const conExtra = EXTRA.size > 0, nada = { control: "normal", status: "on", motivo: null, permiso: null, seccion: null, opts: [], alias: [], marcas: [], edad: 0, aviso: null, forma: null };
// La edad solo sale si algún sugerido la trae (una migración ya hecha no cambia).
const conEdad = [...EXTRA.values()].some((x) => x.edad);
const conProd = PROD.size > 0, COLP = conProd ? ", ebt, in_store_only, restricted, alcohol_class, tax_class, tax_class_guess, hold_reason" : "";
const valP = (t) => { const p = PROD.get(t); return `, ${p.ebt}, ${p.tienda}, ${litN(p.restringido)}, ${litN(p.alcohol)}, ${litN(p.imp)}, ${litN(p.duda)}, ${jsN(p.espera)}`; };
const jsN = (v) => (v ? js(v) : "null"), litN = (v) => (v ? lit(v) : "null");
const COLX = conExtra ? ", control, status, control_reason, license_need, section, opts, alias, marks, notice, form" + (conEdad ? ", age_min" : "") : "";
const valX = (t) => { if (!conExtra) return ""; const x = EXTRA.get(t) ?? nada; return `, ${lit(x.control)}, ${lit(x.status)}, ${jsN(x.motivo)}, ${litN(x.permiso)}, ${jsN(x.seccion)}, ${js(x.opts)}, ${arrTexto(x.alias)}, ${arr(x.marcas)}, ${jsN(x.aviso)}, ${litN(x.forma)}${conEdad ? `, ${x.edad}` : ""}`; };
const apagados = [...EXTRA.values()].filter((x) => x.status === "off"), conPerfil = subs.filter((s) => !s.sinPerfil), conMinAge = conPerfil.some((s) => s.edad_min);
const enEspera = subs.reduce((n, s) => n + s.servicios.reduce((m, t) => m + (t.fuera?.preguntas_en_espera?.length ?? 0), 0), 0);
const filas = (f) => subs.flatMap((s) => s.servicios.map((t, i) => [s, t, i]).filter(([, t]) => f(t)));
const svcs = filas(esSvc), prods = filas((t) => !esSvc(t));
const origen = fuenteArg ? relative(RAIZ, fuente) : `packages/db/catalogo/${rubro}.json`;
let sql = `-- Catálogo ${cat} por subcategoría, versión ${d.version}: ${conPerfil.length} perfiles y ${nT} servicios sugeridos (sin precio).
-- GENERADO por scripts/catalogo/generar.mjs desde ${origen}. No editar a mano (una migración servida no se edita:
-- lo nuevo va en otra versión del JSON).
-- Solo inserta lo que falta («on conflict … do nothing»): lo que el Super Admin cambió o apagó se queda como está.
${conExtra ? `-- Entra APAGADA: no toca categories.catalog_on; la enciende el fundador en Super Admin › Catálogo.${apagados.length ? ` ${apagados.length} sugeridos entran apagados con su motivo (${apagados.filter((x) => x.control === "permiso").length} piden permiso, ${apagados.filter((x) => x.control === "abogado").length} los revisa un abogado${[...PROD.values()].some((p) => p.espera) ? `, ${[...PROD.values()].filter((p) => p.espera).length} llevan motivo de espera` : ""}).` : ""}${conEdad ? `
-- ${[...EXTRA.values()].filter((x) => x.edad).length} piden edad (age_min): la base no deja encender la categoría mientras nadie la exija (0535).` : ""}${enEspera ? `
-- ${enEspera} preguntas de la lista quedan en espera, sin cargar (fuera.preguntas_en_espera en el JSON: el guardián plantillaSinDireccion las lee como un lugar exacto).` : ""}
${SUB_PERMISO.size ? `-- ${SUB_PERMISO.size} subcategorías enteras piden permiso (subcategory_profiles.control, 0533): ${[...SUB_PERMISO].map(([k, v]) => `${k} (${v})`).join(", ")}. Actúa desde que la
--   categoría se enciende por primera vez: lo publicado ANTES sigue (control_grace_until nulo = sin plazo); lo que se publique después no sale sin ese permiso verificado.
` : ""}${SUB_CONTROL.size ? `-- ${SUB_CONTROL.size} subcategorías enteras llevan control (subcategory_controls, 0570): ${[...SUB_CONTROL].map(([k, v]) => `${k} (${v.clase ?? v.control})`).join(", ")}. Actúa desde que la
--   categoría se enciende por primera vez: lo publicado ANTES sigue (control_grace_until nulo = sin plazo); lo que se publique después no sale sin ese permiso verificado o, en abogado, no sale.
` : ""}${conProd ? `-- Productos (0571): ${[...PROD.values()].filter((p) => p.ebt).length} con EBT, ${[...PROD.values()].filter((p) => p.restringido === "tabaco").length} de tabaco, ${[...PROD.values()].filter((p) => p.duda).length} con la clase de impuesto en duda (no se venden hasta decidirla).
` : ""}-- compatible: solo inserta filas. La app anterior enseña en el panel los sugeridos y en la ficha las especialidades de una categoría apagada (no mira catalog_on):
--   solo mientras el servidor cambia de versión.
-- Vuelta atrás: nada que deshacer con la categoría apagada; para retirar un servicio, status 'off'.` : `-- compatible: solo inserta filas en tablas nuevas (0484) que la app anterior no lee.
-- Vuelta atrás: nada que deshacer (la app anterior no lee estas tablas); para retirar un servicio, status 'off'.`}
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
${familias.length ? `
insert into catalog_families (category_id, key, sort, name) values
${familias.map((f, i) => `  (${lit(cat)}, ${lit(f.key)}, ${i + 1}, ${js({ es: f.es, en: f.en ?? "" })})`).join(",\n")}
on conflict (category_id, key) do nothing;
` : ""}
insert into subcategory_profiles (subcategory_id, family, cta, kinds, ask, biz_fields, staff_label${conMinAge ? ", min_age" : ""}${SUB_PERMISO.size ? ", control, license_need" : ""}) values
${conPerfil.map((s) => `  (${lit(s.id)}, ${lit(s.familia)}, ${lit(s.cta)}, ${arr(s.kinds)}, ${js(s.ask ?? {})}, ${arr(s.biz_fields ?? [])}, ${s.equipo ? js({ es: s.equipo.es, en: s.equipo.en ?? "" }) : "null"}${conMinAge ? `, ${s.edad_min ?? 0}` : ""}${SUB_PERMISO.size ? `, ${lit(SUB_PERMISO.has(s.id) ? "permiso" : "normal")}, ${litN(SUB_PERMISO.get(s.id))}` : ""})`).join(",\n")}
on conflict (subcategory_id) do nothing;
${SUB_CONTROL.size ? `
insert into subcategory_controls (subcategory_id, control, license_need, reason) values
${[...SUB_CONTROL].map(([k, v]) => `  (${lit(k)}, ${lit(v.control)}, ${litN(v.clase)}, ${jsN(v.motivo)})`).join(",\n")}
on conflict (subcategory_id) do nothing;
` : ""}${svcs.length ? `
insert into service_templates (subcategory_id, key, sort, name, descr, svc_kind, duration_min, attrs, questions, coordina${COLX}) values
${svcs.map(([s, t, i]) => `  (${lit(s.id)}, ${lit(t.key)}, ${i}, ${js({ es: t.es, en: t.en ?? "" })}, ${js(t.desc ?? {})}, ${lit(t.kind)}, ${t.dur ?? "null"}, ${js(t.attrs ?? {})}, ${js(t.preguntas ?? [])}, ${t.coordina === true}${valX(t)})`).join(",\n")}
on conflict (subcategory_id, key) do nothing;
` : ""}${prods.length ? `
insert into service_templates (subcategory_id, key, sort, name, descr, svc_kind, module, unit, shop_kind${COLX}${COLP}) values
${prods.map(([s, t, i]) => `  (${lit(s.id)}, ${lit(t.key)}, ${i}, ${js({ es: t.es, en: t.en ?? "" })}, ${js(t.desc ?? {})}, null, ${lit(t.module)}, ${lit(t.unit ?? "u")}, ${t.shop_kind ? lit(t.shop_kind) : "null"}${valX(t)}${valP(t)})`).join(",\n")}
on conflict (subcategory_id, key) do nothing;
` : ""}
commit;
`;

// Se sale cuando la salida terminó de escribirse: con process.exit a secas, por una tubería se cortaba en 64 KB sin decir nada (Hogar mide 290 KB).
if (soloSql) { await new Promise((ok) => process.stdout.write(sql, ok)); process.exit(0); }
const nombre = `_catalogo_${rubro}_v${d.version}.sql`;
const ya = readdirSync(DM).find((f) => f.endsWith(nombre));
if (ya) {
  if (readFileSync(join(DM, ya), "utf8") === sql) { console.log(`${ya}: al día (${subs.length} perfiles, ${nT} servicios)`); process.exit(0); }
  console.error(`${ya} ya existe con otro contenido: una migración servida no se edita; sube «version» en packages/db/catalogo/${rubro}.json`);
  process.exit(1);
}
/* Las tres listas de la porción C: su número está apartado (plan ca7a-c) y su migración la escribe C-c. Hasta entonces --revisar solo valida la lista; escrita, compara como con todas. */
const APARTADO = { comida: "0576", mercados: "0577", tiendas: "0578" }[rubro];
if (revisar && APARTADO) { console.log(`${rubro}: la lista vale (${conPerfil.length} perfiles, ${nT} sugeridos); su migración, la ${APARTADO}, aún no está escrita`); process.exit(0); }
if (revisar) { console.error(`falta la migración de la versión ${d.version} (corre sin --revisar)`); process.exit(1); }
const { siguiente } = siguienteMigracion(readdirSync(DM).filter((f) => /^\d{4}_.*\.sql$/.test(f)).map((f) => Number(f.slice(0, 4))));
const f = `${(d.version === 1 && APARTADO) || String(siguiente).padStart(4, "0")}${nombre}`;
if (existsSync(join(DM, f))) throw new Error(`${f} ya existe`);
writeFileSync(join(DM, f), sql);
console.log(`${f}: ${subs.length} perfiles, ${nT} servicios`);
