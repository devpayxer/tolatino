import "server-only";
import type { PoolClient } from "pg";
import { DIA_FE, horaFe } from "./fe-comun";
import type { Bi } from "./inscripciones-comun";

/* Seguridad · S-36 · El horario de misas o cultos que una iglesia puso en su herramienta, para su respuesta fija fuera de horario (lib/mensajes.ts ponerRespuestaFija). */
export type HoraCulto = { dow: number; min: number; label: Bi };

/* La ÚNICA lectura: el horario de siempre, por día de la semana. Los grupos no. En otra categoría, o sin horario puesto, nada. */
export async function horarioHabitualFe(c: Pick<PoolClient, "query">, negocio: string): Promise<HoraCulto[]> {
  return (await c.query<HoraCulto>(
    `select w.dow, w.start_min as min, w.label from worship_times w join businesses b on b.id = w.business_id and b.category_id = 'NEG-FE'
      where w.business_id = $1 and w.removed_at is null and w.kind in ('misa', 'culto', 'oracion') order by w.dow, w.start_min, w.id limit 40`, [negocio])).rows;
}

/* Lo que se agrega al texto: habla del horario de siempre («los domingos a las…»), nunca de hoy ni de una fecha. */
export function textoHorarioFe(H: HoraCulto[], lang: "es" | "en"): string {
  const en = lang === "en", G = new Map<string, Map<number, string[]>>();
  for (const h of H) {
    const k = (en ? h.label.en : h.label.es) || h.label.es, D = G.get(k) ?? new Map<number, string[]>();
    G.set(k, D.set(h.dow, [...(D.get(h.dow) ?? []), en ? horaFe(h.min) : `${Math.floor(h.min / 60) % 12 === 1 ? "a la" : "a las"} ${horaFe(h.min)}`]));
  }
  const y = (L: string[]) => (L.length < 2 ? L.join("") : `${L.slice(0, -1).join(", ")} ${en ? "and" : "y"} ${L[L.length - 1]}`);
  const dia = (d: number) => { const n = DIA_FE(!en)[d]![1]; return en ? `${n}s at` : `los ${n.endsWith("s") ? n : `${n}s`}`; };
  let t = "", faltan = false;
  for (const [k, D] of G) {
    const x = ` ${k}: ${[...D].map(([d, L]) => `${dia(d)} ${y(L)}`).join("; ")}.`;
    if (t.length + x.length > 600) { faltan = true; break; }
    t += x;
  }
  return t ? `${en ? " Our usual schedule:" : " Nuestro horario de siempre:"}${t}${faltan ? (en ? " See the rest on our page." : " El resto está en nuestra página.") : ""}` : "";
}
