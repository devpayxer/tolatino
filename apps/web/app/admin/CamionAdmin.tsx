"use client";
/* C-9 (dibujos camion-admin y camion-admin-parada) · Las paradas de un camión en Negocio 360° › Lo que vende: la lista y una abierta, con lo que ha pasado y cancelarla. Cuántos pedidos hay, nunca de quién. */
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { ParadaAdmin } from "@/lib/camion-equipo";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaLargo, diaTexto, horaPared } from "@/lib/encargos-comun";

type EF = (es: string, en: string) => string;
const horas = (p: ParadaAdmin) => `${horaPared(p.desde)} – ${horaPared(p.hasta)}`;
const dia = (p: ParadaAdmin, E2: EF, largo = false) => (p.hoy ? E2("Hoy", "Today") : E2((largo ? diaLargo : diaTexto)(p.dia).es, (largo ? diaLargo : diaTexto)(p.dia).en));
const estado = (p: ParadaAdmin, E2: EF): [string, string, string] => p.estado === "aqui" ? [E2("Está ahí", "It’s there"), E2("ESTÁ AHÍ", "IT’S THERE"), "signal"]
  : p.estado === "publicada" ? (p.tarde ? [E2("Va tarde", "Running late"), E2("VA TARDE", "RUNNING LATE"), "pro"] : p.hoy ? [E2("No ha llegado", "Not there yet"), E2("NO HA LLEGADO", "NOT THERE YET"), "pro"] : [E2("Publicada", "Published"), E2("PUBLICADA", "PUBLISHED"), "neutral"])
    : p.estado === "no_llego" ? [E2("Nunca llegó", "It never came"), E2("NO LLEGÓ", "NEVER CAME"), "danger"] : p.estado === "cancelada" ? [E2("Cancelada", "Canceled"), E2("CANCELADA", "CANCELED"), "danger"] : [E2("Terminada", "Finished"), E2("TERMINADA", "FINISHED"), "neutral"];
export function CamionAdmin({ negocio, L, sel, onSel, onCancelar, puede, desk, es }: { negocio: string; L: ParadaAdmin[]; sel: string | null; onSel: (id: string | null) => void; onCancelar: (p: ParadaAdmin) => void; puede: boolean; desk: boolean; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const p = sel ? L.find((x) => x.id === sel) : null;
  if (!p) return L.length ? <PanelBloques bloques={[{ type: "group", k: E2("PARADAS", "STOPS") }, { type: "rows", items: L.map((x) => { const [, tag, tone] = estado(x, E2); return { key: x.id, icon: "pin", t: x.lugar, s: `${dia(x, E2)}, ${horas(x)} · ${E2(`${x.pedidos} ${x.pedidos === 1 ? "pedido" : "pedidos"}`, `${x.pedidos} ${x.pedidos === 1 ? "order" : "orders"}`)}${x.devueltos ? E2(` · ${x.devueltos} devueltos`, ` · ${x.devueltos} refunded`) : ""}`, tag, tone, chev: true, onClick: () => onSel(x.id) }; }) }]} /> : null;
  const viva = p.estado === "publicada" || p.estado === "aqui", H = p.hitos;
  const paso: [string, string | null][] = [[p.estado === "cancelada" ? (p.equipo ? E2("La canceló To’Latino", "Canceled by To’Latino") : E2("La canceló el negocio", "Canceled by the business")) : p.estado === "no_llego" ? E2("Terminó sin que llegara: se devolvió todo", "It ended without the truck: everything was refunded") : p.seFueAntes ? E2("Se fue antes de la hora publicada", "It left before the published time") : E2("Terminó", "It ended"), viva ? null : H.cerro],
    [E2("Llegó a la parada", "It reached the stop"), H.llego], [E2("Se avisó a quienes pidieron que va tarde", "Everyone who ordered was told it’s late"), H.tarde], [E2("Se le preguntó al negocio si ya llegó", "The business was asked whether it had arrived"), H.pregunto], [E2("Parada publicada", "Stop published"), H.publico]];
  const izq: Bloque[] = [{ type: "kv", cols: 2, items: [{ k: E2("ESTADO", "STATUS"), v: estado(p, E2)[0] }, { k: E2("HORAS", "HOURS"), v: horas(p) }, { k: E2("PEDIDOS", "ORDERS"), v: String(p.pedidos) }, { k: E2("COBRADO", "CHARGED"), v: usd(p.cobrado) }] },
    ...(p.motivo ? [{ type: "kv" as const, cols: 1, items: [{ k: E2("MOTIVO", "REASON"), v: p.motivo }] }] : []),
    { type: "group", k: E2("QUÉ HA PASADO", "WHAT HAS HAPPENED") }, { type: "rows", items: paso.filter((x) => x[1]).map(([t, h]) => ({ key: t, t, r: `${E2(diaTexto(h!.slice(0, 10)).es, diaTexto(h!.slice(0, 10)).en)}, ${horaPared(h!.slice(11))}`, compact: true, chev: false })) }];
  const der: Bloque[] = [...(viva && puede ? [{ type: "group" as const, k: E2("ACCIONES", "ACTIONS"), first: true }, { type: "acts" as const, items: [{ l: p.pedidos ? E2("Cancelar y devolver", "Cancel and refund") : E2("Cancelar la parada", "Cancel the stop"), v: "secondary" as const, onClick: () => onCancelar(p) }] }] : []),
    { type: "note", tone: "info", icon: "shield", t: E2("Pide un motivo, avisa a los dos y queda en la auditoría. Aquí no se guarda por dónde anduvo el camión, solo si llegó a su parada.", "It asks for a reason, notifies both and stays in the audit log. We don’t keep where the truck has been, only whether it reached its stop.") }];
  return (<>
    <PanelBloques bloques={[{ type: "head", onBack: () => onSel(null), eye: `${negocio} · ${dia(p, E2, true)}`.toUpperCase(), t: p.lugar }]} />
    <div style={{ display: "grid", gridTemplateColumns: desk ? "minmax(0,1.15fr) minmax(0,1fr)" : "minmax(0,1fr)", gap: desk ? 24 : 12, alignItems: "start" }}>
      {[izq, der].map((B, i) => <div key={i} style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}><PanelBloques bloques={B} /></div>)}
    </div></>);
}
