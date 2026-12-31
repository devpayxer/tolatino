"use client";
/* 30 dic (LV) · «Usar otra tarjeta» con la hoja del dibujo nuevo. Se carga aparte; las cajas seguras de Stripe vienen puestas con la hoja, nunca a medio abrir. */
import type { ComponentProps } from "react";
import { MetodoPago } from "../../pago/MetodoPago";
import { TarjetasLimpias } from "../../pago/limpio/Tarjetas";

export function PagoCambio(p: Omit<ComponentProps<typeof MetodoPago>, "Vista">) { return <MetodoPago {...p} Vista={TarjetasLimpias} />; }
