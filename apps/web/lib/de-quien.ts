import "server-only";
import { qAcceso } from "./acceso-db";
import { db } from "./db";
import { HILO_DE_ANTES, MSJ_DE_ANTES, YA_ERA_DE_OTRO } from "./de-quien-sql";

/* 2 ene · ¿Esta operación terminó con otra persona al frente del negocio? El detalle del panel la trata como si no existiera (lib/de-quien-sql). */
export async function yaEraDeOtro(negocio: string, numero: string): Promise<boolean> {
  return (await db().query<{ si: boolean }>(`select ${YA_ERA_DE_OTRO()} as si from operations o where o.business_id = $1 and o.number = $2`, [negocio, numero])).rows.some((x) => x.si);
}
/* ¿Ese mensaje se queda con quien la atendió antes? Por su conversación entera o por estar contestado de antes. */
export async function mensajeDeAntes(negocio: string, msg: string | null): Promise<boolean> {
  return (await qAcceso<{ si: boolean }>({ negocio }, `select ${HILO_DE_ANTES("t")} or ${MSJ_DE_ANTES("m", "$1", "t.id")} as si from chat_messages m join chat_threads t on t.id = m.thread_id where t.business_id = $1 and m.id = $2::bigint`, [negocio, msg])).rows[0]?.si !== false;
}
