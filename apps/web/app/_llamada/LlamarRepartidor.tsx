"use client";
/* 9w-12p1 · «Llamar al repartidor» en el seguimiento del pedido de comida o del mercado. El teléfono marca el número de To'Latino (nunca el del repartidor) y
   se enseña el PIN de ese intento por si To'Latino lo pide al marcar. Solo se dibuja si el servidor dijo que se puede llamar (llamar = true). */
import { abrirTelefono } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useState, useTransition, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { llamarAlRepartidor } from "./acciones";
import { verAviso } from "@/lib/ver-aviso";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<"Button", ComponentType<any>>;

export function useLlamarRepartidor(numero: string, es: boolean) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [pin, setPin] = useState<string | null>(null), [err, setErr] = useState(""), [pend, start] = useTransition();
  const llamar = () => start(async () => {
    setErr("");
    const r = await llamarAlRepartidor(numero).catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
    setPin(r.pin);
    abrirTelefono(r.numero);
  });
  return { pin, err, pend, llamar };
}
export function LlamarRepartidor({ numero, es }: { numero: string; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), { pin, err, pend, llamar } = useLlamarRepartidor(numero, es);
  return (
    <div data-llamar-repartidor className="flex flex-col gap-1.5">
      <div className="flex"><Button variant="secondary" icon="phone" block disabled={pend} onClick={llamar}>{E2("Llamar al repartidor", "Call the driver")}</Button></div>
      {pin && <div data-pin-llamada className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{E2(`PIN de esta llamada: ${pin}. Márcalo si te lo piden.`, `PIN for this call: ${pin}. Enter it if asked.`)}</div>}
      {err && <div role="alert" ref={verAviso} className="text-pretty text-[12px] font-semibold leading-[1.45] text-danger">{err}</div>}
    </div>
  );
}
