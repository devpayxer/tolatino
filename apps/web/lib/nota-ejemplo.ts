/* S-1b (22 dic) · El ejemplo de la nota de la reserva, por especialidad (ES/EN). Nunca invita a escribir algo de salud: solo gusto, estilo o preferencia. */
type Bi = { es: string; en: string };
export type EjemploNota = { a: Bi; k: Bi }; // a: para un adulto · k: para un niño
const GEN: EjemploNota = { a: { es: "Ej.: es mi primera vez con ustedes", en: "E.g.: it's my first time with you" }, k: { es: "Ej.: es su primera vez con ustedes", en: "E.g.: it's their first time with you" } };
const CORTE_K: Bi = { es: "Ej.: es su primer corte y le dan miedo las máquinas", en: "E.g.: first haircut, scared of clippers" };
const con = (es: string, en: string, k: Bi = GEN.k): EjemploNota => ({ a: { es, en }, k });
const BARBERIA = con("Ej.: fade bajo, dejar largo arriba, sin diseño", "E.g.: low fade, keep length on top, no design", CORTE_K);
const CABELLO = con("Ej.: largo a los hombros, capas suaves", "E.g.: shoulder length, soft layers", CORTE_K);
const UNAS = con("Ej.: forma almendra, largo medio, tono claro", "E.g.: almond shape, medium length, light shade");
const MASAJE = con("Ej.: música baja y sin aroma fuerte", "E.g.: soft music, no strong scent");
const TRENZAS = con("Ej.: trenzas medianas, largo a la cintura", "E.g.: medium braids, waist length"), MAQUILLAJE = con("Ej.: maquillaje natural, labios rojos", "E.g.: natural makeup, red lips");
const PESTANAS = con("Ej.: efecto natural, largo medio", "E.g.: natural look, medium length"), CEJAS = con("Ej.: forma natural, no muy finas", "E.g.: natural shape, not too thin");
const POR: Record<string, EjemploNota> = {
  "01": BARBERIA, "02": BARBERIA, "03": BARBERIA, "04": BARBERIA, "05": CABELLO, "06": CABELLO, "07": TRENZAS, "08": CABELLO, "09": CABELLO, "11": CABELLO, "12": CABELLO,
  "13": MAQUILLAJE, "14": UNAS, "15": UNAS, "16": UNAS, "17": PESTANAS, "18": PESTANAS, "19": CEJAS, "20": CEJAS, "25": MASAJE, "26": MASAJE, "27": MASAJE, "29": MASAJE,
  "32": con("Ej.: letras finas en el antebrazo, en negro", "E.g.: fine lettering on the forearm, in black"), "34": con("Ej.: aro pequeño, color plata", "E.g.: small hoop, silver color"), "35": CEJAS,
};
/* TIE-1b · Tiendas que reciben citas: vestidos y trajes, sastrería y estética canina (la nota habla del animal, nunca de una persona). */
const TIENDA: Record<string, EjemploNota> = {
  "04": con("Ej.: es para una quince en mayo, talla 8", "E.g.: it's for a quinceañera in May, size 8"), "05": con("Ej.: traje para una boda en junio", "E.g.: suit for a wedding in June"),
  "11": con("Ej.: dos pantalones, los necesito el viernes", "E.g.: two pairs of pants, I need them by Friday"), "46": con("Ej.: perro mediano, tranquilo, con el pelo enredado", "E.g.: medium dog, calm, matted coat"),
};
/* Varias especialidades sin saber cuál: el ejemplo solo si todas dan el mismo; si no, el general. */
export function notaEjemplo(subs: readonly string[]): EjemploNota {
  const L = new Set(subs.map((s) => (s.startsWith("NEG-BELL-") ? POR[s.slice(9)] : s.startsWith("NEG-TIENDA-") ? TIENDA[s.slice(11)] : undefined) ?? GEN));
  return L.size === 1 ? [...L][0]! : GEN;
}
