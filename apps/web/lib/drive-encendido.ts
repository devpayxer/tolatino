/* 24 dic · ¿DoorDash puede llevar una entrega hoy, en alguna ciudad abierta? Mi cuenta (Perfil y Privacidad) dice a quién se le dan los datos de la persona solo si puede pasar: con
   «reparto.drive» apagado en todas, no se nombra. Se mira en todas (no en la suya): quien pide de paso en otra ciudad también debe saberlo. */
import { db } from "./db";
export const drivePuedeLlevar = async (): Promise<boolean> =>
  (await db().query<{ si: boolean }>(`select exists (select 1 from cities ci where flag_en_ciudad('reparto.drive', ci.id)) as si`)).rows[0]?.si === true;
