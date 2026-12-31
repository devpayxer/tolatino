"use client";
/* 30 dic (LV) · El interruptor cliente.limpio para las pantallas de Mi cuenta y /avisos. Lo pone su layout (servidor); fuera de ahí es falso y todo sigue como hoy. */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const Ctx = createContext(false);
export function ProveedorLimpio({ on, children }: { on: boolean; children: ReactNode }) { return <Ctx.Provider value={on}>{children}</Ctx.Provider>; }
export const useLimpio = () => useContext(Ctx);
/* Los rótulos de hoy van en mayúsculas sostenidas; con el dibujo nuevo se dejan como están escritos (así los nombres propios no se achican). */
export function useRotulo() { const limpio = useContext(Ctx); return (s: string) => (limpio ? s : s.toUpperCase()); }
/* Con el marco nuevo, los ids de un campo salen distintos en el servidor y en el teléfono: lo que los usa se pinta ya en el teléfono. */
export function YaMontado({ children }: { children: ReactNode }) { const limpio = useContext(Ctx), [ya, setYa] = useState(false); useEffect(() => setYa(true), []); return limpio && !ya ? null : children; }
