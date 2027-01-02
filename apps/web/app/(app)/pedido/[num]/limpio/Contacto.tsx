"use client";
/* 30 dic (MG) · Quien te lo lleva, con escribir y llamar, como en el dibujo. El teléfono (de To'Latino, con PIN) y el chat los manejan los ganchos de app/_llamada: aquí solo se pinta. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { CampoLf, Ico, PildoraLf } from "@tolatino/ui/limpio-formas";
import type { ComponentProps, ReactNode } from "react";
import { ContactoRepartidor } from "@/app/_llamada/ContactoRepartidor";
import { useLlamarRepartidor } from "@/app/_llamada/LlamarRepartidor";
import type { RepartidorContacto } from "@/app/_llamada/RepartidorContacto";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";

export const Quien = ({ t, d, n = "yo", children }: { t: string; d: string; n?: "yo" | "tienda"; children?: ReactNode }) => <div className="lp-quien"><span className="lf-cir"><Ico n={n} /></span><span className="lf-ft"><b>{t}</b><small>{d}</small></span>{children}</div>;
const Pin = ({ es, pin }: { es: boolean; pin: string }) => <p data-pin-llamada className="lc-gris">{dosIdiomas(es, `PIN de esta llamada: ${pin}. Márcalo si te lo piden.`, `PIN for this call: ${pin}. Enter it if asked.`)}</p>;

/* caja: en la hoja del pedido de comida, los botones van debajo y con su nombre (limpio/Camino.tsx). */
const Boton = ({ n, t, onClick, off }: { n: "tel" | "msj"; t: string; onClick: () => void; off?: boolean }) => <button type="button" className="lc-b2" disabled={off} onClick={onClick}><Ico n={n} s={19} />{t}</button>;
export function SoloLlamar({ numero, es, nombre, d, caja }: { numero: string; es: boolean; nombre: string; d: string; caja?: boolean }) {
  const { pin, err, pend, llamar } = useLlamarRepartidor(numero, es);
  return <div data-llamar-repartidor><Quien t={nombre} d={d}>{caja ? null : <button type="button" className="lc-red" disabled={pend} aria-label={dosIdiomas(es, "Llamar al repartidor", "Call the driver")} onClick={llamar}><Ico n="tel" s={20} /></button>}</Quien>
    {caja ? <div className="lv-b"><Boton n="tel" t={dosIdiomas(es, "Llamar", "Call")} off={pend} onClick={llamar} /></div> : null}
    {pin ? <Pin es={es} pin={pin} /> : null}{err ? <p role="alert" ref={verAviso} className="lf-err">{err}</p> : null}</div>;
}
const vista = (d: string, caja: boolean) => function VistaContacto(c: ComponentProps<typeof RepartidorContacto>) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b), abierto = c.estado === "chat" || c.estado === "chat-vacio", b = c.borrador, sin = c.estado === "sin-llamada" || c.sinLlamada;
  const err = c.error ? <p role="alert" ref={c.verError} className="lf-err">{c.error}</p> : null, sinT = <p className="lc-gris">{E2("La llamada no está disponible ahora. Puedes escribirle por el chat.", "Calling is not available right now. You can write to them in the chat.")}</p>;
  return (
    <div data-contacto-repartidor>
      {caja ? <><Quien t={c.nombre || E2("Tu repartidor", "Your driver")} d={d} /><div className="lv-b">{!sin ? <Boton n="tel" t={E2("Llamar", "Call")} onClick={() => c.onLlamar?.()} /> : null}<Boton n="msj" t={E2("Escribir", "Message")} onClick={() => c.onAbrir?.()} /></div></> : <Quien t={c.nombre || E2("Tu repartidor", "Your driver")} d={d}><button type="button" className="lc-red" aria-label={E2("Chat", "Chat")} onClick={c.onAbrir}><Ico n="msj" s={20} /></button>
        {!sin ? <button type="button" className="lc-red" aria-label={E2("Llamar", "Call")} onClick={c.onLlamar}><Ico n="tel" s={20} /></button> : null}</Quien>}
      {c.pin ? <Pin es={c.es} pin={c.pin} /> : null}{sin && !abierto ? sinT : null}{!abierto ? err : null}
      {abierto ? (
        <Hoja t={c.nombre || E2("Tu repartidor", "Your driver")} cerrarL={E2("Cerrar chat", "Close chat")} onCerrar={() => c.onCerrar?.()} pie={<button type="button" className="lc-gde" disabled={!b.trim() || c.enviando} onClick={c.onEnviar}>{E2("Enviar", "Send")}</button>}>
          {c.msgs.length ? <div className="lp-msj" role="log">{c.msgs.map((m, i) => <p key={i} data-mio={m.mio ? "" : undefined}>{m.t}<small>{m.hora}</small></p>)}</div>
            : <p className="lc-gris"><b>{E2("Aún no hay mensajes.", "No messages yet.")}</b> {E2("Escríbele si necesitas dar una indicación. No ve tu teléfono.", "Write if you need to give a direction. They do not see your phone number.")}</p>}
          <div className="lf-pils lf-aire">{c.frases.map((f) => <PildoraLf key={f} on={false} off={c.enviando} onClick={() => c.onFrase?.(f)}>{f}</PildoraLf>)}</div>
          <CampoLf l={E2("Tu mensaje", "Your message")} value={b} maxLength={160} placeholder={E2("Escribe aquí", "Write here")} onChange={(e) => c.setBorrador?.(e.target.value)} ayuda={`${b.length}/160. ${E2("Solo mientras tu pedido va en camino.", "Only while your order is on the way.")}`} />
          {sin ? sinT : null}{err}
        </Hoja>) : null}
    </div>);
};
const DE = new Map<string, ReturnType<typeof vista>>(); // la misma vista para el mismo texto: si no, el chat se cerraría en cada vuelta
const vistaDe = (d: string, caja: boolean) => { const k = `${caja}|${d}`; let v = DE.get(k); if (!v) { v = vista(d, caja); DE.set(k, v); } return v; };
export const Contacto = ({ numero, es, llamar, nombre, d, caja = false }: { numero: string; es: boolean; llamar: boolean; nombre: string; d: string; caja?: boolean }) => <ContactoRepartidor numero={numero} es={es} llamar={llamar} nombre={nombre} Vista={vistaDe(d, caja)} />;
