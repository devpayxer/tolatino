"use client";
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;

/* Dónde se pide ayuda, antes de que haga falta: el botón sale en este mismo pedido cuando ya se puede usar (ayuda › ayudaDePedido). */
export function SiAlgoSaleMal({ es, entrega = false }: { es: boolean; entrega?: boolean }) {
  return (
    <div data-si-algo-sale-mal className="flex items-start gap-2.5 px-1 pt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">
      <span className="flex-none pt-px"><Icon name="help" size={16} /></span>
      <span>{entrega ? dosIdiomas(es, "¿No llegó o algo vino mal? Pide ayuda aquí mismo, en tu pedido: el botón sale cuando pase tu hora o cuando lo recibas. Tienes 7 días.", "It didn’t arrive or something was wrong? Ask for help right here, in your order: the button shows once your time passes or when you get it. You have 7 days.")
        : dosIdiomas(es, "¿No estaba listo o algo salió mal? Pide ayuda aquí mismo, en tu pedido: el botón sale desde tu hora. Tienes 7 días.", "It wasn’t ready or something went wrong? Ask for help right here, in your order: the button shows from your pickup time. You have 7 days.")}</span>
    </div>);
}
