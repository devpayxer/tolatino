"use client";
/* Seguridad · S-99 · El diálogo para abrir un caso reservado: la misma hoja con motivo de las ayudas de Salud (ConfirmarMotivo), para todas las clases. */
import type { ClaseCaso } from "@/lib/delicado-equipo";
import { abrirReservado } from "./acciones-reservado";
import type { Confirmar } from "./Colas";

type EF = (es: string, en: string) => string;
/* `luego`: lo que hace la pantalla cuando ya quedó abierto (quedarse donde está). Nada de lo escrito se borra. */
export const hojaAbrir = (E2: EF, clase: ClaseCaso, id: string, luego?: (ok: boolean) => void): Confirmar => ({
  titulo: E2("Abrir un caso reservado", "Open a private case"), cta: E2("Abrir", "Open"),
  sub: E2("El motivo queda en la auditoría con tu nombre. Se abre solo para ti durante 10 minutos.", "The reason stays in the audit log with your name. It opens only for you for 10 minutes."),
  plantillas: [E2("La persona pidió ayuda y hay que revisar su caso.", "The person asked for help and their case needs a review."), E2("Hay que revisar un cobro de esta operación.", "A charge on this operation needs a review.")],
  nota: "interna", hacer: async (m) => { const r = await abrirReservado(clase, id, m); luego?.(r.ok); return r; },
});
/* La nota de una ficha reservada y su botón, para las que se pintan con bloques. */
export const NOTA_RESERVADO = (E2: EF) => E2("Caso reservado: para verlo completo, responder o decidir, escribe por qué lo necesitas. Queda en la auditoría y vale 10 minutos.", "Private case: to see it in full, reply or decide, write why you need it. It stays in the audit log and lasts 10 minutes.");
export const ABRIR_CON_MOTIVO = (E2: EF) => E2("Abrir con motivo", "Open with a reason");
/* Cuando ya está abierto: hasta cuándo y cómo renovarlo sin perder lo escrito. */
export const NOTA_ABIERTO = (E2: EF) => E2("Caso reservado, abierto para ti con tu motivo durante 10 minutos. Si se cierra mientras escribes, renuévalo: lo escrito se queda.", "Private case, open for you with your reason for 10 minutes. If it closes while you write, renew it: what you wrote stays.");
export const RENOVAR = (E2: EF) => E2("Renovar 10 minutos", "Renew 10 minutes");
