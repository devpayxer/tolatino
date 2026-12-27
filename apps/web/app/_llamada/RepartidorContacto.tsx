"use client";
/* 9w-p1 · PROPUESTA (sin conectar): «Llamar» y «Chat» con el repartidor en el seguimiento del pedido de comida (plan repartidor-envios-mandao.md §6.4: «piezas del
   sistema en una pantalla que ya existe: se propone con captura»). Compuesta con Button y los bloques del sistema (hilo, chips, campo). «Llamar» es la misma pieza de
   LlamarRepartidor (teléfono de To'Latino + PIN, nunca el número del repartidor). «Chat» cabe sobre lo que ya hay (delivery_messages: el repartidor le escribe al
   cliente con frases o texto corto; el cliente hoy solo lo lee en «Tu repartidor te escribió»): lo nuevo es que el cliente también pueda contestar, con frases fijas
   o un texto corto, solo mientras la entrega está activa. Falta la acción del servidor del cliente (no existe todavía): se anota como pregunta en el informe. */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { ComponentType, Ref } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<"Button", ComponentType<any>>;
export type MsgContacto = { t: string; mio: boolean; hora: string };
export type EstadoContacto = "cerrado" | "llamando" | "chat" | "chat-vacio" | "sin-llamada";
export function RepartidorContacto({ es, estado, nombre, msgs, frases, borrador, pin, sinLlamada, error, verError, enviando, setBorrador, onLlamar, onEnviar, onFrase, onAbrir, onCerrar }: {
  es: boolean; estado: EstadoContacto; nombre: string; msgs: MsgContacto[]; frases: string[]; borrador: string; pin?: string;
  /* 9w-con · Con el chat abierto y sin llamada disponible: el aviso de siempre y sin botón «Llamar». `error` y `enviando` los pone quien conecta (el servidor dijo que no / está enviando). */
  sinLlamada?: boolean; error?: string; verError?: Ref<HTMLDivElement> /* lo trae a la vista (lib/ver-aviso.ts) */; enviando?: boolean;
  setBorrador?: (v: string) => void; onLlamar?: () => void; onEnviar?: () => void; onFrase?: (f: string) => void; onAbrir?: () => void; onCerrar?: () => void;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), abierto = estado === "chat" || estado === "chat-vacio";
  const B: Bloque[] = abierto ? [
    { type: "group", k: E2(`CHAT CON ${nombre.toUpperCase()}`, `CHAT WITH ${nombre.toUpperCase()}`), first: true },
    msgs.length ? { type: "thread", items: msgs.map((m) => ({ t: m.t, mine: m.mio, m: m.hora })) }
      : { type: "empty", icon: "chat", t: E2("Aún no hay mensajes", "No messages yet"), s: E2("Escríbele si necesitas dar una indicación. No ve tu teléfono.", "Write if you need to give a direction. They do not see your phone number.") },
    { type: "chips", items: frases.map((f) => ({ l: f, v: "filter", onClick: () => onFrase?.(f) })) },
    { type: "field", k: E2("TU MENSAJE", "YOUR MESSAGE"), val: borrador, onChange: setBorrador ?? (() => undefined), max: 160, count: `${borrador.length}/160`, ph: E2("Escribe aquí", "Write here"), help: E2("Solo mientras tu pedido va en camino.", "Only while your order is on the way.") },
    { type: "acts", items: [{ l: E2("Enviar", "Send"), v: "primary", icon: "right", off: !borrador.trim() || enviando, onClick: onEnviar }, { l: E2("Cerrar chat", "Close chat"), v: "secondary", onClick: onCerrar }] },
  ] : [];
  return (
    <div data-contacto-repartidor className="flex flex-col gap-2.5">
      <div className="flex gap-2">
        {estado !== "sin-llamada" && !sinLlamada && <div className="flex flex-1"><Button variant="secondary" icon="phone" block onClick={onLlamar}>{E2("Llamar", "Call")}</Button></div>}
        <div className="flex flex-1"><Button variant={abierto ? "primary" : "secondary"} icon="chat" block onClick={abierto ? onCerrar : onAbrir}>{E2("Chat", "Chat")}</Button></div>
      </div>
      {pin && <div data-pin-llamada className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{E2(`PIN de esta llamada: ${pin}. Márcalo si te lo piden.`, `PIN for this call: ${pin}. Dial it if asked.`)}</div>}
      {(estado === "sin-llamada" || sinLlamada) && <div className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/60">{E2("La llamada no está disponible ahora. Puedes escribirle por el chat.", "Calling is not available right now. You can write to them in the chat.")}</div>}
      {error && <div role="alert" ref={verError} className="text-pretty text-[12px] font-semibold leading-[1.45] text-danger">{error}</div>}
      {B.length > 0 && <PanelBloques bloques={B} />}
    </div>
  );
}
