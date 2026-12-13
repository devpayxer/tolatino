import type { ReactNode } from "react";

/* Alcohol (9al-4) · la forma de cada pantalla compuesta de /diseno-alcohol (solo sandbox, con datos de ejemplo, sin conectar). */
export type Ctx = { E2: (a: string, b: string) => string; es: boolean; desk: boolean };
export type Pantalla = {
  id: string; donde: "panel" | "admin" | "cliente" | "repartidor"; grupo: string;
  /* Qué es (lista de la maqueta) y qué mirar (el informe). */
  es: string; en: string; que: string;
  v: (c: Ctx) => ReactNode;
};
