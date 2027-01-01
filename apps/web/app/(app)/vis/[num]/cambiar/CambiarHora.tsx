"use client";
/* AUT-53 · «Cambiar la hora» de una visita ya pedida, con las piezas de siempre: el día y la hora de «Pedir visita» (ElegirHora) y el marco de «Cambiar la hora» de una cita de Auto
   (n/[id]/visita/CambiarHora.tsx). Un solo paso, y antes de tocar dice qué pasa: el negocio tiene que confirmar la hora nueva, y si ya no está libre se queda la de ahora.
   Comparado con OpenTable y Zillow/Cars.com: se cambia sin cancelar y la de antes no se suelta hasta tener la nueva. Lo decide todo el servidor (lib/visitas-inm.ts › cambiarHoraVisita). */
import { volverA } from "@/lib/volver-atras";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { vibrar } from "@/lib/nativo/haptica";
import { refrescar } from "@/lib/nativo/senal";
import { verAviso } from "@/lib/ver-aviso";
import type { CambioVis, VisVista } from "@/lib/visitas-inm";
import { QUE, cuandoVis } from "@/lib/visitas-inm-comun";
import { ElegirHora, horaLibre } from "../../../n/[id]/ver/ElegirHora";
import { visCambiarHora } from "../acciones";

type N = "Icon" | "Button" | "StepHeader";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, StepHeader } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";

export function CambiarHora({ x, h, es }: { x: VisVista; h: CambioVis; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const router = useRouter(), neg = x.negocio, Q = QUE[x.que], conf = x.estado === "confirmed", antes = cuandoVis(x.dia, x.min, es);
  const horas = "no" in h ? [] : h.horas, libre0 = horas.find(horaLibre);
  const [dia, setDia] = useState<string | null>(libre0?.dia ?? null), [hora, setHora] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const alto = "no" in h ? h.no : !libre0 ? { es: "No queda otra hora libre en los próximos 14 días. La tuya sigue igual.", en: "There is no other open time in the next 14 days. Yours stays the same." } : null;
  const H = horas.find((z) => z.id === hora && horaLibre(z)) ?? null, listo = !!H && !ocupado, nueva = H ? cuandoVis(H.dia, H.min, es) : null;
  const volver = () => volverA(router, `/vis/${x.numero}`);
  const enviar = async () => {
    if (!H || ocupado) return;
    setOcupado(true); setError(null);
    const r = await visCambiarHora(x.numero, H.id, { estado: x.estado, dia: x.dia, min: x.min }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    if (r.ok) { vibrar("hecho"); router.push(`/vis/${x.numero}?cambio=1`); return; }
    if ("entrar" in r && r.entrar) return router.push(`/entrar?volver=${encodeURIComponent(location.pathname)}`);
    setError(es ? r.msg.es : r.msg.en); setOcupado(false); setHora(null);
    refrescar(router); // las horas y la visita, como están ahora
  };
  const aviso = (
    <div data-pieza="cambio-antes" className="flex items-start gap-2.5 rounded-2xl bg-pro/[.12] px-3.5 py-[13px]">
      <span className="grid flex-none pt-px"><Icon name="edit" size={16} color="var(--tl-pro-ink)" /></span>
      <div className="min-w-0 flex-1"><div className="text-[13px] font-bold leading-[1.4] text-pro-ink">{E2(`Tu hora de ahora: ${antes}`, `Your time now: ${antes}`)}</div>
        <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-pro-ink">{conf
          ? E2(`Ya está confirmada. Si la cambias, sueltas esa hora y ${neg.nombre} tiene que confirmar la nueva; si no contesta a tiempo, la solicitud vence.`, `It is already confirmed. If you change it, you give up that time and ${neg.nombre} has to confirm the new one; with no reply in time, the request expires.`)
          : E2(`${neg.nombre} todavía no ha respondido. Si la cambias, su plazo para responder empieza otra vez.`, `${neg.nombre} has not replied yet. If you change it, their time to reply starts over.`)}</div>
        <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-pro-ink">{E2("Si la hora nueva ya no está libre al enviarla, te quedas con la de ahora.", "If the new time is no longer open when you send it, you keep the one you have.")}{!("no" in h) && h.quedan === 1 ? ` ${E2("Es tu último cambio de hora.", "This is your last time change.")}` : ""}</div></div>
    </div>
  );
  const sinPoder = alto && (
    <div data-pieza="no-cambia" className={`flex flex-col gap-3.5 p-4 ${caja}`}>
      <div className="text-pretty text-[13.5px] font-bold leading-[1.45]">{nm(alto)}</div>
      <div className="flex gap-2">
        {neg.telefono && <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" icon="phone" onClick={() => { location.href = `tel:${neg.telefono}`; }}>{E2("Llamar", "Call")}</Button></div>}
        <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" icon="bubble" onClick={() => router.push(`/cuenta/mensajes/${neg.id}?op=${encodeURIComponent(x.numero)}`)}>{E2("Mensaje", "Message")}</Button></div>
      </div>
    </div>
  );
  const bloqueHora = <div className={`flex flex-col gap-3 p-4 ${caja}`}><ElegirHora horas={horas} dia={dia} hora={hora} titulo={nm(Q.dia)} es={es} alDia={(d) => { setDia(d); setHora(null); }} alHora={setHora} /></div>;
  const filas: [string, string][] = [[x.que === "visita" ? E2("PROPIEDAD", "PROPERTY") : x.que === "prueba" || x.que === "lote" ? E2("CARRO", "CAR") : E2("SERVICIO", "SERVICE"), nm(x.item)], [E2("ANTES", "BEFORE"), antes], [E2("NUEVA", "NEW"), nueva ?? "—"]];
  const resumen = (
    <div className={`overflow-hidden ${caja}`}>
      <div className="border-b border-ink/[.07] px-[15px] py-3.5"><div className={K}>{`${nm(Q.t).toUpperCase()} · ${x.numero}`}</div><div className="mt-[5px] font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em]">{neg.nombre}</div></div>
      <div className="px-[15px] py-0.5">{filas.map(([k, v], n) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-right text-[12.5px] font-bold leading-[1.45]">{v}</span></div>)}</div>
      <div className="border-t border-ink/[.07] px-[15px] py-3 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Lo demás sigue igual: lo que viste al pedir y lo que ya le dijiste al negocio. Hoy pagas $0.", "Everything else stays the same: what you saw when you asked and what you already told the business. You pay $0 today.")}</div>
    </div>
  );
  const errorBox = error ? <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div> : null;
  const boton = <Button variant="primary" block disabled={!listo} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : E2("Pedir esta hora", "Request this time")}</Button>;
  const falta = H ? "" : E2("Elige el día y la hora", "Pick the day and time"), T = E2("Cambiar la hora", "Change the time");
  return (
    <div className="min-h-[100dvh] bg-paper">
      <div data-screen-label="Visita · cambiar la hora · móvil" className="pb-[150px] lg:hidden">
        <div className="sticky top-[57px] z-20 grid"><StepHeader title={T} step={1} total={1} backLabel={E2("Volver", "Back")} onBack={volver} /></div>
        <div className="flex flex-col gap-3 px-4 pt-4">{sinPoder || <>{aviso}{bloqueHora}{resumen}</>}{errorBox}</div>
        {!sinPoder && <div data-screen-label="Visita · cambiar la hora · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px]">
          <div className="flex">{boton}</div>
          {falta && <div className="mt-[9px] text-center font-mono text-[9.5px] font-semibold tracking-[0.1em] text-pro-ink">{falta.toUpperCase()}</div>}
        </div>}
      </div>
      <div data-screen-label="Visita · cambiar la hora · desktop" className="mx-auto hidden max-w-[1180px] px-[30px] pb-[60px] pt-[22px] lg:block">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{E2(`Tu ${nm(Q.n)}`, `Your ${nm(Q.n)}`)}</button>
        <div className="mt-3.5"><h1 className="m-0 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em]">{T}</h1><div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{`${neg.nombre} · ${nm(x.item)}`.toUpperCase()}</div></div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_400px] items-start gap-x-12 gap-y-8">
          <div className="flex min-w-0 flex-col gap-3">{sinPoder || <>{aviso}{bloqueHora}</>}</div>
          <aside className="sticky top-[96px] flex flex-col gap-3">{resumen}
            {!sinPoder ? <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white px-5 py-[18px] shadow-[var(--shadow-float)]">{falta && <div className="text-center text-[12px] font-bold text-pro-ink">{falta}</div>}<div className="flex">{boton}</div>{errorBox}</div> : errorBox}
          </aside>
        </div>
      </div>
    </div>
  );
}
