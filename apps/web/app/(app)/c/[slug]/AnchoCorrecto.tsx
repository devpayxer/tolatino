"use client";
/* 17 dic · La página de categoría elige teléfono o escritorio EN EL SERVIDOR (lib/ancho.ts: el ancho que manda el navegador, la cookie tl_ancho o, la
   primera vez, el tipo de aparato) porque de eso depende cuántas tarjetas trae (8 o 12). Safari no manda el ancho y un iPad se estima en 820: un iPad
   apaisado (1194) recibía la vista de teléfono estirada (nocturna 50083752591, cat018 en el iPad). Al montar se mide: si la vista no es la de este
   ancho, se guarda el ancho y el servidor la pinta otra vez, una sola vez (si la cookie no se pudo guardar, la vista no cambia y no se repite). */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { refrescar } from "@/lib/nativo/senal";

const ANCHO_ESCRITORIO = 1024; // el mismo corte que page.tsx (movil = ancho < 1024; no se importa de aquí: en el servidor sería una referencia de cliente)

export function AnchoCorrecto({ movil }: { movil: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const w = window.innerWidth;
    try { document.cookie = `tl_ancho=${w}; path=/; max-age=31536000; samesite=lax`; } catch { return; /* sin cookies, otra pintada saldría igual */ }
    if ((w < ANCHO_ESCRITORIO) !== movil) refrescar(router); // sin red, queda pendiente hasta que vuelva
  }, [movil, router]);
  return null;
}
