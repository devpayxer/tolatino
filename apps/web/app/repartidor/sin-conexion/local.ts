"use client";
/* 8a · El Repartidor sin señal (fase8-apps.md §3.1 «Islas», §4 8a): lo que vive en el teléfono.
   - La COLA de pasos (recogí, llegué, entregado…) que se marcaron sin señal y se envían solos al volver (2l; el servidor ignora un paso
     repetido). Antes vivía en localStorage («tl-rep-cola-v1»): se pasa una vez al almacén y se borra de ahí.
   - El TURNO, solo dentro de la app To'Latino Repartidor: las entregas de hoy con lo que el repartidor ya ve en su pantalla para llevarlas
     (número, negocio y su dirección, nombre del cliente, dirección de entrega e indicaciones, cobrar o pagado). Sin teléfonos ni montos de
     propina. En la web no se guarda (sin la cáscara, la página sin señal no abre en frío de todos modos).
   Dónde: lib/nativo/almacen.ts (IndexedDB «tl-repartidor» en la web; TLLocal —llavero del teléfono, cifrado— en la app). Salir de la cuenta
   lo borra (olvidarTodo), menos los pasos sin enviar: se quedan con su dueño (`de`) y se envían cuando esa misma persona vuelve a entrar. */
import type { EntregaRep, PasoRep } from "@/lib/repartidor";
import { REPARTIDOR } from "@/lib/nativo/almacen";
import { esApp } from "@/lib/nativo/puente";

/* 9w-7 · «tramo»: un paso de un viaje (Envío o Mandao; numero = el id del tramo, a = «at_pickup» o «at_dropoff»). Solo «llegué» se encola; aceptar, recoger y
   entregar necesitan señal. */
/* 9w-12j4 · `no`: un «Llegué» guardado sin señal que, al enviarse, la base rechazó por DISTANCIA (ya estaba lejos del lugar, o sin ubicación). No se descarta ni se
   reenvía solo: queda con lo que dijo la base, en palabras, para que la persona lo reintente DESDE el lugar (viaje › «Reintentar»), y sobrevive a cerrar la app. */
export type Cola = { numero: string; paso: PasoRep | "tramo"; a?: string; efectivo?: number; at: number; no?: { es: string; en: string }; de?: string }[];
type FilaCola = Cola[number] & { id: string; dejada?: boolean };
/* De quién es lo que se guarda y se lee (lo pone la pantalla del Repartidor). Lo de otra cuenta en el mismo teléfono ni se ve, ni se envía, ni se borra. En la isla, sin cuenta: todo. */
let dueno: string | null = null;
export const fijarDueno = (id: string) => { dueno = id; };
const mia = (x: Cola[number]) => !dueno || !x.de || x.de === dueno;
export type EntregaIsla = {
  numero: string; negocio: string; dirNegocio: string | null; cliente: string; calle: string | null; apto: string | null; zip: string | null;
  indicaciones: string | null; efectivo: number | null; pagado: boolean; stage: string; status: string;
};
export type Turno = { k: "turno"; at: number; es: boolean; entregas: EntregaIsla[] };
const ALM = REPARTIDOR(), VIEJA = "tl-rep-cola-v1";

export async function leerCola(): Promise<Cola> {
  try {
    const vieja = (() => { try { return JSON.parse(localStorage.getItem(VIEJA) ?? "[]") as Cola; } catch { return []; } })();
    if (vieja.length) { for (const x of vieja) await ALM.poner("cola", { ...x, id: `${x.numero}:${x.paso}:${x.at}` }); localStorage.removeItem(VIEJA); }
    return (await ALM.todos<FilaCola>("cola")).filter(mia).sort((a, b) => a.at - b.at).map(({ numero, paso, a, efectivo, at, no, de }) => ({ numero, paso, ...(a ? { a } : {}), efectivo, at, ...(no ? { no } : {}), ...(de ? { de } : {}) }));
  } catch { return []; }
}
/* Cada paso entra y sale solo, por su id: lo que se toca mientras se envía otro no se pisa, y la cola nunca queda vacía a medias. */
const idDe = (x: Cola[number]) => `${x.numero}:${x.paso}:${x.at}`;
export async function ponerPaso(x: Cola[number]) {
  try { await ALM.poner("cola", { ...x, ...(x.de || dueno ? { de: x.de ?? dueno } : {}), id: idDe(x) }); } catch { /* sin almacenamiento: el paso sigue en la pantalla */ }
}
export async function quitarPaso(x: Cola[number]) {
  try { await ALM.quitar("cola", idDe(x)); } catch { /* sin almacenamiento */ }
}
/* El mismo paso tocado otra vez cambia lo guardado, no lo repite: primero entra el nuevo y después salen los anteriores. */
export async function reemplazarPaso(x: Cola[number]): Promise<Cola> {
  const antes = (await leerCola()).filter((y) => y.numero === x.numero && y.paso === x.paso && y.at !== x.at);
  await ponerPaso(x);
  for (const y of antes) await quitarPaso(y);
  return leerCola();
}
export async function guardarTurno(entregas: EntregaRep[], es: boolean) {
  if (!esApp()) return;
  try {
    const hoy = entregas.map((x): EntregaIsla => ({
      numero: x.numero, negocio: x.negocio.nombre, dirNegocio: x.negocio.direccion, cliente: x.cliente, calle: x.calle, apto: x.apto, zip: x.zip,
      indicaciones: x.entrega?.note?.slice(0, 300) || null, efectivo: x.efectivo, pagado: x.pagado, stage: x.stage, status: x.status,
    }));
    await ALM.poner("turno", { k: "turno", at: Date.now(), es, entregas: hoy } satisfies Turno);
  } catch { /* sin almacenamiento */ }
}
export async function leerTurno(): Promise<Turno | null> {
  try { return (await ALM.leer<Turno>("turno", "turno")) ?? null; } catch { return null; }
}
