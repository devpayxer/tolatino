import { fotoFondo } from "@tolatino/ui";

export const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w) } : undefined);
/* «VA EN CAMINO» → «Va en camino»: las etiquetas de hoy van en mayúsculas; aquí en frase, sin tocar los nombres propios. */
export const frase = (s: string, ...nombres: string[]) => {
  let t = s.replace(/ · /g, ", ").toLocaleLowerCase("es"); t = t.charAt(0).toLocaleUpperCase("es") + t.slice(1);
  for (const n of [...nombres, "To'Latino", "OK", "AM", "PM", "VIN"]) if (n) t = t.replace(new RegExp(`(?<![\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "giu"), () => n);
  return t;
};
/* La píldora sobra cuando el título ya dice lo mismo. */
export const repite = (pill: string, t: string) => { const T = t.toLocaleLowerCase("es"), p = pill.toLocaleLowerCase("es").split(/\s+/).filter((w) => w.length > 2 && !["por", "negocio", "business", "the"].includes(w)); return p.length > 0 && p.every((w) => T.includes(w.slice(0, 6))); };
/* En un aviso solo la primera frase va en negrita; el resto, en letra normal. */
export const partir = (s: string): [string, string] => { const m = /^([\s\S]{8,}?[.:])\s+(?=[¿¡A-ZÁÉÍÓÚÑ])/.exec(s); return m ? [m[1]!, s.slice(m[0].length)] : [s, ""]; };
/* «vie 1 ene · 4:30 PM – 5:00 PM» → Día y Hora; en lo demás, sin puntos decorativos. */
export const filas = (L: string[][], dia: string, hora: string): [string, string][] => L.flatMap(([k, v]): [string, string][] => {
  const c = /^(cu[aá]ndo|when)$/i.test(k!) ? v!.split(" · ") : [];
  return c.length === 2 ? [[dia, c[0]!], [hora, c[1]!]] : [[k!, v!.replace(/ · /g, ", ")]];
});
