"use client";
/* El aviso de un toque que falló, para las pantallas que no tenían dónde decirlo (la píldora de abajo de la ficha y de «Ciudad pronto»). */
import { useCallback, useEffect, useRef, useState } from "react";

export function useAvisoFallo() {
  const [aviso, setAviso] = useState<string | null>(null);
  const reloj = useRef<number | undefined>(undefined);
  const decir = useCallback((m: string) => { window.clearTimeout(reloj.current); setAviso(m); reloj.current = window.setTimeout(() => setAviso(null), 5000); }, []);
  useEffect(() => () => window.clearTimeout(reloj.current), []);
  const nodo = aviso ? <div role="alert" className="fixed bottom-[112px] left-1/2 z-[99] w-max max-w-[min(340px,calc(100vw-32px))] -translate-x-1/2 rounded-[14px] bg-ink px-4 py-3 text-[13px] font-semibold leading-[1.4] text-white shadow-[var(--shadow-float)] lg:bottom-7">{aviso}</div> : null;
  return [nodo, decir] as const;
}
