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
const NAC_ES = "hispan[oa]s?|latin[oa]s?|dominican[oa]s?|mexican[oa]s?|puertorriquen[oa]s?|boricuas?|cuban[oa]s?|haitian[oa]s?|venezolan[oa]s?|colombian[oa]s?|salvadoren[oa]s?|guatemaltec[oa]s?|honduren[oa]s?|nicaraguenses?|ecuatorian[oa]s?|peruan[oa]s?|brasilen[oa]s?|jamai(?:quin|can)[oa]s?|centroamerican[oa]s?|african[oa]s?|asiatic[oa]s?|chin[oa]s|indi[oa]s|arabes?|gring[oa]s?|gitan[oa]s?|extranjer[oa]s?|inmigrantes?|indocumentad[oa]s?|ilegales|ciudadan[oa]s|residentes legales";
const FE_ES = "cristian[oa]s?|catolic[oa]s?|evangelic[oa]s?|pentecostal(?:es)?|judi[oa]s?|musulman(?:a|as|es)?|hindu(?:es)?|mormon(?:a|as|es)?|ate[oa]s?|testigos de jehova|herman[oa]s en cristo";
const AYUDA_ES = "vouchers?|vales? (?:de|para la?) (?:vivienda|renta)|seccion (?:8|ocho)|section (?:8|eight)|sec ?8|s8|plan (?:8|ocho)|hud|ssi|welfare|(?:ayudas?|asistencias?|subsidios?|programas?) (?:del? (?:gobierno|renta|vivienda|ayuda|asistencia)|public[oa])";
const NINOS_ES = "nin(?:it)?[oa]s?|nen(?:e|a|it[oa])s?|hij(?:it)?[oa]s|bebe?(?:it[oa])?s?|infantes|adolescentes|menores(?! (?:de|a) (?:\\w+ )?(?:mes|meses|dolares))";
const PERSONA_ES = `(?:personas?|gente|inquilin[oa]s?) (?:sol[oa]s|sola|mayor(?:es)?|blanc[oa]s?|negr[oa]s?|moren[oa]s?|de color|de la iglesia|enfermas?|en sillas? de ruedas|con (?:nin[oa]s|hij[oa]s|discapacidad(?:es)?|papeles|vouchers?)|sin (?:nin[oa]s|hij[oa]s|papeles)|${NAC_ES}|${FE_ES})`;
const GRUPO_ES = `(?:${NINOS_ES}|familias?|embarazadas?|adult[oa]s|jovenes|viej[oa]s|ancian[oa]s|envejecientes|jubilad[oa]s|parejas?|matrimonios?|solter[oa]s?|casad[oa]s|(?:madres?|padres?|mamas?|papas?) solter[oa]s?|mujer(?:es)?|hombres?|damas|caballeros?|senor(?:as|es|itas?)|chic[oa]s|muchach[oa]s|varon(?:es)?|${NAC_ES}|${FE_ES}|american[oa]s?|blanc[oa]s|negr[oa]s|moren[oa]s|discapacitad[oa]s?|minusvalid[oa]s?|enferm[oa]s|${PERSONA_ES}|sillas? de ruedas|gays?|lesbianas?|homosexuales|heterosexuales|transexuales|trans|${AYUDA_ES})`;
const NAC_EN = "hispanics?|latin[oa]s?|dominicans?|mexicans?|puerto ricans?|cubans?|haitians?|venezuelans?|colombians?|salvadorans?|guatemalans?|hondurans?|jamaicans?|africans?|indians?|asians?|chinese|arabs?|immigrants?|foreigners?|aliens|illegals|undocumented|non citizens?|(?:us |u s |american |legal )?citizens?|legal residents?|caucasians?|(?:spanish|english) speakers?";
const FE_EN = "christians?|catholics?|evangelicals?|pentecostals?|jews|jewish|muslims?|hindus?|mormons?|atheists?|jehovah s witnesses|jehovahs witnesses";
const AYUDA_EN = "vouchers?|housing (?:vouchers?|assistance|choice vouchers?)|section (?:8|eight)|sec ?8|s8|hud|ssi|welfare|(?:gov|govt|gov t|government|public|rental|rent) (?:assistance|aid|help|programs?)|disability income";
const NINOS_EN = "kids?|child(?:rens?)?|babies|infants?|toddlers?|teen(?:ager)?s?|minors|boys?|girls?";
/* Un color o «americano» también describe una cocina: cuenta si habla de gente («whites only», «no blacks», «white tenants»), no de cosas («white appliances»). */
const COLOR_EN = "whites|blacks|americans|(?:white|black|american)(?= (?:$|people|persons?|tenants?|renters?|famil|roommates?|only $|preferred|applicants?|couples?|wom|men |man |female|male))";
const GRUPO_EN = `(?:${NINOS_EN}|(?:single |unwed |unmarried )(?:moms?|mothers?|parents?|couples?|people)|famil(?:y|ies)(?! (?:rooms?|homes?|house|houses|size|style|dwelling|unit|units))|pregnant(?: women)?|adults?|seniors?(?! discount)|elderly|retirees?|empty nesters?|couples?(?! (?:of|blocks?|minutes?|miles?|steps?|hours?|days?|left|more))|singles?(?! (?:famil|car|room|bed|unit|level|story|floor|payment|bath|use|sink|door|pane|garage|stall))|married(?: people)?|wom[ae]n|m[ae]n|females?|males?|ladies|gentlemen|${FE_EN}|${NAC_EN}|${COLOR_EN}|disabled(?: people)?|handicapped|able bodied|mental(?:ly)? ill(?:ness)?|people with (?:kids|children|disabilities|vouchers?)|wheelchairs?(?! (?:access|ramp|lift))|gays?|lesbians?|transgenders?|${AYUDA_EN})`;
const EXC_ES = "(?:no|nada de|prohibid[oa]s?|excepto|menos)(?: (?:se|les?|los|las|a|con|para|es|son|apt[oa]s?|aptos|personas|gente|aceptamos|aceptan?|acepto|admitimos|admiten?|admito|permitimos|permiten?|permito|rentamos|rentan?|rento|rentar|alquilar|alquilan?|alquilamos|alquilo|queremos|quiero|recibimos|reciben?|recibo|tomamos))*";
const SOLO_ES = "(?:solo|solamente|unicamente|exclusiv[oa](?:mente)?|nada mas|preferimos|preferible(?:mente)?|prefiero|preferiria(?:mos)?|(?:se )?prefieren?|de preferencia|tienen? que ser|debe(?:n)? ser)(?: (?:se|a|con|para|personas|gente|aceptamos|aceptan|acepto|rentamos|rento|rentar|alquilar|aceptar|alquilamos|alquilo|una?))*";
const EXC_EN = "(?:no|not|cannot|can t|cant|do not|dont|don t|does not|doesn t|doesnt|will not|wont|won t|unsuitable|prohibited)(?: (?:to|for|with|any|a|place|suitable|ideal|intended|appropriate|people|accept|accepts|accepting|accepted|allow|allows|allowing|taking|take|takes|renting|rent|lease|want))*";
const SOLO_EN = "(?:only|exclusively|prefer|prefers|preferred|preferably|we prefer|looking for|seeking|strictly)(?: (?:to|for|with|a|an|rent|renting|accept|accepting))*";
const PERS_EN = "(?: (?:tenants?|renters?|roommates?|people|persons?|applicants?|couples?|famil(?:y|ies)|households?|home|building|community))?";
const SEGURAS = [`${EXC_ES} ${GRUPO_ES}`, `${SOLO_ES} ${GRUPO_ES}`, `${GRUPO_ES} (?:solamente|unicamente|preferible(?:mente)?)`, `sin (?:${NINOS_ES}|familias?|parejas?|${AYUDA_ES})(?! (?:pagan|gratis|cuesta))`,
  `${GRUPO_ES} (?:no|sol[oa]s?)(?= $)`, `${GRUPO_ES} no (?:son |estan |se )?(?:permitid[oa]s?|aceptad[oa]s?|admitid[oa]s?|permiten|aceptan|admiten)`, `libres? de (?:${NINOS_ES})`, "no acept\\w+ (?:ningun )?programas?", "(?:gente|personas?|parejas?|matrimonios?|solo) (?:que no tengan?|sin) (?:nin[oa]s|hij[oa]s)",
  `${EXC_EN} ${GRUPO_EN}`, `${SOLO_EN} ${GRUPO_EN}`, `${GRUPO_EN}${PERS_EN} (?:(?:welcome )?only|preferred|wanted|(?:are |is )?(?:not (?:allowed|permitted|accepted|welcome)|prohibited)|need not apply)`,
  "(?:kids?|child(?:ren)?) free|childless|without (?:kids|children)",
  // El animal de servicio o de apoyo se acepta siempre: decir que no es descartar a alguien por su discapacidad. («Esa» en español es otra cosa: solo cuenta sola o con lo que sigue en inglés.)
  `(?:no|nada de|prohibid[oa]s?)(?: (?:se|les?|los|las|con|son|aceptamos|aceptan?|acepto|admitimos|admiten?|permitimos|permiten?|permito))* (?:animal(?:es)?|perros?) de (?:servicio|apoyo|asistencia|soporte)`,
  `${EXC_EN} (?:service|emotional support|support|assistance) (?:animals?|dogs?|pets?)(?! (?:fees?|charges?|deposits?|rent))`, "(?:service|emotional support|support) (?:animals?|dogs?) (?:(?:are )?not (?:allowed|permitted|accepted|welcome)|prohibited)", "no esas?(?= (?:$|allowed|accepted|please|or|and|pets))",
  "green cards? (?:holders? )?(?:only|required|needed|obligatori[oa])",  `must be (?:a |an )?(?!adult)${GRUPO_EN}`].map((x) => new RegExp(` (${x}) `));
/* Para lo dudoso, un color o «americano» cuenta solo si dice de quién habla («paredes blancas» no). */
const SIN_COLOR = GRUPO_ES.replace("american[oa]s?|blanc[oa]s|negr[oa]s|moren[oa]s|", "");
const DUDOSAS = [`(?:no|solo|solamente|prohibid[oa]s?|prefi?er\\w+) (?:\\w+ ){1,3}${SIN_COLOR}`, `(?:ideal|perfect[oa]|excelente|pensad[oa]|recomendad[oa]) para (?:\\w+ ){0,2}(?:${GRUPO_ES}|estudiantes|profesionales|una sola persona|personas? (?:sola|mayor|tranquila|madura)s?)`,
  `(?:no|not|only|prefer\\w*) (?:\\w+ ){1,3}${GRUPO_EN}`, `(?:ideal|perfect|great|best|suited) for (?:\\w+ ){0,2}(?:${GRUPO_EN}|students|young|professionals|one person|mature)`,
  "gente (?:decente|como nosotros|de bien)", "(?:vecindario|barrio|zona|area|edificio) (?:\\w+ ){0,1}(?:latin[oa]|hispan[oa]|american[oa]|cristian[oa]|judi[oa]|exclusiv[oa]|de familias)", "(?<! (?:multi|single|two|three) )(?:hispanic|latino|white|black|christian|jewish|exclusive|family|adult|mature) (?:neighborhood|community|area|building)|(?:hispanic|latino|christian|jewish|integrated) (?:neighborhood|community|area|building)",
  "(?:papeles|estatus|status) (?:en regla|legal|migratori[oa])|(?:solo |debe\\w* |tienen? que )(?:\\w+ ){0,2}(?:con |tener )papeles", "(?:legal|immigration) status", "english speakers?|must speak|(?:debe\\w*|tienen? que) hablar|hable ingles|ingles obligatorio",
  "solo (?:para )?(?:una|1) (?:sola )?persona|personas? solas?", "(?:max\\w*|no more than) (?:of )?(?:one|two|1|2|un|una|dos) (?:child(?:ren)?|kids?|nin[oa]s?|hij[oa]s?)", "sin programas?", "(?:under|over|menores de|mayores de) (?!(?:18|21|62) )\\d\\d(?! (?:mes|meses|months))", "healthy (?:tenants?|people|persons?)|(?:personas?|gente) san[oa]s?",
  "mature (?:adults?|individuals?|persons?|people|couples?|tenants?|ladies|gentlem[ae]n|wom[ae]n|m[ae]n)|empty nesters?|senior (?:building|community|living|complex|apartments?)|traditional (?:famil\\w+|couples?)|famili\\w+ tradicional(?:es)?",
  `(?:${FE_EN}) (?:homes?|house|households?|famil\\w+|believing|values|environment)|(?:bible|god) (?:believing|fearing)|(?:hogar|casa|famili\\w+|ambiente|matrimonio|inquilin[oa]s?) (?:${FE_ES})`,
  `(?:${NAC_EN}|${FE_EN}|females?|males?|single|married|disabled) (?:tenants?|renters?|roommates?|applicants?)|able bodied|must be able to climb|(?:capaz de|debe\\w* poder|que pueda) subir (?:las )?escaleras`,
  `que sean? ${SIN_COLOR}`, "gente (?:joven|mayor|madura|adulta)|jovenes (?:estudiantes|profesionales|trabajador\\w+)|paisan[oa]s?|con papeles(?= (?:$|solamente))|green cards?|tarjeta verde",
  "para (?:una? )?(?:senorit(?:a|as|o|os)|caballeros?|damas?|mujer(?:es)?|hombres?|chic[oa]s?|muchach[oa]s?|senoras?)(?! (?:y|o|and) )"].map((x) => new RegExp(` (${x}) `));
/* No saltan: el animal de servicio, lo que la casa SÍ tiene y las reglas de seguridad que no excluyen a nadie de vivir ahí. */
const ACLARA = / (?:no (?:es|son) (?:obligatori[oa]s?|necesari[oa]s?)|no (?:discriminamos|importa|se discrimina)|we do not discriminate|regardless of) /;
/* Lo que habla de otra cosa (los niños no pagan, algo no se pregunta, cómo es la entrada, quién firma, reglas de seguridad) se quita del texto antes de mirarlo: solo ese pedazo, y lo
   que quede en la misma oración se mira igual. Nada de esto cruza un «no», «sin» o «solo» que empiece otra idea. */
const W = "(?:(?!(?:no|not|sin|solo|only|never|nada|unicamente) )\\w+ )";
const NINO = "(?:kids?|child(?:ren)?|nin[oa]s?|hij[oa]s|menores|minors)";
const NEUTRA = new RegExp(` (?:${[
  `(?:no|sin) (?:hay |se )?(?:extra |additional |adicional )?(?:fees?|charges?|cargos?|costos?|deposit|cobra|cobramos|cobro) ${W}{0,3}${NINO}`,
  `(?:no|not|dont|don t) (?:se )?(?:pedimos|preguntamos|pide|pregunta|requerimos|requiere|ask|require|(?:need|necesitas?|necesitan|hace falta)(?= (?:(?:an?|una?|tu|your|any) )?(?:green|tarjeta|papeles|papers|ssn|social|seguro|credit|status|estatus|itin|visa)))(?: ${W.slice(0, -2)})){0,4}`,
  `no ${W}{0,2}(?:accesible|accessible|step|steps|escalones)(?: (?:para|for|to) (?:sillas? de ruedas|wheelchairs?))?`,
  `(?:no )?(?:${NINO}|famil(?:y|ies)|seniors?)(?: s)? (?:fees?|charges?|surcharges?|discounts?|deposits?)`,
  `(?:(?:no|only|solo|solamente|unicamente|solo aplica a) )?(?:minors?|menores|adults?|adult[oa]s)(?: (?:de edad|may|can|on|in|the|lease|contract|contrato|que|pueden|debe\\w*|must|el)){0,4} (?:sign\\w*|firm\\w+)`,
  `(?:no (?:se )?(?:permiten? |aceptan? |dejen? )?)?${NINO} (?:sol[oa]s|sin (?:supervision|un adulto|adultos?)|unattended|unsupervised|alone) (?:en|in|at|near|on|by)`,
  `(?:not (?:just|only)|no (?:solo|solamente|unicamente)) (?:for|para) \\w+`, "men (?:working|at work)", "no (?:green cards?|papers) (?:needed|required|necessary)",
  `no (?:hay |tiene )?(?:parques?|juegos|escuelas?|guarderia|area|playgrounds?|parks?|schools?|daycare) (?:para|de|for) ${NINO}`,
  `no importa (?:si |que )?${W}{0,3}(?:${NINOS_ES}|familias?|embarazadas?|vouchers?|papeles)`].join("|")}) `, "g");
const sinNeutro = (t: string) => t.replace(NEUTRA, " \u00b7 ");
const primera = (T: string, L: RegExp[]) => { for (const r of L) { const m = r.exec(T); if (m) return m[1]!; } return null; };
/* Una frase puede partirse en dos campos o en dos oraciones: cada campo y cada oración se mira aparte, para no juntar «no» de una con «familias» de otra. */
const partes = (L: string[]) => L.flatMap((t) => (t ?? "").replace(/\bsec\.\s*8/gi, "sec 8").split(/[.;:!?\n·|]+/)).map(normalizar).filter((t) => t.trim());
export function varianteSegura(textos: string[]): string | null { for (const t of partes(textos)) { const x = ACLARA.test(t) ? null : primera(sinNeutro(t), SEGURAS); if (x) return x; } return null; }
export function varianteDudosa(textos: string[]): string | null { for (const t of partes(textos)) { const n = sinNeutro(t), x = primera(n, SEGURAS) ?? primera(n, DUDOSAS); if (x) return x; } return null; }

/* Comunidad: ¿la publicación OFRECE vivienda? («rento un cuarto», «room for rent»). Quien la busca («busco cuarto», «necesitamos apartamento») habla de sí mismo. */
const CASA = "(?:cuartos?|recamaras?|habitacion(?:es)?|apartamentos?|aptos?|casas?|rooms?|bedrooms?|apartments?|apts?|houses?|studios?|estudios?)";
const OFRECE = new RegExp(` (?:(?:se |le |les )?(?:renta|rento|rentamos|rentan|alquila|alquilo|alquilamos|ofrezco|disponible|sublet|renting|subarriendo|rentarles?) (?:\\w+ ){0,4}${CASA}|${CASA} (?:\\w+ ){0,3}(?:en renta|en alquiler|para rentar|para alquilar|for rent|available|disponibles?|to rent)|(?:tengo|hay|have) (?:\\w+ ){0,3}${CASA} (?:\\w+ ){0,3}(?:renta|rentar|alquiler|alquilar|rent|disponible|available)) `);
/* Busca quien busca la CASA («busco cuarto», «looking for an apartment»), no quien busca a quién rentarle: ese ofrece, y se le mira. */
const NO_ES_CASA = "(?!(?:a |quien|alguien|inquilin|roomi|roommate|person|gente|tenant|someone|renter|mujer|hombre|muchach|senor|chic|parej|famili|wom|m[ae]n |female|male|rent(?:arle|arles|a|e|ing) ))";
const BUSCA = new RegExp(` (?:(?:busco|buscamos|busca|buscando|necesito|necesitamos|looking for|searching for|looking to rent|need|in search of) (?:${NO_ES_CASA}\\w+ ){0,4}${CASA}|(?:alguien (?:sabe|conoce)|donde) (?:\\w+ )?(?:renta|rentan|alquila|alquilan|hay|encuentro|consigo|puedo rentar)) `);
export const ofreceVivienda = (t: string) => OFRECE.test(normalizar(t));
export const esBusqueda = (t: string) => { const n = normalizar(t), b = BUSCA.exec(n), o = OFRECE.exec(n); return !!b && (!o || b.index < o.index); };

type Q = Pool | PoolClient;
export type Frenada = { frase: string };
/* Revisa los textos de un anuncio (nombre, descripción, lo que piden, contrato; en español y en inglés). Devuelve la primera frase que no
   puede ir, tal como está en la lista, para que el panel diga cuál quitar; null si todo pasa. */
export async function revisarTexto(es: string | string[], en: string | string[], c: Q = db(), lista?: string[]): Promise<Frenada | null> {
  const todos = [...[es].flat(), ...[en].flat()].filter(Boolean), T = [normalizar(todos.join(" · ")), ...partes(todos)].map(sinNeutro).join("|");
  const extra = lista ?? (await c.query<{ phrase: string }>(`select phrase from fair_housing_phrases where active order by id`)).rows.map((x) => x.phrase);
  for (const f of [...BASE.map(([x]) => x), ...extra]) {
    const n = normalizar(f);
    if (n.trim().length >= 3 && T.includes(n)) return { frase: f };
  }
  const v = varianteSegura(todos);
  return v ? { frase: v } : null;
}
