/* El enlace de la app para las piezas comunes que reciben `Enlace` (Vacio, Renglon): sin traer la pantalla antes de que se toque. */
import Link from "next/link";
import type { ComponentProps } from "react";

export const Enlace = (p: ComponentProps<typeof Link>) => <Link {...p} prefetch={false} />;
