"use client";
/* El dibujo de cada categoría (lo pinta el servidor en page.tsx). Va por contexto para que las vistas de los pasos no cambien de identidad al escribir. */
import { createContext, type ReactNode } from "react";

export const Dibujos = createContext<Record<string, ReactNode>>({});
/* Las categorías con el nombre corto del dibujo y en su orden (lib/categorias-nuevo.ts), también desde el servidor. */
export const Nombres = createContext<{ id: string; l: string }[]>([]);
