import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";

/* 30 dic (LV, MF) · La app nueva del cliente, detrás de «cliente.limpio» (Sistema › Interruptores; nace apagado). Si no se puede leer, la app de siempre:
   nadie se queda sin la app por un interruptor. Una lectura por petición. */
export const clienteLimpio = cache(async (): Promise<boolean> =>
  (await db().query<{ on: boolean }>(`select enabled as on from feature_flags where key = 'cliente.limpio'`).catch(() => null))?.rows[0]?.on === true);
