import "server-only";
import { huella } from "../cifrado";
import { db } from "../db";
import { cuentaTope, sumarTope } from "../topes";

/* Seguridad · S-78 · Lo que se pregunta de la baja (STOP) de un teléfono ANTES de pedirle algo. Quien decide si un SMS sale sigue siendo lib/sms/index.ts.
   null = no se pudo leer. Guardián avisosPorSuPuerta. */
const DIA = 86_400;
export async function bajaDe(tel: string): Promise<boolean | null> {
  try { return (await db().query<{ v: boolean }>(`select sms_en_baja($1) as v`, [huella(tel)])).rows[0]?.v ?? null; } catch { return null; }
}
/* El código que alguien pide para un teléfono de baja, además del tope por hora: hasta CODIGOS_BAJA_DIA al día por número y por quien lo pide (la dirección de
   pedirCodigo) y, entre todos, hasta codigos_stop_dia por número (Configuración › Avisos y canales). Lo que no cabe en lo suyo no gasta de lo de todos. Se suma y se
   lee en una sola sentencia de la base (tope_sumar): dos peticiones a la vez no toman el mismo lugar. */
export const CODIGOS_BAJA_DIA = 5;
export async function cabeCodigo(tel: string, ip: string | null): Promise<"cabe" | "tope" | null> {
  const b = await bajaDe(tel);
  if (b === null) return null;
  if (!b) return "cabe";
  try {
    if ((await sumarTope("codigo_baja", `${tel}:${ip ?? "sin-ip"}`, { ventanaS: DIA })) > CODIGOS_BAJA_DIA) return "tope";
    const total = (await db().query<{ t: number }>(`select cfg_int('codigos_stop_dia') as t`)).rows[0]!.t;
    return (await sumarTope("codigo_baja_total", tel, { ventanaS: DIA })) <= total ? "cabe" : "tope";
  } catch { return null; }
}
/* ¿Está de baja el teléfono de otra persona? Solo se le dice a alguien con sesión y de hasta `tope` números distintos al día (el mismo número otra vez no
   cuenta), para que no sirva de lista. Cambiar el teléfono y Mandao llevan cada uno su cuenta. */
export async function mirarBaja(para: "baja_tel" | "baja_mandao", userId: string, tel: string, tope: number): Promise<"baja" | "no" | "tope" | null> {
  const uno = `${userId}:${tel}`;
  try {
    if (!(await cuentaTope(para, uno, DIA))) {
      if ((await sumarTope(para, userId, { ventanaS: DIA })) > tope) return "tope";
      await sumarTope(para, uno, { ventanaS: DIA });
    }
  } catch { return null; }
  const b = await bajaDe(tel);
  return b === null ? null : b ? "baja" : "no";
}
