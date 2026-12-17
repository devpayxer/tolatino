"use client";
/* C-018 · Los enlaces de la página de Comida: cambiar un filtro no sube la página (scroll={false}); cambiar de página sí sube a los resultados (la dirección
   lleva #resultados y Next la lleva hasta allí). Son componentes de cliente que el servidor pasa a las piezas del sistema por su `Enlace`. */
import Link from "next/link";
import type { ComponentProps } from "react";

export function EnlaceCat(p: ComponentProps<typeof Link>) { return <Link {...p} scroll={false} prefetch={false} />; }
export function EnlacePagina(p: ComponentProps<typeof Link>) { return <Link {...p} prefetch={false} />; }
