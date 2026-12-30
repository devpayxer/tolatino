"use client";
/* «Elige otra tarjeta»: el pedido sigue en pie y el banco ya soltó lo retenido (cuenta › avisos «cobro_otra»). La misma tarjeta de aviso de las pantallas de estado: qué pasó, cuánto se
   retiene, con cuál, y un solo botón. Como DoorDash e Instacart: el pedido no se pierde, se arregla el pago desde el pedido. El servidor decide (lib/otra-tarjeta.ts). */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ComponentType, type ReactNode } from "react";
import { usd as dinero } from "@/lib/dinero-comun";
import { diceOtraTarjeta } from "@/lib/como-se-pago";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { verAviso } from "@/lib/ver-aviso";
import { MetodoPago, tarjetaL, type ModoTarjeta, type Tarjeta } from "./MetodoPago";
import type { VistaTarjetas } from "./limpio/Tarjetas";
import { pagarOtraTarjeta } from "./otra-acciones";
import { useVerificacion } from "./Verificacion";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<"Icon" | "Button", ComponentType<any>>;

export type VistaOtra = { es: boolean; hecho: string | null; dice: string; error: string | null; tarjeta: string | null; boton: string; ocupado: boolean; elegir: () => void; seguir: () => void; hojas: ReactNode };
/* Vista y Hojas: con cliente.limpio, lo mismo pintado con el dibujo nuevo (limpio/OtraTarjeta.tsx). El cobro no cambia. */
export function OtraTarjeta({ numero, monto, cobrado = 0, es, modo, pk, tarjetas: T0, Vista, Hojas }: { Vista?: ComponentType<VistaOtra>; Hojas?: ComponentType<VistaTarjetas>; numero: string; monto: number; cobrado?: number /* lo que de este pedido ya se cobró en la app */; es: boolean; modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [tarjetas, setTarjetas] = useState(T0), [sel, setSel] = useState<Tarjeta | null>(null), [hoja, setHoja] = useState(false), [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null), [hecho, setHecho] = useState(false);
  const V = useVerificacion(es, modo, pk, !!Vista);
  const pagar = async (t: Tarjeta) => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await pagarOtraTarjeta(numero, t.pm, monto).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not do it. Check your connection." } }));
    setOcupado(false);
    if (r.ok) { setHecho(true); refrescar(router); return; }
    if (V.pide(r, () => { void pagar(t); })) return;
    setError(es ? r.msg.es : r.msg.en);
    if ("cambio" in r && r.cambio) refrescar(router);
  };
  const listoT = E2(`Listo: ${dinero(monto)} en tu ${sel ? tarjetaL(sel) : "tarjeta"}. Tu pedido sigue.`, `Done: ${dinero(monto)} on your ${sel ? tarjetaL(sel) : "card"}. Your order continues.`);
  const botonT = sel ? E2(`Pagar ${dinero(monto)}`, `Pay ${dinero(monto)}`) : E2("Elegir tarjeta", "Choose card"), seguir = () => { if (sel) void pagar(sel); else setHoja(true); };
  const hojas = <>{V.hoja}
      {hoja && <MetodoPago es={es} tarjetas={tarjetas} sel={sel?.pm ?? null} declinada={null} modo={modo} pk={pk} nota={E2(`Pedido ${numero}: ${dinero(monto)}.`, `Order ${numero}: ${dinero(monto)}.`)} onClose={() => setHoja(false)} {...(Hojas ? { Vista: Hojas } : {})}
        onUsar={(t, nueva) => { if (nueva && !tarjetas.some((z) => z.pm === nueva.pm)) setTarjetas((Z) => [nueva, ...Z]); setSel(t); setError(null); setHoja(false); }} />}</>;
  if (Vista) return <Vista es={es} hecho={hecho ? listoT : null} dice={diceOtraTarjeta(monto, cobrado, E2)} error={error} tarjeta={sel ? tarjetaL(sel) : null} boton={botonT} ocupado={ocupado} elegir={() => setHoja(true)} seguir={seguir} hojas={hojas} />;
  if (hecho) return <div role="status" className="rounded-[14px] bg-signal/[.16] px-3.5 py-3 text-[12.5px] font-bold text-open-text">{listoT}</div>;
  return (
    <div data-otra-tarjeta className="flex flex-col gap-3 rounded-[20px] border-[1.5px] border-ink bg-white p-4 text-left">
      <div className="flex items-start gap-3"><Icon name="card" size={20} color="var(--tl-pro-ink)" />
        <div className="min-w-0 flex-1"><div className="font-display text-[17px] font-extrabold leading-[1.2] tracking-[-0.03em]">{E2("Elige otra tarjeta", "Choose another card")}</div>
          <p className="m-0 mt-1.5 text-pretty text-[13px] font-medium leading-[1.5] text-ink/70">{diceOtraTarjeta(monto, cobrado, E2)}</p></div></div>
      {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
      {sel && <button type="button" onClick={() => setHoja(true)} className="flex min-h-11 items-center justify-between gap-3 rounded-[14px] bg-paper px-3.5 text-[13px] font-bold"><span>{tarjetaL(sel)}</span><span className="text-action">{E2("Cambiar", "Change")}</span></button>}
      <div className="flex"><Button block icon="card" disabled={ocupado} onClick={seguir}>{botonT}</Button></div>
      {hojas}
    </div>
  );
}
