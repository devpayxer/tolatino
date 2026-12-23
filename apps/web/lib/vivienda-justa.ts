import "server-only";
import type { Pool, PoolClient } from "pg";
import { db } from "./db";

/* Vivienda justa (Fair Housing Act y Pennsylvania Human Relations Act · fase4-iglesias-inmuebles-autos.md §3). ÚNICO lugar con la lista
   de frases que no pueden ir en un anuncio (guardián viviendaJusta): la de fábrica (BASE, no se apaga) más la que maneja el Super Admin
   en Catálogo (fair_housing_phrases, con auditoría; nada se borra). Un anuncio no puede preferir ni excluir por raza, color, religión,
   sexo, orientación o identidad, discapacidad, situación familiar (niños), origen nacional, ascendencia o edad; tampoco «No Section 8»
   (fuente de ingreso). Los filtros que sí existen son de la propiedad y de los papeles que se ACEPTAN, nunca de quién vive.
   La lista y los textos legales están por verificar con un abogado (LAUNCH-CHECKLIST). */
const BASE: [string, "es" | "en"][] = [
  ["no niños", "es"], ["sin niños", "es"], ["no se aceptan niños", "es"], ["solo adultos", "es"], ["sin familias", "es"], ["ideal para pareja", "es"], ["ideal para parejas", "es"],
  ["solo cristianos", "es"], ["solo católicos", "es"], ["solo hispanos", "es"], ["para hispanos", "es"], ["solo latinos", "es"], ["para inmigrantes", "es"],
  ["solo mujeres", "es"], ["solo hombres", "es"], ["no discapacitados", "es"], ["no section 8", "es"], ["no se acepta section 8", "es"],
  ["no kids", "en"], ["no children", "en"], ["adults only", "en"], ["no families", "en"], ["ideal for couple", "en"], ["christians only", "en"],
  ["hispanics only", "en"], ["latinos only", "en"], ["for immigrants", "en"], ["women only", "en"], ["men only", "en"], ["no disabled", "en"], ["no section 8", "en"],
];
/* Sin acentos, en minúsculas y solo letras y números: «¡NO Niños!» y «no ninos» son lo mismo. */
export const normalizar = (s: string) => ` ${s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
export const esBase = (frase: string) => BASE.some(([f]) => normalizar(f) === normalizar(frase));
export const frasesBase = () => BASE.map(([f, l]) => ({ phrase: f, lang: l }));

/* 23 dic (Br-2) · Variantes de la misma idea, no solo la frase exacta («aquí no aceptamos …», «… only please»). Dos medidas, sobre el texto normalizado:
   · SEGURA: excluye o exige a un grupo sin nada en medio que cambie el sentido. No se guarda, igual que una frase de la lista.
   · DUDOSA: lo mismo con otras palabras en medio, o una preferencia suave. Se guarda y va a Colas › Vivienda justa: la mira una persona, no se bloquea a ciegas.
   Lo que describe la casa no salta: «cerca de la escuela», «entrada para silla de ruedas», «se habla español», «acepta voucher». */
const GRUPO_ES = "(?:nin[oa]s?|nenes|hij[oa]s|bebes?|menores|familias?|embarazadas?|adult[oa]s|parejas?|matrimonios?|solter[oa]s?|casad[oa]s|mujer(?:es)?|hombres?|damas|caballeros|senoritas?|muchach[oa]s|varon(?:es)?|cristian[oa]s?|catolic[oa]s?|evangelic[oa]s?|judi[oa]s?|musulman(?:a|as|es)?|hispan[oa]s?|latin[oa]s?|dominican[oa]s?|mexican[oa]s?|puertorriquen[oa]s?|boricuas?|haitian[oa]s?|venezolan[oa]s?|colombian[oa]s?|centroamerican[oa]s?|american[oa]s?|blanc[oa]s|negr[oa]s|moren[oa]s|asiatic[oa]s?|arabes?|inmigrantes?|indocumentad[oa]s?|ciudadan[oa]s|discapacitad[oa]s?|personas? con discapacidad|sillas? de ruedas|gays?|lesbianas?|homosexuales|trans|vouchers?|seccion 8|section 8|plan 8)";
const GRUPO_EN = "(?:kids?|child(?:ren)?|babies|minors|famil(?:y|ies)|pregnant(?: women)?|adults?|couples?|singles?|married(?: people)?|wom[ae]n|m[ae]n|females?|males?|ladies|gentlemen|christians?|catholics?|jews|jewish|muslims?|hispanics?|latin[oa]s?|dominicans?|mexicans?|puerto ricans?|haitians?|americans?|whites?|blacks?|asians?|arabs?|immigrants?|undocumented|citizens?|disabled(?: people)?|wheelchairs?|gays?|lesbians?|vouchers?|section 8|housing assistance)";
const EXC_ES = "(?:no|nada de|prohibid[oa]s?|excepto|menos)(?: (?:se|les?|los|las|a|con|para|personas|gente|aceptamos|aceptan|acepto|admitimos|admiten|admito|permitimos|permiten|permito|rentamos|rentan|rento|rentar|alquilar|alquilamos|alquilo|queremos|quiero|recibimos|recibo|tomamos))*";
const SOLO_ES = "(?:solo|solamente|unicamente|exclusiv[oa](?:mente)?|nada mas|preferimos|preferible(?:mente)?|prefiero|preferiria(?:mos)?|(?:se )?prefieren?|de preferencia)(?: (?:se|a|con|para|personas|gente|aceptamos|aceptan|acepto|rentamos|rento|rentar|alquilar|aceptar|alquilamos|alquilo|una?))*";
const EXC_EN = "(?:no|not|cannot accept|do not accept|dont accept|don t accept|we don t take|wont accept|won t accept)(?: (?:to|for|with|any|accept|accepting|accepted|allow|allowing|taking|take|renting|rent|people))*";
const SOLO_EN = "(?:only|exclusively|prefer|prefers|preferred|preferably|we prefer|looking for)(?: (?:to|for|with|a|rent|renting|accept|accepting))*";
const SEGURAS = [`${EXC_ES} ${GRUPO_ES}`, `${SOLO_ES} ${GRUPO_ES}`, `${GRUPO_ES} (?:solamente|unicamente|preferible(?:mente)?)`, `sin (?:nin[oa]s?|hij[oa]s|bebes|menores|familias?|vouchers?|seccion 8|section 8)`,
  `${EXC_EN} ${GRUPO_EN}`, `${SOLO_EN} ${GRUPO_EN}`, `${GRUPO_EN} (?:only|preferred|not allowed|not accepted|not welcome|need not apply)`].map((x) => new RegExp(` (${x}) `));
const DUDOSAS = [`(?:no|solo|solamente|prohibid[oa]s?|prefi?er\\w+) (?:\\w+ ){1,3}${GRUPO_ES}`, `(?:ideal|perfect[oa]|excelente|pensad[oa]|recomendad[oa]) para (?:\\w+ ){0,2}(?:${GRUPO_ES}|estudiantes|jovenes|profesionales|una sola persona|personas? (?:sola|mayor|tranquila|madura)s?)`,
  `(?:no|not|only|prefer\\w*) (?:\\w+ ){1,3}${GRUPO_EN}`, `(?:ideal|perfect|great|best|suited) for (?:\\w+ ){0,2}(?:${GRUPO_EN}|students|young|professionals|one person|mature)`,
  "gente (?:decente|como nosotros|de bien)", "(?:vecindario|barrio|zona|area|edificio) (?:\\w+ ){0,1}(?:latin[oa]|hispan[oa]|american[oa]|cristian[oa]|judi[oa]|exclusiv[oa]|de familias)", "(?:hispanic|latino|white|black|christian|jewish|exclusive|family) (?:neighborhood|community|area|building)",
  "(?:papeles|estatus|status) (?:en regla|legal|migratori[oa])", "(?:legal|immigration) status", "(?:english speakers?|debe hablar|must speak|hable ingles)"].map((x) => new RegExp(` (${x}) `));
/* No saltan: el animal de servicio, lo que la casa SÍ tiene y las reglas de seguridad que no excluyen a nadie de vivir ahí. */
const ACLARA = / (?:no (?:es|son) (?:obligatori[oa]s?|necesari[oa]s?)|no (?:discriminamos|importa|se discrimina)|we do not discriminate|regardless of) /;
const primera = (T: string, L: RegExp[]) => { for (const r of L) { const m = r.exec(T); if (m) return m[1]!; } return null; };
/* Una frase puede partirse en dos campos o en dos oraciones: cada campo y cada oración se mira aparte, para no juntar «no» de una con «familias» de otra. */
const partes = (L: string[]) => L.flatMap((t) => (t ?? "").split(/[.;:!?\n·|]+/)).map(normalizar).filter((t) => t.trim());
export function varianteSegura(textos: string[]): string | null { for (const t of partes(textos)) { const x = ACLARA.test(t) ? null : primera(t, SEGURAS); if (x) return x; } return null; }
export function varianteDudosa(textos: string[]): string | null { for (const t of partes(textos)) { const x = primera(t, SEGURAS) ?? primera(t, DUDOSAS); if (x) return x; } return null; }

/* Comunidad: ¿la publicación OFRECE vivienda? («rento un cuarto», «room for rent»). Quien la busca («busco cuarto», «necesitamos apartamento») habla de sí mismo. */
const CASA = "(?:cuartos?|recamaras?|habitacion(?:es)?|apartamentos?|aptos?|casas?|rooms?|bedrooms?|apartments?|apts?|houses?|studios?|estudios?)";
const OFRECE = new RegExp(` (?:(?:se |le |les )?(?:renta|rento|rentamos|rentan|alquila|alquilo|alquilamos|ofrezco|disponible|sublet|renting|subarriendo) (?:\\w+ ){0,4}${CASA}|${CASA} (?:\\w+ ){0,3}(?:en renta|en alquiler|para rentar|para alquilar|for rent|available|disponibles?|to rent)|(?:tengo|hay|have) (?:\\w+ ){0,3}${CASA} (?:\\w+ ){0,3}(?:renta|rentar|alquiler|alquilar|rent|disponible|available)) `);
const BUSCA = / (?:busco|buscamos|busca|necesito|necesitamos|ando buscando|estoy buscando|estamos buscando|looking for|searching for|i need|we need|in search of|alguien (?:sabe|conoce|renta|alquila)|donde) /;
export const ofreceVivienda = (t: string) => OFRECE.test(normalizar(t));
export const esBusqueda = (t: string) => { const n = normalizar(t), b = BUSCA.exec(n), o = OFRECE.exec(n); return !!b && (!o || b.index < o.index); };

type Q = Pool | PoolClient;
export type Frenada = { frase: string };
/* Revisa los textos de un anuncio (nombre, descripción, lo que piden, contrato; en español y en inglés). Devuelve la primera frase que no
   puede ir, tal como está en la lista, para que el panel diga cuál quitar; null si todo pasa. */
export async function revisarTexto(es: string | string[], en: string | string[], c: Q = db(), lista?: string[]): Promise<Frenada | null> {
  const T = normalizar([...[es].flat(), ...[en].flat()].filter(Boolean).join(" · "));
  const extra = lista ?? (await c.query<{ phrase: string }>(`select phrase from fair_housing_phrases where active order by id`)).rows.map((x) => x.phrase);
  for (const f of [...BASE.map(([x]) => x), ...extra]) {
    const n = normalizar(f);
    if (n.trim().length >= 3 && T.includes(n)) return { frase: f };
  }
  const v = varianteSegura([...[es].flat(), ...[en].flat()]);
  return v ? { frase: v } : null;
}
