"use client";
/* 9w-con (parte 3) · «Llamar» y «Chat» con el repartidor en el seguimiento del pedido (pantallas 46-47 de 9w: la pieza RepartidorContacto, ya aprobada, con datos de
   verdad). Solo se monta con «reparto.chat_cliente» encendido en la ciudad (lo decide el servidor); sin él, el seguimiento sigue con «Llamar al repartidor» de siempre.
   «Llamar» es la misma acción que LlamarRepartidor (teléfono de To'Latino + PIN, nunca el número del repartidor). El chat: frases rápidas o hasta 160 letras, solo con la
   entrega activa y con el tope del servidor. */
import { abrirTelefono } from "@/lib/nativo/senal";
import { verAviso } from "@/lib/ver-aviso";
import { useEffect, useState, useTransition, type ComponentProps, type ComponentType } from "react";
import { FRASES_CLIENTE, CHAT_CLIENTE_MAX } from "@/lib/chat-cliente-frases";
import { llamarAlRepartidor, chatEscribir, chatHilo } from "./acciones";
import { RepartidorContacto, type MsgContacto } from "./RepartidorContacto";
import { dosIdiomas } from "@/lib/dos-idiomas";

const hora = (iso: string) => `${iso.slice(11, 16)}`;
/* Vista: con cliente.limpio, el mismo contacto pintado con el dibujo nuevo (pedido/[num]/limpio/Contacto.tsx). */
export function ContactoRepartidor({ numero, es, llamar, nombre, Vista = RepartidorContacto }: { numero: string; es: boolean; llamar: boolean; nombre: string; Vista?: ComponentType<ComponentProps<typeof RepartidorContacto>> }) {
  const [abierto, setAbierto] = useState(false), [msgs, setMsgs] = useState<MsgContacto[]>([]), [borrador, setBorrador] = useState(""), [pin, setPin] = useState<string | undefined>();
  const [err, setErr] = useState(""), [activo, setActivo] = useState(true), [nom, setNom] = useState(nombre), [pend, start] = useTransition();
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const cargar = async () => {
    const r = await chatHilo(numero).catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
    // repartidor2-6 · Lo que escribió quien lo llevaba antes sale con su nombre, no con el de quien lo lleva ahora.
    setMsgs(r.msgs.map((m) => ({ t: `${m.de && m.de !== r.nombre ? `${m.de}: ` : ""}${es ? m.t.es : m.t.en}`, mio: m.mio, hora: hora(m.at) }))); setActivo(r.activo); if (r.nombre) setNom(r.nombre);
  };
  useEffect(() => { if (!abierto) return; void cargar(); const t = setInterval(() => void cargar(), 8000); return () => clearInterval(t); }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps
  const enviar = (kind: string, texto: string) => start(async () => {
    setErr("");
    const r = await chatEscribir(numero, kind, texto).catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
    setBorrador(""); await cargar();
  });
  const llama = () => start(async () => {
    setErr("");
    const r = await llamarAlRepartidor(numero).catch(() => null);
    if (!r) { setErr(E2("No se pudo. Revisa tu señal.", "Could not. Check your signal.")); return; }
    if (!r.ok) { setErr(es ? r.msg.es : r.msg.en); return; }
    setPin(r.pin); abrirTelefono(r.numero);
  });
  const frases = Object.entries(FRASES_CLIENTE).map(([k, v]) => ({ k, t: es ? v.es : v.en }));
  const estado = abierto ? (msgs.length ? "chat" : "chat-vacio") : !llamar ? "sin-llamada" : pin ? "llamando" : "cerrado";
  if (!activo && abierto) return <Vista es={es} estado="sin-llamada" nombre={nom} msgs={msgs} frases={[]} borrador="" error={E2("La entrega ya no está activa.", "The delivery is no longer active.")} />;
  return <Vista es={es} estado={estado} nombre={nom} msgs={msgs} frases={frases.map((f) => f.t)} borrador={borrador} pin={pin} sinLlamada={!llamar} error={err} verError={verAviso} enviando={pend}
    setBorrador={(v) => setBorrador(v.slice(0, CHAT_CLIENTE_MAX))} onLlamar={llama} onEnviar={() => enviar("texto", borrador)}
    onFrase={(f) => { const k = frases.find((x) => x.t === f)?.k; if (k) enviar(k, ""); }} onAbrir={() => setAbierto(true)} onCerrar={() => setAbierto(false)} />;
}
