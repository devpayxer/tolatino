import { cache } from "react";
import { db } from "@/lib/db";

/* 28 dic (LU) · El panel nuevo del negocio, detrás de «panel.limpio» (Sistema › Interruptores; nace apagado). Si no se puede leer, el panel de siempre:
   nadie se queda sin su panel por un interruptor. Una lectura por petición. */
export const panelLimpio = cache(async (): Promise<boolean> =>
  (await db().query<{ on: boolean }>(`select enabled as on from feature_flags where key = 'panel.limpio'`).catch(() => null))?.rows[0]?.on === true);
