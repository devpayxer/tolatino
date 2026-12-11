/* 11 dic (OP1 · C) · El texto como lo leería una persona, para BUSCAR teléfonos, correos y números privados (nunca para guardarlo: lo que se guarda
   es lo que se escribió). Puro (sin base ni cookies): lo corren el teléfono y el servidor (comunidad-filtro.ts, resenas.ts, mensajes.ts). La base
   hace lo mismo con com_normal() (0397) y lo impone en cada texto de la Comunidad (guardián comunidadSinTelefonos).
   Sin esto, «５７０５５５０１２３» (ancho completo), «570​555​0123» (U+200B entre los números), «٥٧٠…» (dígitos árabes), «5️⃣7️⃣…», «570·555·0123» o
   «ana＠correo．com» pasaban el filtro y se veían como un teléfono o un correo.
   - NFKC: ancho completo, matemáticos y en círculo → los de siempre; ＠ y ． → @ y .
   - Fuera lo invisible: caracteres de formato (U+200B, U+2060, U+00AD, U+202E…), los ignorables por defecto (selectores de variante, U+FEFF…) y
     las marcas que se pegan a otra letra (la tecla de 5️⃣, U+20E3).
   - Los dígitos de cualquier sistema (árabe, devanagari, bengalí…) → 0–9: Unicode los pone en tramos de diez seguidos, del 0 al 9.
   - Solo lo que tiene FORMA de teléfono (3-3-4, con o sin el 1 y paréntesis) con separadores raros en medio (·, /, _, raya, |, ~, *) se lee como
     570-555-0123. Nunca se pasan esos separadores a «-» en todo el texto: fechas como «12/13/2026 11/12/2026» o «2026 · 14 · 5» se volverían
     «teléfonos» (revisión de OP1 · C; com5tel y alrevesComunidadNormal lo prueban). */
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Mn}\p{Me}]/gu;
const DIGITO = /\p{Nd}/u, DIGITOS = /\p{Nd}/gu;
const SEP = "[\\s.()\\u2010-\\u2015\\u2212\\u00B7\\u2022\\u2219\\u22C5\\u30FB\\uFF65/_|~*-]";
const TELEFONO = new RegExp(`(^|\\D)(?:\\+?1${SEP}*)?\\(?(\\d{3})\\)?${SEP}*(\\d{3})${SEP}*(\\d{4})(?!\\d)`, "g");
const cero = new Map<number, number>();
/* El 0 del tramo de un dígito: hacia atrás mientras siga siendo dígito (los tramos pegados, como los matemáticos, van de diez en diez). */
function valor(ch: string): string {
  const cp = ch.codePointAt(0)!;
  if (cp < 0x80) return ch;
  let z = cero.get(cp);
  if (z === undefined) {
    z = cp;
    for (let i = 0; i < 80 && DIGITO.test(String.fromCodePoint(z - 1)); i++) z--;
    cero.set(cp, z);
  }
  return String((cp - z) % 10);
}
export function normalizarDatos(t: string): string {
  return String(t ?? "").normalize("NFKC").replace(INVISIBLE, "").replace(DIGITOS, valor).replace(TELEFONO, "$1$2-$3-$4");
}
