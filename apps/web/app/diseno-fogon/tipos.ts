import type { ReactNode } from "react";

/* comida para otro día (9al-4) · la forma de cada pantalla compuesta de /diseno-fogon (solo sandbox, con datos de ejemplo, sin conectar). */
export type Ctx = { E2: (a: string, b: string) => string; es: boolean; desk: boolean };
export type Pantalla = {
  id: string; donde: "panel" | "admin" | "cliente" | "repartidor"; grupo: string; neg?: string;
  /* Qué es (lista de la maqueta) y qué mirar (el informe). */
  es: string; en: string; que: string;
  v: (c: Ctx) => ReactNode;
};
