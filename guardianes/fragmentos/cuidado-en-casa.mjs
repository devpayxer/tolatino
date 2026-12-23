// 23 dic (Niños y Deporte) · Guardián cuidadoEnCasa: quien cuida niños en su casa (o es niñera) sale siempre como zona, lo escriba quien lo escriba.
//   (1) la base enciende works_from_home según el tipo (ninos_en_casa, 1200): el forzado, el de sus subcategorías y las tres subcategorías de casa;
//   (2) lo miran los tres sitios por donde puede cambiar: businesses, insc_settings y subcategories; y el de businesses corre antes que los que leen la marca
//       (orden alfabético: businesses_casa_ninos < businesses_geo_publico < businesses_search_doc_trg);
//   (3) ninguna migración quita esos disparadores ni apaga la marca en Niños.
// Al revés: pruebas/alreves/alrevesCuidadoEnCasa.cjs. Prueba: pruebas/e2e/ninos-puerta.cjs.
const G = "cuidadoEnCasa";
export const NOMBRE = G;
const DM = "packages/db/migrations", M = "1200_cuidado_en_casa_zona.sql";
const u = (t) => t.replace(/--[^\n]*/g, " ").replace(/\s+/g, " ");
export function cuidadoEnCasa({ readFileSync, readdirSync, existsSync, falla }) {
  if (!existsSync(`${DM}/${M}`)) return falla(G, `${DM}/${M}`, 0, "falta la migración que marca el cuidado en casa como «desde casa»");
  const L = readdirSync(DM).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort().map((f) => [f, u(readFileSync(`${DM}/${f}`, "utf8"))]);
  const ultima = (n) => { const c = L.filter(([, t]) => t.includes(`create or replace function ${n}(`)).at(-1); if (!c) return ["", ""]; const i = c[1].indexOf(`create or replace function ${n}(`); return [c[0], c[1].slice(i, c[1].indexOf("$$;", c[1].indexOf("$$", i) + 2))]; };
  const [f1, r] = ultima("ninos_en_casa");
  if (!r.includes("when f.k in ('casa', 'ninera') then true") || !r.includes("tipo_negocio(cat, subs) in ('casa', 'ninera')")) falla(G, `${DM}/${f1}`, 0, "ninos_en_casa no mira el tipo del negocio (forzado o de sus subcategorías)");
  if (!["NEG-NINOS-02", "NEG-NINOS-06", "NEG-NINOS-07"].every((x) => r.includes(`'${x}'`))) falla(G, `${DM}/${f1}`, 0, "un lugar con «Cuidado infantil en casa» o niñera entre otras subcategorías no sale como zona");
  const [f2, d] = ultima("businesses_casa_ninos");
  if (!d.includes("ninos_en_casa(new.id, new.category_id, new.subcategory_ids)") || !d.includes("new.works_from_home := true")) falla(G, `${DM}/${f2}`, 0, "el disparador de businesses no enciende works_from_home");
  for (const n of ["insc_settings_casa_ninos", "subcategories_casa_ninos"]) { const [f, t] = ultima(n); if (!t.includes("set works_from_home = true") || !t.includes("ninos_en_casa(b.id")) falla(G, `${DM}/${f}`, 0, `${n} no vuelve a mirar el negocio`); }
  const t0 = L.find(([f]) => f === M)[1];
  for (const x of ["create trigger businesses_casa_ninos before insert or update on businesses for each row", "create trigger insc_settings_casa_ninos after insert or update of kind_override on insc_settings", "create trigger subcategories_casa_ninos after update of business_type, business_type_rank, status on subcategories"])
    if (!t0.includes(x)) falla(G, `${DM}/${M}`, 0, `falta el disparador: ${x.split(" ")[2]}`);
  if (!/update businesses b set works_from_home = true, updated_at = now\(\) where b\.category_id = 'NEG-NINOS' and not b\.works_from_home and ninos_en_casa\(/.test(t0.slice(t0.lastIndexOf("create trigger")))) falla(G, `${DM}/${M}`, 0, "los negocios que ya existían no se marcan");
  for (const [f, t] of L) {
    if (f > M && /drop trigger (if exists )?(businesses|insc_settings|subcategories)_casa_ninos/i.test(t) && !/create trigger (businesses|insc_settings|subcategories)_casa_ninos/i.test(t)) falla(G, `${DM}/${f}`, 0, "quita un disparador del cuidado en casa");
    if (f > M && /disable trigger (businesses|insc_settings|subcategories)_casa_ninos/i.test(t)) falla(G, `${DM}/${f}`, 0, "apaga un disparador del cuidado en casa");
  }
}
