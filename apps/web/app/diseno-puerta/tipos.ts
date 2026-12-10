import type { ReactNode } from "react";

/* Puerta · flujo completo · la forma de cada pantalla compuesta de /diseno-puerta (solo sandbox, con datos de ejemplo). */
export type Ctx = { E2: (a: string, b: string) => string; es: boolean; desk: boolean };
export type Pantalla = {
  id: string; donde: "app" | "panel" | "admin"; grupo: string;
  /* Qué es (lista de la maqueta) y qué mirar (el informe). */
  es: string; en: string; que: string;
  v: (c: Ctx) => ReactNode;
};
