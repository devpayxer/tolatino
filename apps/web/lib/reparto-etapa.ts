import "server-only";
import { db } from "./db";

/* 9dd-5 (decisión BN; plan doordash-drive.md §7) · El candado de etapa del reparto. Se abre con el repartidor del negocio (el fijo) y DoorDash Drive de
   respaldo; el repartidor independiente de To'Latino, Envíos y Mandao (y sus accesorios: la llamada con número oculto, el chat del cliente y «Cobrar ahora»)
   son la SEGUNDA etapa: no se borran, quedan APAGADOS. La base lo decide (platform_config «reparto_etapa», 0410: con 1 los siete interruptores cuentan
   apagados en flag_en_ciudad / flag_para y no se pueden encender); aquí se dice en palabras y cada entrada de esas funciones lo pregunta ANTES de hacer
   nada, aunque alguien llame la acción directo (guardián segundaEtapaApagada; al revés: alrevesSegundaEtapa). */
export type Bi = { es: string; en: string };

/* Los siete interruptores de la segunda etapa (los mismos de reparto_segunda_etapa_clave en la base). */
export const CLAVES_SEGUNDA_ETAPA = ["reparto.independientes", "reparto.envios", "reparto.mandao", "reparto.llamada_oculta", "reparto.chat_cliente", "repartidor.cobrar_ahora", "repartidor.dinero"] as const;
export const esClaveSegundaEtapa = (k: string): boolean => (CLAVES_SEGUNDA_ETAPA as readonly string[]).includes(k);

/* Lo que se dice cuando algo de la segunda etapa se pide con la etapa 1. */
export const ETAPA1_MSG: Bi = { es: "Esto llega en la segunda etapa. Todavía no está disponible.", en: "This arrives in the second stage. It is not available yet." };
/* La etapa del reparto (1 o 2). Sin fila, 1: falla cerrada. */
export async function etapaReparto(): Promise<number> {
  const n = (await db().query<{ e: number }>(`select reparto_etapa_actual() as e`)).rows[0]?.e;
  return Number.isFinite(Number(n)) && Number(n) >= 1 ? Number(n) : 1;
}

/* ¿Está abierta la segunda etapa? (independiente, Envíos, Mandao, llamada oculta, chat del cliente y «Cobrar ahora»). */
export async function segundaEtapaAbierta(): Promise<boolean> {
  return (await etapaReparto()) >= 2;
}
