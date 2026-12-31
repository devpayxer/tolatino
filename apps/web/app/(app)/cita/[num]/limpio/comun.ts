import { fotoFondo } from "@tolatino/ui";

export const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w) } : undefined);
/* «VA EN CAMINO» → «Va en camino»: las etiquetas de hoy van en mayúsculas; aquí en frase, sin tocar los nombres propios. */
export const frase = (s: string, ...nombres: string[]) => {
  let t = s.replace(/ · /g, ", ").toLocaleLowerCase("es"); t = t.charAt(0).toLocaleUpperCase("es") + t.slice(1);
  for (const n of [...nombres, "To'Latino", "OK", "AM", "PM", "VIN"]) if (n) t = t.replace(new RegExp(`(?<![\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "giu"), () => n);
  return t;
};
/* En un aviso solo la primera frase va en negrita; el resto, en letra normal. */
export const partir = (s: string): [string, string] => { const m = /^([\s\S]{8,}?[.:])\s+(?=[¿¡A-ZÁÉÍÓÚÑ])/.exec(s); return m ? [m[1]!, s.slice(m[0].length)] : [s, ""]; };
export const hora12 = (m: number) => { const x = ((m % 1440) + 1440) % 1440, h = Math.floor(x / 60); return `${h % 12 || 12}:${String(x % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
/* «8 a 10 AM»: la franja en que llegan. */
export const franja12 = (a: number, b: number, es: boolean) => { const c = (m: number) => hora12(m).replace(":00", ""), [x, y] = [c(a), c(b)]; return `${x.slice(-2) === y.slice(-2) ? x.slice(0, -3) : x} ${es ? "a" : "to"} ${y}`; };
/* «Martes 29» en estas dos semanas; más lejos o ya pasado, «19 de diciembre». */
export const dia12 = (ymd: string, i: number, es: boolean) => { const cerca = i >= 0 && i <= 13, t = new Date(`${ymd}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { timeZone: "UTC", day: "numeric", ...(cerca ? { weekday: "long" as const } : { month: "long" as const }) });
  if (!cerca) return t; const d = String(Number(ymd.slice(8))), w = t.replace(/[\d,]/g, "").trim(); return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${d}`; };
/* La caja del dibujo: Servicio, Con, Carro, Día, Hora y Precio; lo demás que hoy se dice va al final, y lo que ya está en otro sitio (el negocio, su dirección, tú) no se repite. */
export const caja = (L: string[][], x: { es: boolean; negocio: string; lugar: string; yo: boolean; dia: string; hora: string; sinPrecio: boolean; lejos: boolean }): [string, string][] => {
  const N: Record<string, [string, string, number]> = { SERVICIO: ["Servicio", "Service", 0], SERVICE: ["Servicio", "Service", 0], CON: ["Con", "With", 1], WITH: ["Con", "With", 1], "VEHÍCULO": ["Carro", "Car", 2], VEHICLE: ["Carro", "Car", 2], TOTAL: ["Precio", "Price", 5], PRECIO: ["Precio", "Price", 5], PRICE: ["Precio", "Price", 5],
    "EN LA CONSULTA": ["Precio", "Price", 5], "AT THE VISIT": ["Precio", "Price", 5], "LA VISITA": ["La visita", "The visit", 5], "THE VISIT": ["La visita", "The visit", 5] };
  const out: [string, string, number][] = [[x.es ? "Día" : "Day", x.dia, 3], [x.es ? "Hora" : "Time", x.hora, 4]];
  for (const [k, v0] of L) {
    const v = v0!.replace(/ · /g, ", "), n = N[k!];
    if (/^(CUÁNDO|WHEN)$/.test(k!) || (n?.[2] === 1 && v === x.negocio) || (/^(DÓNDE|WHERE)$/.test(k!) && !x.lejos) || (/^(PARA|FOR)$/.test(k!) && x.yo) || (n?.[2] === 5 && x.sinPrecio)) continue;
    out.push(n ? [x.es ? n[0] : n[1], v, n[2]] : [frase(k!), v, 6]);
  }
  return out.map((r, i) => [r, i] as const).sort((a, b) => a[0][2] - b[0][2] || a[1] - b[1]).map(([r]) => [r[0], r[1]]);
};
/* El mismo día en medio de una frase: «viernes 1». */
export const diaFrase = (ymd: string, i: number, es: boolean) => { const d = dia12(ymd, i, es); return es ? d.charAt(0).toLowerCase() + d.slice(1) : d; };
