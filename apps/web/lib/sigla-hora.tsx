"use client";
/* OA · La sigla del reloj del lugar («PST»), para el título de cada selector de horas: una vez en el título, nunca en cada botón. La calcula el servidor
   (lib/zona › sigla) y es vacía cuando la persona y el lugar marcan lo mismo. */
import { createContext, useContext, type ReactNode } from "react";

const Sigla = createContext("");
export const SiglaHora = ({ s, children }: { s: string; children: ReactNode }) => <Sigla.Provider value={s}>{children}</Sigla.Provider>;
export const conSg = (t: string, s: string) => (s ? `${t} · ${s}` : t);
export const useTit = () => { const s = useContext(Sigla); return (t: string) => conSg(t, s); };
