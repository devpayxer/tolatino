import "server-only";
import { qAcceso } from "./acceso-db";
import { db } from "./db";
import { HILO_DE_ANTES, YA_ERA_DE_OTRO } from "./de-quien-sql";

/* 2 ene · ¿Esta operación terminó con otra persona al frente del negocio? El detalle del panel la trata como si no existiera (lib/de-quien-sql). */
export async function yaEraDeOtro(negocio: string, numero: string): Promise<boolean> {
  return (await db().query<{ si: boolean }>(`select ${YA_ERA_DE_OTRO()} as si from operations o where o.business_id = $1 and o.number = $2`, [negocio, numero])).rows.some((x) => x.si);
}
export async function hiloDeAntes(negocio: string, hilo: string | null): Promise<boolean> {
  return !!hilo && (await qAcceso<{ si: boolean }>({ negocio }, `select ${HILO_DE_ANTES("t")} as si from chat_threads t where t.business_id = $1 and t.id = $2::bigint`, [negocio, hilo])).rows[0]?.si === true;
}
