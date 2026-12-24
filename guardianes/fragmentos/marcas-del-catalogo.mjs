// 22 dic (CA-7a, P-0; migración 0535; la edad es un permiso) · Guardián marcasDelCatalogo: las marcas de un sugerido son de UNA lista, y una regla no se disfraza de marca.
//   (1) lib/marcas/<categoría>.ts carga, está en indice.ts una vez, y cada marca la nombra un solo archivo, en ES y EN;
//   (2) MARCA_ETIQ es EXACTAMENTE catalog_marks (migraciones): las mismas claves y los mismos nombres. Antes de la 0535 la lista vivía además en un check;
//   (3) lo que es una regla (edad, alcohol, tabaco, EBT, «solo en la tienda» y lo demás de reglas.ts) no está en catalog_marks: el generador lo rechaza o lo lleva a age_min;
//   (4) la base lo hace cumplir y nadie lo quita: el disparador de service_templates, la tabla que la app no escribe y cuyas claves no se borran, y ningún check con la lista a mano;
//   (5) un sugerido encendido con edad y una categoría encendida no están juntos mientras el motor de ESA categoría no exija la edad: los dos disparadores siguen puestos, y una categoría
//       solo entra en catalog_age_ready si está en EXIGEN, con la prueba que lo demuestra. La app no escribe esa lista.
//   (6) las reglas de un plato o producto (0571: EBT, tabaco, alcohol, «solo en la tienda», el motivo de espera) las lleva el generador a su columna, las hace cumplir la base y la fila
//       del negocio no queda por debajo de su plantilla (items_de_su_plantilla). Prueba: plantilla-producto.
// Al revés: pruebas/alreves/alrevesMarcasDelCatalogo.cjs. Prueba: plantilla-datos.
import { resolve } from "node:path";
import { cargarMarcas, DIR_MARCAS } from "../../scripts/catalogo/cobro.mjs";
const G = "marcasDelCatalogo";
export const NOMBRE = G;
const DM = "packages/db/migrations", M = `${DM}/0535_plantilla_lleva_lo_que_pide_su_motor.sql`, GEN = "scripts/catalogo/generar.mjs", COM = "apps/web/lib/catalogo-sub-comun.ts", M71 = `${DM}/0571_plantillas_de_producto.sql`;
const u = (t) => t.replace(/\s+/g, " ");
/* Las categorías cuyo motor YA exige la edad del sugerido → la prueba de punta a punta que lo demuestra. Hoy ninguna: cada carril agrega la suya con su migración. */
const EXIGEN = { "NEG-BELL": "belleza-catalogo", "NEG-SALUD": "doc-catalogo" }; // S-2 (0603) · edadMinima lee service_templates.age_min
const DISPARADORES = [
  ["service_templates_marcas", "create trigger service_templates_marcas before insert or update of marks on service_templates for each row execute function service_templates_marcas();"],
  ["catalog_marks_fija", "create trigger catalog_marks_fija before update or delete on catalog_marks for each row execute function catalog_marks_fija();"],
  ["categories_edad_en_espera", "create trigger categories_edad_en_espera before update of catalog_on on categories for each row when (new.catalog_on and not old.catalog_on) execute function catalogo_edad_en_espera();"],
  ["service_templates_edad_en_espera", "create trigger service_templates_edad_en_espera before insert or update of status, age_min, subcategory_id on service_templates for each row when (new.age_min > 0 and new.status = 'on') execute function catalogo_edad_en_espera();"],
  ["items_de_su_plantilla", "create trigger items_de_su_plantilla before insert or update of template_id, age_min, in_store_only, ebt, restricted, alcohol_class on items for each row when (new.template_id is not null) execute function items_de_su_plantilla();"],
  ["service_templates_serv_en_tienda", "create trigger service_templates_serv_en_tienda before insert or update of shop_kind, in_store_only on service_templates for each row when (new.shop_kind = 'serv') execute function service_templates_serv_en_tienda();"],
];
/* (6) Los checks de la 0571, tal como los escribe: uno que se afloja o se quita cae aquí. */
const CHECKS = [
  ["service_templates_restricted_ok", "restricted is null or restricted in ('alcohol', 'tabaco')"],
  ["service_templates_solo_producto", "module <> 'svc' or (not ebt and not in_store_only and restricted is null and alcohol_class is null and tax_class is null and tax_class_guess is null)"],
  ["service_templates_edad_producto", "module = 'svc' or age_min = 0 or (age_min = 21 and (in_store_only or alcohol_class is not null))"],
  ["service_templates_tabaco", "restricted is distinct from 'tabaco' or (age_min = 21 and in_store_only)"],
  ["service_templates_alcohol", "(alcohol_class is null or (alcohol_class in ('cerveza', 'vino', 'rtd', 'licor') and restricted is not distinct from 'alcohol')) and (restricted is distinct from 'alcohol' or (age_min = 21 and (alcohol_class is not null or hold_reason is not null)))"],
  ["service_templates_ebt", "not ebt or (subcategory_id like 'neg-merc-%' and module = 'shop' and shop_kind is not null and shop_kind in ('peso', 'unid') and age_min = 0 and restricted is null)"],
  ["service_templates_en_espera", "hold_reason is null or (status = 'off' and "],
  ["items_tabaco_en_tienda", "restricted is distinct from 'tabaco' or (age_min = 21 and in_store_only)"],
];
const CUERPOS = [
  ["items_de_su_plantilla", "from service_templates p where p.id = new.template_id and p.module <> 'svc'; if not found then return new; end if; new.age_min := greatest(new.age_min, t.age_min); if t.restricted = 'tabaco' or new.restricted is null then new.restricted := t.restricted; end if; new.in_store_only := new.in_store_only or t.in_store_only or (new.age_min > 0 and new.alcohol_class is null); new.ebt := new.ebt and t.ebt and new.age_min = 0; return new;"],
  ["service_templates_serv_en_tienda", "begin new.in_store_only := true; return new;"],
  ["service_templates_marcas", "from unnest(new.marks) as x(k) where not exists (select 1 from catalog_marks c where c.key = x.k) limit 1; if found then raise exception"],
  ["catalog_marks_fija", "if tg_op = 'delete' then raise exception"],
  ["catalogo_edad_en_espera", "if exists (select 1 from catalog_age_ready r where r.category_id = new.id) then return new; end if; select count(*) into n from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id = new.id and t.status = 'on' and t.age_min > 0; if n > 0 then raise exception"],
  ["catalogo_edad_en_espera", "where s.id = new.subcategory_id for share of c; if enc and not exists (select 1 from catalog_age_ready r where r.category_id = cat) then raise exception"],
];

export function marcasDelCatalogo({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  let X;
  try { X = cargarMarcas(resolve(".")); } catch (e) { return falla(G, DIR_MARCAS, 0, `las marcas no cargan: ${String(e?.message ?? e).split("\n")[0]}`); }
  // (1)
  const arch = Object.entries(X.porArchivo).map(([n, c]) => ({ f: `${DIR_MARCAS}/${n}.ts`, ...c })), cats = arch.map((c) => c.cat).sort();
  if (JSON.stringify(X.MARCAS.map((c) => c.cat).sort()) !== JSON.stringify(cats) || new Set(cats).size !== cats.length) falla(G, `${DIR_MARCAS}/indice.ts`, 0, "indice.ts junta todos los archivos de lib/marcas, uno por categoría y una sola vez");
  const N = {};
  for (const { f, nombres, palabras = {} } of [{ f: `${DIR_MARCAS}/comunes.ts`, nombres: X.COMUNES }, ...arch]) {
    for (const [k, v] of Object.entries(nombres)) {
      if (N[k]) falla(G, f, 0, `la marca «${k}» ya la nombra ${N[k].f}: si quiere decir lo mismo va en comunes.ts; si no, lleva otra clave y «palabras»`);
      N[k] ??= { f, es: v.es, en: v.en };
      if (![v.es, v.en].every((x) => typeof x === "string" && x.trim().length > 1 && x.length <= 40)) falla(G, f, 0, `la marca «${k}» no tiene su nombre ES y EN, de 2 a 40`);
    }
    for (const [p, k] of Object.entries(palabras)) if (!Object.hasOwn(nombres, k) && !Object.hasOwn(X.COMUNES, k)) falla(G, f, 0, `palabras: «${p}» va a «${k}», que no es una marca de esta categoría ni una común`);
  }
  if (!/export \{ MARCA_ETIQ \} from "\.\/marcas\/indice";/.test(sinComent(COM)) || JSON.stringify(Object.keys(X.MARCA_ETIQ).sort()) !== JSON.stringify(Object.keys(N).sort())) falla(G, COM, 0, "MARCA_ETIQ sale entera de lib/marcas/indice.ts");
  // (2) y (4)
  const B = {}, puesto = new Set(), cuerpo = {};
  let revocado = false, revEdad = false, check = false;
  const lista = new Set();
  for (const a of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) {
    const f = `${DM}/${a}`, crudo = readFileSync(f, "utf8");
    if (!/catalog_marks|catalog_age_ready|items_de_su_plantilla|items_tabaco_en_tienda|marcas|edad_en_espera|marks_ok|marks\s*<@|categories|service_templates/.test(crudo)) continue;
    const t = crudo.replace(/--[^\n]*/g, ""), l = u(t).toLowerCase();
    for (const m of t.matchAll(/insert into catalog_marks\b([\s\S]*?);/gi)) {
      const resto = m[1].replace(/^\s*\(key, name\)\s*values/i, "").replace(/on conflict \(key\) do nothing\s*$/i, "").replace(/\(\s*'([a-z0-9_]+)'\s*,\s*'((?:[^']|'')*)'(?:::jsonb)?\s*\)/g, (_, k, n) => {
        try { B[k] ??= { f, ...JSON.parse(n.replace(/''/g, "'")) }; } catch { falla(G, f, 0, `el nombre de «${k}» no es JSON`); } return ""; });
      if (resto.replace(/[\s,]/g, "") || !/^\s*\(key, name\)\s*values[\s\S]*on conflict \(key\) do nothing\s*$/i.test(m[1])) falla(G, f, 0, "un insert en catalog_marks va como en la receta: (key, name) values ('clave', '{\"es\": …, \"en\": …}') on conflict (key) do nothing");
    }
    for (const m of t.matchAll(/update catalog_marks\b([\s\S]*?);/gi)) {
      const x = /^\s*set name = '((?:[^']|'')*)'(?:::jsonb)?\s+where key = '([a-z0-9_]+)'\s*$/i.exec(m[1]);
      if (!x || !B[x[2]]) falla(G, f, 0, "un update de catalog_marks solo corrige el nombre de una marca que existe: set name = '…' where key = '…'");
      else Object.assign(B[x[2]], JSON.parse(x[1].replace(/''/g, "'")));
    }
    for (const [n, def] of DISPARADORES) {
      if (new RegExp(`drop trigger (if exists )?${n}\\b|disable trigger (${n}|all|user)\\b[^;]*`).test(l)) puesto.delete(n);
      if (l.includes(def)) puesto.add(n);
    }
    for (const [n, regla] of CHECKS) {
      if (new RegExp(`drop constraint (if exists )?${n}\\b`).test(l)) puesto.delete(n);
      if (l.includes(`'${n}', $c$${regla}`)) puesto.add(n);
    }
    for (const m of l.matchAll(/create or replace function (service_templates_marcas|catalog_marks_fija|catalogo_edad_en_espera|items_de_su_plantilla|service_templates_serv_en_tienda)\(\)([\s\S]*?)end \$\$;/g)) cuerpo[m[1]] = m[2];
    if (/revoke insert, update, delete on catalog_marks from tolatino_app;/.test(l)) revocado = true;
    for (const m of l.matchAll(/\b(insert into|update|delete from|truncate( table)?|copy) catalog_age_ready\b([^;]*);/g)) {
      const x = /^ \(category_id\) values ((\('neg-[a-z]+'\)(, )?)+) on conflict (\(category_id\) )?do nothing$/.exec(m[3]);
      if (m[1] !== "insert into" || !x) falla(G, f, 0, "catalog_age_ready solo suma categorías: insert into catalog_age_ready (category_id) values ('NEG-…') on conflict do nothing");
      else for (const c of x[1].matchAll(/neg-[a-z]+/g)) lista.add(c[0].toUpperCase());
    }
    if (/revoke insert, update, delete on catalog_age_ready from tolatino_app;/.test(l)) revEdad = true;
    if (/grant [^;]*\bon (table )?catalog_age_ready to|drop table (if exists )?catalog_age_ready/.test(l)) revEdad = false;
    if (/grant [^;]*\bon (table )?catalog_marks to|drop table (if exists )?catalog_marks/.test(l)) { revocado = false; }
    if (/drop constraint (if exists )?service_templates_marks_ok/.test(l)) check = false;
    if (/\bmarks <@ array\b/.test(l) && !/^0270_/.test(a)) check = f;
  }
  for (const k of Object.keys(N)) if (!B[k]) falla(G, N[k].f, 0, `la marca «${k}» no está en catalog_marks: falta su insert en una migración`);
    else if (B[k].es !== N[k].es || B[k].en !== N[k].en) falla(G, N[k].f, 0, `«${k}» se llama distinto en catalog_marks («${B[k].es}» / «${B[k].en}»)`);
  for (const k of Object.keys(B)) if (!N[k]) falla(G, B[k].f, 0, `la marca «${k}» de catalog_marks no tiene nombre en lib/marcas: el Super Admin mostraría la clave`);
  if (check) falla(G, check, 0, "la lista de marcas vuelve a escribirse en un check: es catalog_marks (0535)");
  if (!revEdad) falla(G, M, 0, "la app puede escribir catalog_age_ready: qué motor exige la edad solo cambia por migraciones");
  for (const c of lista) if (!EXIGEN[c] || !existsSync(`pruebas/e2e/${EXIGEN[c]}.cjs`)) falla(G, M, 0, `${c} entra en catalog_age_ready sin la prueba de que su motor exige la edad (EXIGEN, en este guardián)`);
  for (const c of Object.keys(EXIGEN)) if (!lista.has(c)) falla(G, M, 0, `${c} está en EXIGEN y no en catalog_age_ready`);
  if (!revocado) falla(G, M, 0, "la app puede escribir catalog_marks: solo cambia por migraciones");
  for (const [n] of CHECKS) if (!puesto.has(n)) falla(G, M71, 0, `la base ya no hace cumplir ${n}: una regla de la porción C se quedaría en etiqueta`);
  for (const [n] of DISPARADORES) if (!puesto.has(n)) falla(G, M, 0, `falta el disparador ${n}, o ya no mira lo mismo`);
  for (const [n, c] of CUERPOS) if (!cuerpo[n]?.includes(c)) falla(G, M, 0, `${n}() ya no comprueba lo suyo: «${c.slice(0, 60)}…»`);
  // (3)
  const REGLAS = ["alcohol", "alcohol:vino", "tabaco", "ebt", "tienda"], EDADES = { "18+": 18, "21+": 21, edad21: 21 };
  if (JSON.stringify(X.EDAD_DE_MARCA) !== JSON.stringify(EDADES)) falla(G, `${DIR_MARCAS}/reglas.ts`, 0, "18+, 21+ y edad21 son la edad del sugerido (age_min): 18, 21 y 21");
  for (const r of REGLAS) if (!X.reglaDeMarca("NEG-MERC", r)) falla(G, `${DIR_MARCAS}/reglas.ts`, 0, `«${r}» es una regla que la app hace cumplir, no una marca (ca7a.md, C1)`);
  for (const k of new Set([...Object.keys(N), ...Object.keys(B)])) for (const c of [...cats, "NEG-MERC"]) if (X.reglaDeMarca(c, k) && X.claveDeMarca(c, k)) { falla(G, (N[k] ?? B[k]).f, 0, `«${k}» es una regla (reglas.ts) y está de marca: una etiqueta que no obliga a nada sería falsa`); break; }
  // (6) El generador
  const col = (...p) => { const { ebt, tienda, restringido, alcohol, edad, mala } = X.columnasDeReglas(p); return JSON.stringify([ebt, tienda, restringido, alcohol, edad, !!mala]); };
  for (const [p, debe] of [[["ebt"], [true, false, null, null, 0, false]], [["tienda"], [false, true, null, null, 0, false]], [["tabaco"], [false, true, "tabaco", null, 21, false]], [["alcohol:vino"], [false, false, "alcohol", "vino", 21, false]],
    [["alcohol:vino", "alcohol:cerveza"], [false, true, "alcohol", null, 21, false]]]) if (col(...p) !== JSON.stringify(debe)) falla(G, `${DIR_MARCAS}/reglas.ts`, 0, `columnasDeReglas(${p.join(", ")}) ya no da su edad, su clase y «solo en la tienda»`);
  for (const p of [["alcohol"], ["alcohol:sake"], ["vape"], ["ebt", "tabaco"], ["ebt", "alcohol:vino"], ["tabaco", "alcohol:rtd"]]) if (!X.columnasDeReglas(p).mala) falla(G, `${DIR_MARCAS}/reglas.ts`, 0, `columnasDeReglas admite «${p.join(" + ")}»`);
  const gp = u(sinComent(GEN));
  for (const t of ["const c = columnasDeReglas((f.marcas_porcion_c ?? []).map(String)); if (c.mala) mal(", "if (c.edad !== x.edad) mal(", 'if (t.shop_kind === "serv") p.tienda = true;', 'if (k) { p.espera = ESPERA[k]; x.status = "off"; }', 'if (mod !== "svc") PROD.set(t, producto(s, t, q, EXTRA.get(t)));',
    ", ebt, in_store_only, restricted, alcohol_class, tax_class, tax_class_guess, hold_reason", "`, ${p.ebt}, ${p.tienda}, ${litN(p.restringido)}, ${litN(p.alcohol)}, ${litN(p.imp)}, ${litN(p.duda)}, ${jsN(p.espera)}`"])
    if (!gp.includes(t)) falla(G, GEN, 0, `el generador ya no lleva las reglas de un producto a sus columnas (0571): «${t.slice(0, 70)}»`);
  const g = u(sinComent(GEN)), i = g.indexOf("const regla = reglaDeMarca(cat, m), k = claveDeMarca(cat, m);");
  if (i < 0 || !g.slice(i).startsWith("const regla = reglaDeMarca(cat, m), k = claveDeMarca(cat, m); if (Object.hasOwn(EDAD_DE_MARCA, m)) x.edad = Math.max(x.edad, EDAD_DE_MARCA[m]); else if (regla) mal(") || !g.includes("else if (!k) mal(q, `la marca") || !g.includes('(conEdad ? ", age_min" : "")') || !g.includes('conEdad ? `, ${x.edad}` : ""'))
    falla(G, GEN, 0, "el generador lleva la edad a age_min, rechaza una regla y una marca que no existe");
}
