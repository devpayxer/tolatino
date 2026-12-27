/* C-6, pieza 1 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 1 a 5) · Lo que un plato lleva o es, dicho por el negocio (items.dietary, 0850). Sin base ni cookies: la leen el
   servidor, el panel y la ficha. Cada clave vale «si» o «no»; sin clave, el negocio NO lo ha dicho, y eso nunca se convierte en un «no lleva». */
export type Dicho = "si" | "no";
export const NUEVE = ["leche", "huevo", "pescado", "mariscos", "nueces", "mani", "trigo", "soya", "sesamo"] as const;
export const DIETA = ["gluten", "vegano", "vegetariano", "halal", "picante"] as const;
export const CLAVES = [...NUEVE, ...DIETA] as const;
export type Clave = (typeof CLAVES)[number];
export type Dietary = Partial<Record<Clave, Dicho>>;
type Bi = { es: string; en: string };

/* Cómo se llama cada una, y lo que se dice con «si» y con «no». */
export const NOMBRES: Record<Clave, { n: Bi; si: Bi; no: Bi }> = {
  leche: { n: { es: "Leche", en: "Milk" }, si: { es: "Lleva leche", en: "Contains milk" }, no: { es: "Sin leche", en: "No milk" } },
  huevo: { n: { es: "Huevo", en: "Egg" }, si: { es: "Lleva huevo", en: "Contains egg" }, no: { es: "Sin huevo", en: "No egg" } },
  pescado: { n: { es: "Pescado", en: "Fish" }, si: { es: "Lleva pescado", en: "Contains fish" }, no: { es: "Sin pescado", en: "No fish" } },
  mariscos: { n: { es: "Mariscos", en: "Shellfish" }, si: { es: "Lleva mariscos", en: "Contains shellfish" }, no: { es: "Sin mariscos", en: "No shellfish" } },
  nueces: { n: { es: "Nueces", en: "Tree nuts" }, si: { es: "Lleva nueces", en: "Contains tree nuts" }, no: { es: "Sin nueces", en: "No tree nuts" } },
  mani: { n: { es: "Maní", en: "Peanuts" }, si: { es: "Lleva maní", en: "Contains peanuts" }, no: { es: "Sin maní", en: "No peanuts" } },
  trigo: { n: { es: "Trigo", en: "Wheat" }, si: { es: "Lleva trigo", en: "Contains wheat" }, no: { es: "Sin trigo", en: "No wheat" } },
  soya: { n: { es: "Soya", en: "Soy" }, si: { es: "Lleva soya", en: "Contains soy" }, no: { es: "Sin soya", en: "No soy" } },
  sesamo: { n: { es: "Sésamo", en: "Sesame" }, si: { es: "Lleva sésamo", en: "Contains sesame" }, no: { es: "Sin sésamo", en: "No sesame" } },
  gluten: { n: { es: "Gluten", en: "Gluten" }, si: { es: "Lleva gluten", en: "Contains gluten" }, no: { es: "Sin gluten", en: "Gluten-free" } },
  vegano: { n: { es: "Vegano", en: "Vegan" }, si: { es: "Vegano", en: "Vegan" }, no: { es: "No es vegano", en: "Not vegan" } },
  vegetariano: { n: { es: "Vegetariano", en: "Vegetarian" }, si: { es: "Vegetariano", en: "Vegetarian" }, no: { es: "No es vegetariano", en: "Not vegetarian" } },
  halal: { n: { es: "Halal", en: "Halal" }, si: { es: "Halal", en: "Halal" }, no: { es: "No es halal", en: "Not halal" } },
  picante: { n: { es: "Picante", en: "Spicy" }, si: { es: "Picante", en: "Spicy" }, no: { es: "No pica", en: "Not spicy" } },
};

const ES = new Set<string>(CLAVES);
/* Lo que llega de la pantalla o de la base: solo claves conocidas con «si» o «no»; lo demás es «no dicho». */
export function leerDietary(x: unknown): Dietary {
  if (!x || typeof x !== "object" || Array.isArray(x)) return {};
  return Object.fromEntries(Object.entries(x).filter(([k, v]) => ES.has(k) && (v === "si" || v === "no"))) as Dietary;
}

/* Lo que se contradice (las mismas reglas que dietary_ok en la base): las dos claves que chocan, o null. */
export function contradice(d: Dietary): [Clave, Clave] | null {
  if (d.vegano === "si") {
    for (const k of ["leche", "huevo", "pescado", "mariscos"] as const) if (d[k] === "si") return ["vegano", k];
    if (d.vegetariano === "no") return ["vegano", "vegetariano"];
  }
  if (d.vegetariano === "si") for (const k of ["pescado", "mariscos"] as const) if (d[k] === "si") return ["vegetariano", k];
  return d.trigo === "si" && d.gluten === "no" ? ["gluten", "trigo"] : null;
}
export function contradiceTexto(d: Dietary): Bi | null {
  const c = contradice(d);
  if (!c) return null;
  const f = (k: Clave) => NOMBRES[k][d[k]!];
  return { es: `«${f(c[0]).es}» y «${f(c[1]).es}» no pueden ir juntos. Corrige uno.`, en: `“${f(c[0]).en}” and “${f(c[1]).en}” cannot go together. Fix one.` };
}

/* Las marcas viejas que juntan dos alérgenos y no dicen cuál: se enseñan así, y cada uno sigue sin decir, hasta que el dueño los separe. */
export const SIN_SEPARAR = { mar: { claves: ["pescado", "mariscos"], n: { es: "Pescado o mariscos", en: "Fish or shellfish" } }, nuez: { claves: ["mani", "nueces"], n: { es: "Maní o nueces", en: "Peanuts or tree nuts" } } } as const;
export const sinSeparar = (d: Dietary, tags: readonly string[]): (keyof typeof SIN_SEPARAR)[] =>
  (["mar", "nuez"] as const).filter((t) => tags.includes(t) && !SIN_SEPARAR[t].claves.some((k) => d[k] === "si") && !SIN_SEPARAR[t].claves.every((k) => d[k] === "no"));
/* «Pescado o mariscos» sin separar es que lleva uno de los dos: con eso no se dice vegano ni vegetariano (la base lo rechaza igual, 0850). */
export const marSinDecir = (d: Dietary, tags: readonly string[]): Bi | null => ((d.vegano === "si" || d.vegetariano === "si") && sinSeparar(d, tags).includes("mar")
  ? { es: "Antes marcaste «Pescado o mariscos». Di cuál lleva, o que no lleva ninguno, para marcarlo vegano o vegetariano.", en: "You marked “Fish or shellfish” before. Say which one it has, or that it has neither, to mark it vegan or vegetarian." } : null);

/* Lo que se filtra: solo lo declarado. «Sin maní» = dicho «no»; «Vegano» = dicho «si». */
export const FILTROS_DIETA = [
  { id: "vegetariano", clave: "vegetariano", v: "si" }, { id: "vegano", clave: "vegano", v: "si" }, { id: "halal", clave: "halal", v: "si" }, { id: "sin-gluten", clave: "gluten", v: "no" },
  ...NUEVE.map((k) => ({ id: `sin-${k}`, clave: k, v: "no" as const })),
] as const satisfies readonly { id: string; clave: Clave; v: Dicho }[];
export type FiltroDieta = (typeof FILTROS_DIETA)[number]["id"];
export const filtroDieta = (id: string) => FILTROS_DIETA.find((f) => f.id === id) ?? null;
export const cumple = (d: Dietary, id: string): boolean => { const f = filtroDieta(id); return !!f && d[f.clave] === f.v; };

/* Regla 4 · Lo que el plato dice, visto con las opciones elegidas. `lleva` = lo que una opción añade y el plato no decía que llevaba; `duda` = el plato decía «no lleva» y alguna
   opción elegida no lo ha dicho: ese «no» ya no vale para esta línea. Lo mismo con «es vegano», «sin gluten»… */
export function conOpciones(plato: Dietary, elegidas: readonly Dietary[]): { lleva: Clave[]; duda: Clave[] } {
  const lleva: Clave[] = [], duda: Clave[] = [];
  for (const k of [...NUEVE, "gluten"] as const) {
    if (plato[k] !== "si" && elegidas.some((o) => o[k] === "si")) lleva.push(k);
    else if (plato[k] === "no" && elegidas.some((o) => o[k] === undefined)) duda.push(k);
  }
  for (const k of ["vegano", "vegetariano", "halal"] as const) if (plato[k] === "si" && elegidas.some((o) => o[k] !== "si")) duda.push(k);
  return { lleva, duda };
}

/* Lo que se dice de un plato o de una opción, ya separado: lo que lleva, lo que no, lo que es y, de los nueve, lo que el negocio no ha dicho (una marca vieja sin separar no cuenta
   como dicha). Una sola lectura para la ficha, el panel y El Compa. */
export function loDicho(d: Dietary, tags: readonly string[] = []) {
  const viejas = sinSeparar(d, tags);
  return {
    lleva: [...viejas.map((t) => SIN_SEPARAR[t].n), ...[...NUEVE, "gluten" as const].filter((k) => d[k] === "si").map((k) => NOMBRES[k].n)],
    no: [...NUEVE, "gluten" as const].filter((k) => d[k] === "no").map((k) => NOMBRES[k].no),
    es: (["vegano", "vegetariano", "halal", "picante"] as const).filter((k) => d[k] === "si" && !(k === "vegetariano" && d.vegano === "si")).map((k) => NOMBRES[k].si),
    sinDecir: NUEVE.filter((k) => d[k] === undefined).map((k) => NOMBRES[k].n),
  };
}

/* Lo que dicen las marcas viejas (items.tags), para quien todavía solo las trae (la ficha de un producto): las mismas equivalencias que el disparador de la 0850. */
export const desdeTags = (tags: readonly string[]): Dietary => Object.fromEntries(([["lac", "leche", "si"], ["hue", "huevo", "si"], ["pica", "picante", "si"], ["veg", "vegetariano", "si"], ["sg", "gluten", "no"]] as const).filter(([t]) => tags.includes(t)).map(([, k, v]) => [k, v]));
