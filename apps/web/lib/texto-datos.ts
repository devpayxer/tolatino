/* 11 dic (OP1 · C) · El texto como lo leería una persona, para BUSCAR teléfonos, correos y números privados (nunca para guardarlo: lo que se guarda
   es lo que se escribió). Puro (sin base ni cookies): lo corren el teléfono y el servidor (comunidad-filtro.ts, resenas.ts, mensajes.ts). La base
   hace lo mismo con com_normal() (0397) y lo impone en cada texto de la Comunidad (guardián comunidadSinTelefonos).
   Sin esto, «５７０５５５０１２３» (ancho completo), «570​555​0123» (U+200B entre los números), «٥٧٠…» (dígitos árabes), «5️⃣7️⃣…», «570·555·0123» o
   «ana＠correo．com» pasaban el filtro y se veían como un teléfono o un correo.
   - NFKC: ancho completo, matemáticos y en círculo → los de siempre; ＠ y ． → @ y .
   - Fuera lo invisible: caracteres de formato (U+200B, U+2060, U+00AD, U+202E…), los ignorables por defecto (selectores de variante, U+FEFF…) y
     las marcas que se pegan a otra letra (la tecla de 5️⃣, U+20E3).
   - Los dígitos de cualquier sistema (árabe, devanagari, bengalí…) → 0–9: Unicode los pone en tramos de diez seguidos, del 0 al 9.
   - Los separadores raros (raya, punto medio, guion bajo…) → «-», como los que ya miran los filtros; la barra, solo entre dígitos (570/555/0123),
     para que «wa.me/» siga siendo «wa.me/». */
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Mn}\p{Me}]/gu;
const DIGITO = /\p{Nd}/u, DIGITOS = /\p{Nd}/gu;
const SEPARADOR = /[‐-―−·•∙⋅・･_|~*]/g, BARRA = /(\d)\s*\/\s*(?=\d)/g;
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
  return String(t ?? "").normalize("NFKC").replace(INVISIBLE, "").replace(DIGITOS, valor).replace(SEPARADOR, "-").replace(BARRA, "$1-");
}
