import "server-only";
import type { Pool, PoolClient } from "pg";
import type { CosaD } from "./derechos-comun";

/* 24 dic (carril Confianza, pieza 2; 1227) · La marca de retención de un aviso de derechos de autor. Lo ocultado por un aviso solo vuelve por el cierre del
   aviso o por la contranotificación (lib/derechos-vuelta.ts). Todo lo que vuelve a mostrar algo pregunta aquí antes y lo dice; la base lo vuelve a exigir con sus
   disparadores (derechos_retencion). Guardián derechosDeAutor. */
type Q = Pool | PoolClient | Pick<PoolClient, "query">;
export async function retenidoPor(c: Q, kind: string, id: string): Promise<string | null> {
  return ((await (c as PoolClient).query<{ n: string | null }>(`select derechos_retenido($1, $2) as n`, [kind, id])).rows[0]?.n) ?? null;
}
/* «Oculto por un aviso» y «oculto por otra causa» se distinguen por el motivo que guarda cada tabla (1227, derechos_oculto_por). */
export const SOLO_AVISO = "^Aviso de derechos de autor DA-[0-9]+$";
/* ¿Lo tiene oculto SOLO un aviso? Entonces quien quiera ocultarlo por otra causa puede: su motivo reemplaza al del aviso y, al soltarlo, sigue oculto. */
export async function soloPorAviso(c: Q, kind: CosaD, id: string): Promise<boolean> {
  return !!(await (c as PoolClient).query<{ v: boolean }>(`select derechos_retenido($1, $2) is not null and derechos_oculto_por($1, $2) = 'aviso' as v`, [kind, id])).rows[0]?.v;
}
/* Anota la otra causa de algo que ya ocultaba un aviso (quien oculta solo lo visible no encuentra qué cambiar). false: no lo oculta un aviso. */
export async function otraCausa(c: Q, kind: CosaD, id: string, motivo: string): Promise<boolean> {
  return !!(await (c as PoolClient).query<{ v: boolean }>(`select derechos_otra_causa($1, $2, $3) as v`, [kind, id, motivo])).rows[0]?.v;
}
/* El texto para el equipo, o null si nada lo retiene. Se llama al resolver a favor lo que lo tenía oculto: eso queda resuelto y sigue oculto solo por el aviso, así que vuelve cuando se suelte. */
export async function noVuelve(c: Q, kind: CosaD, id: string, E2: (a: string, b: string) => string): Promise<string | null> {
  const n = await retenidoPor(c, kind, id);
  if (n) await (c as PoolClient).query(`select derechos_queda_por_aviso($1, $2)`, [kind, id]);
  return n ? E2(`Lo oculta el aviso de derechos de autor ${n}: vuelve solo cuando ese aviso se levante o con la respuesta de quien lo publicó.`, `Copyright notice ${n} keeps it hidden: it comes back on its own only when that notice is lifted or with the answer of whoever posted it.`) : null;
}
/* 24 dic · Lo mismo, dicho al negocio en su panel: volver a encenderlo no lo muestra, así que no se le dice «listo». null si nada lo retiene. */
export async function avisoPanel(c: Q, kind: CosaD, id: string): Promise<{ es: string; en: string } | null> {
  return (await retenidoPor(c, kind, id)) ? { es: "Está oculto por un aviso de derechos de autor. Contéstalo en Mi cuenta › Moderación.", en: "It’s hidden by a copyright notice. Answer it in My account › Moderation." } : null;
}
/* Los avisos de siempre («Puedes apelar») se callan: ya sale el del aviso de derechos. */
export async function calla(kind: string, id: string): Promise<boolean> {
  const { db } = await import("./db");
  return !!(await retenidoPor(db(), kind, id).catch(() => null));
}
export const RAZON = (numero: string) => `Aviso de derechos de autor ${numero}`;
