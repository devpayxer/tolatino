"use client";
/* A-1, pieza 8 · El aviso sobrio con su salida a la ayuda, el mismo en Comida, Mercados y Tiendas: lleva demasiado en camino («No me llegó») o se cerró porque
   nadie lo recibió y puede no estar de acuerdo. Como DoorDash («Never arrived») y Uber Eats («My order never arrived»): la salida está donde se mira el pedido. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";

type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;

export function AvisoAyuda({ texto, boton, href }: { texto: string; boton: string; href: string }) {
  const router = useRouter();
  return (
    <div data-aviso-ayuda className="flex flex-col gap-2.5 rounded-[18px] bg-[rgba(255,176,32,.14)] px-4 py-3.5">
      <div className="flex items-start gap-2.5">
        <span className="grid flex-none pt-0.5"><Icon name="clock" size={16} color="var(--tl-pro-ink)" /></span>
        <div className="min-w-0 flex-1 text-pretty text-[13px] font-semibold leading-[1.5] text-ink/75">{texto}</div>
      </div>
      <div className="flex"><Button variant="secondary" size="md" icon="help" block onClick={() => router.push(href)}>{boton}</Button></div>
    </div>
  );
}
