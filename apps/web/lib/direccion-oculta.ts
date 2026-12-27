/* La dirección reservada de una propiedad («solo la zona»): ¿un texto dice la calle y el número? Se comparan como los lee una persona: «312 Alter
   St», «312 Alter Street», «N. 312 Alter», «Alter St, número 312» y «312alter» son la misma. Puro (sin base): lo usa el guardado de la propiedad. */
const TIPOS = "st street saint ave av avenue avenida rd road dr drive ln lane blvd boulevard ct court pl place way ter terr terrace cir circle pkwy parkway hwy highway sq square pike aly alley calle";
const RUMBOS = "n s e w o ne nw se sw north south east west northeast northwest southeast southwest norte sur este oeste";
const RELLENO = "th nd rd no num numero number nro casa house en la el de del at on in the y and";
const FUERA = new Set(`${TIPOS} ${RUMBOS} ${RELLENO}`.split(" "));
const ORDINAL: Record<string, string> = Object.fromEntries([
  "first primera primero", "second segunda segundo", "third tercera tercero", "fourth cuarta", "fifth quinta", "sixth sexta", "seventh septima", "eighth octava", "ninth novena", "tenth decima",
].flatMap((l, i) => l.split(" ").map((w) => [w, String(i + 1)])));
const IGUAL: Record<string, string> = { route: "rt", saint: "st", mount: "mt", fort: "ft", doctor: "dr", street: "st", avenue: "ave", av: "ave", avenida: "ave", road: "rd", lane: "ln", boulevard: "blvd", court: "ct", place: "pl", north: "n", norte: "n", south: "s", sur: "s", east: "e", este: "e", west: "w", oeste: "w" };

/* Las abreviaturas se igualan en la dirección y en el texto: «Mount» y «Mt», «Doctor» y «Dr», «Route» y «Rt». */
const palabras = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/(\d)([a-z])/g, "$1 $2").replace(/([a-z])(\d)/g, "$1 $2").split(/[^a-z0-9]+/).filter(Boolean).map((w) => ORDINAL[w] ?? IGUAL[w] ?? w);
/* La letra pegada al número de la casa («312 B Alter») es la unidad, no la calle; si es un rumbo («10 N Street»), sí es la calle. */
const sinUnidad = (L: string[]) => L.filter((w, i) => !(i > 0 && /^[a-z]$/.test(w) && !RUMBOS.split(" ").includes(w) && /^\d+$/.test(L[i - 1]!)));
const seguido = (L: string[], x: string[]) => x.length > 0 && L.some((_, i) => x.every((w, j) => L[i + j] === w));

export function diceLaDireccion(texto: string, direccion: string): boolean {
  // La unidad («Apt 2», «#3», «Suite B») no es parte de la calle.
  const D = sinUnidad(palabras(direccion.replace(/(?:,|\s)\s*(?:apt|apto|apartamento|apartment|unit|unidad|suite|ste|piso|floor|fl|#)\.?\s*\w*.*$/i, "")));
  const nums: string[] = [];
  while (D.length && /^\d+$/.test(D[0]!) && (nums.length === 0 || (D.length > 1 && D.slice(1).some((w) => !FUERA.has(w))))) nums.push(D.shift()!);
  if (!nums.length) { const i = D.findIndex((w) => /^\d+$/.test(w)); if (i >= 0) nums.push(...D.splice(i, 1)); }
  if (!nums.length || !D.length) return false;
  const T = sinUnidad(palabras(texto)), calle = D.filter((w) => !FUERA.has(w));
  // Una calle que es un número («2 1st St»): solo el orden de la casa y luego la calle, y con su «st», «ave» o «th» detrás. «1st St, 2 recámaras» no la dice.
  if (calle.length === 1 && /^\d+$/.test(calle[0]!)) {
    const L = T.filter((w) => !RUMBOS.split(" ").includes(w));
    return nums.some((n) => L.some((w, i) => w === n && L[i + 1] === calle[0] && FUERA.has(L[i + 2] ?? "")));
  }
  if (calle.length) {
    const L = T.filter((w) => !FUERA.has(w));
    return nums.some((n) => seguido(L, [n, ...calle]) || seguido(L, [...calle, n]));
  }
  // Una calle cuyo nombre es todo tipo o rumbo («10 North St»): se compara tal cual.
  return nums.some((n) => seguido(T, [n, ...D]) || seguido(T, [...D, n]));
}
