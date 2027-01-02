"use client";
/* P-3 (plan docs/diseno/plan/productos-p3.md) · Pedir al por mayor: las cajas, el día (hoy a 5) y la hora, recoger o entrega del negocio, cómo pagas (tarjeta; en
   el local solo al recoger), los datos del negocio comprador y «Antes de enviar». Compuesto con las piezas del pago de encargos (DateStrip, TimeSlots, Modos,
   MetodoPago). El servidor vuelve a calcular todo al enviar: si algo cambió, no envía y aquí se dice qué. */
import { volverA } from "@/lib/volver-atras";
import { sigla } from "@/lib/zona";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { CatalogoMayoreo } from "@/lib/mayoreo";
import { faltaMinimo, sumar, porUnidad, type Comprador, type FormaLocal } from "@/lib/mayoreo-comun";
import { cajasTexto, porUnaTexto, vieneTexto } from "@/lib/mayoreo-texto";
import { cargosDe } from "@/lib/margenes-calculo";
import { diaTexto, franjaTexto, horaPared, momentoTexto } from "@/lib/encargos-comun";
import { opcionesTexto } from "@/lib/merc-texto";
import { sinTasa, usd as money } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { hoyEn } from "@/lib/fecha-local";
import { instanteEn, minutoEn } from "@/lib/zona";
import { refrescar } from "@/lib/nativo/senal";
import { mayoreoEnviar, mayoreoMiNegocio, mayoreoQuitarMiNegocio } from "../../../mercado/acciones-mayoreo";
import { MetodoPago, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../../pago/MetodoPago";
import { useVerificacion } from "../../../pago/Verificacion";
import { useLlave } from "../../../llave/useLlave"; // Seguridad · S-65
import { cuentaMay, guardarCarritoMay, leerCarritoMay, siguienteTexto } from "../Mayoreo";
import { Modos } from "../MenuCliente";
import type { MercLineaIn } from "@/lib/merc-opciones";
import { verAviso } from "@/lib/ver-aviso";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, DateStrip, TimeSlots } = UI as unknown as Record<"Icon" | "Button" | "DateStrip" | "TimeSlots", ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-[15px]";
const input = "box-border min-h-11 w-full min-w-0 rounded-[14px] border border-ink/[.12] bg-white px-3.5 text-[14px] font-medium text-ink outline-none";
/* Hasta cuándo se cancela: el instante de la franja en la zona del negocio menos las horas (como lo guarda el servidor), dicho como «AAAA-MM-DD HH:MM» de allí. */
const antes = (fecha: string, hora: string, h: number, tz: string) => {
  const d = new Date(instanteEn(fecha, Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5)), tz).getTime() - h * 3600_000), m = minutoEn(d, tz);
  return `${hoyEn(tz, d)} ${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

const MayoreoL = dynamic(() => import("./MayoreoL").then((m) => m.MayoreoL), { loading: () => null }); // el diseño nuevo solo se baja con cliente.limpio; la lógica es la misma (usePedidoMayoreo)
export type PropsPedidoMayoreo = Parameters<typeof usePedidoMayoreo>[0];
export function usePedidoMayoreo({ cat, es, yo, miZona, pago, comprador }: { miZona: string; cat: CatalogoMayoreo; es: boolean; yo: boolean; pago: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null; comprador: Comprador | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const router = useRouter(), biz = cat.negocio.id;
  const [lines, setLines] = useState<MercLineaIn[] | null>(null);
  useEffect(() => { setLines(leerCarritoMay(biz)); window.scrollTo(0, 0); }, [biz]);
  const [modoG, setModo] = useState<"pickup" | "delivery">("pickup");
  const modo = modoG === "delivery" && cat.entrega.on ? "delivery" : cat.recoger ? "pickup" : "delivery", dl = modo === "delivery";
  const [fecha, setFecha] = useState(""), [hora, setHora] = useState("");
  const [payK, setPayK] = useState<"card" | FormaLocal>(pago && cat.formas.tarjeta ? "card" : cat.formas.efectivo ? "efectivo" : "tarjeta");
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []), [tarjeta, setTarjeta] = useState<Tarjeta | null>(pago?.tarjetas[0] ?? null), [hojaT, setHojaT] = useState(false), [declinada, setDeclinada] = useState<string | null>(null);
  const [orden, setOrden] = useState(""), [nota, setNota] = useState("");
  const [comp, setComp] = useState<Comprador | null>(comprador), [hojaN, setHojaN] = useState(false);
  const [error, setError] = useState<string | null>(null), [cambios, setCambios] = useState<string[]>([]), [ocupado, setOcupado] = useState(false);
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  // Seguridad · S-65 · La llave la da el servidor: el reintento del banco manda la misma; si cambió el pedido o su total, otra.
  const mandado = useRef<string | null>(null), llave = useLlave("mercado", `may:${biz}`, es, yo, (ver) => { mandado.current = null; if (ver) guardarCarritoMay(biz, []); });

  const C = cuentaMay(cat, lines ?? []);
  // Porción C (regla 12) · Lo que quedó sin tasa no cuenta como 0: no deja enviar hasta quitarlo.
  const sinT = C.L.filter((x) => x.p.tax === null), sub = C.sub, { tax } = sumar(C.L.filter((x) => x.p.tax !== null).map((x) => ({ q: x.l.q, unit: x.unit, tax: x.p.tax })));
  const local = modo === "pickup" && payK !== "card" ? payK : null, conTarjeta = !local;
  const envio = dl ? (cat.entrega.gratis && sub >= cat.entrega.gratis ? 0 : cat.entrega.fee) : 0;
  const KC = cargosDe(cat.cargos, sub, conTarjeta), total = sub + tax + envio + KC.servicio + KC.pequeno;
  const minimo = dl ? cat.minimoEntrega : cat.minimo, falta = faltaMinimo(sub, minimo);
  const dias = cat.dias.filter((d) => (dl ? d.entrega : d.recoger).length), dia = dias.find((d) => d.fecha === fecha) ?? null;
  const horas = dia ? (dl ? dia.entrega : dia.recoger) : [], horaOk = horas.includes(hora) ? hora : "";
  const franja = (h: string) => (dl ? franjaTexto(h).replace(/ (AM|PM)–(.*) \1$/, "–$2 $1") : horaPared(h));
  const DOW = es ? ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"] : ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const faltaNegocio = cat.soloNegocios && !comp?.giro;
  const sinDir = dl && !cat.entrega.dir;
  const sobreTope = conTarjeta && total > cat.tope;
  const miss = [
    ...sinT.map((x) => sinTasa(x.p.nombre)[es ? "es" : "en"]),
    !dia || !horaOk ? (dl ? E2("Elige el día y la franja en que te lo llevan.", "Pick the day and time window for delivery.") : E2("Elige el día y la hora en que lo recoges.", "Pick the day and time you’ll pick it up.")) : "",
    falta ? E2(`Pedido mínimo ${money(minimo)}: te faltan ${money(falta)}.`, `Minimum order ${money(minimo)}: add ${money(falta)}.`) : "",
    faltaNegocio ? E2("Faltan los datos de tu negocio.", "Your business details are missing.") : "",
    sinDir ? (cat.entrega.motivo ? nm(cat.entrega.motivo) : E2("Agrega la dirección a donde te lo llevan.", "Add the address to deliver to.")) : "",
    sobreTope ? E2(`Con tarjeta se paga hasta ${money(cat.tope)} por pedido.`, `Cards take up to ${money(cat.tope)} per order.`) : "",
  ].filter(Boolean);

  const poner = (n: MercLineaIn[]) => { setLines(n); guardarCarritoMay(biz, n); setError(null); };
  const cambiar = (i: number, d: 1 | -1) => {
    const x = C.L[i]!, nx = x.l.q + d;
    if (d > 0 && (x.cajas >= Math.min(99, x.p.quedan ?? 99))) return;
    // Bajar del mínimo del producto lo quita.
    poner((lines ?? []).flatMap((l) => (l !== x.l ? [l] : d < 0 && x.cajas - 1 < x.p.min ? [] : [{ ...l, q: nx }])));
  };

  const enviar = async () => {
    if (ocupado || !C.n) return;
    if (!yo) { router.push(`/entrar?volver=${encodeURIComponent(`/n/${biz}/mercado?may=1`)}`); return; }
    if (faltaNegocio) { setHojaN(true); return; }
    if (miss.length) { setError(miss[0]!); return; }
    if (conTarjeta && !tarjeta) { setHojaT(true); return; }
    setOcupado(true); setError(null); setCambios([]);
    const lineas = C.L.map((x) => ({ item: x.l.item, q: x.l.q, visto: x.unit, ch: x.l.ch, k: x.l.k, c: x.l.c, nota: x.l.nota })), firma = JSON.stringify([lineas, modo, fecha, horaOk, total, orden.trim(), nota.trim()]);
    let sinLlave = await llave.lista();
    if (!sinLlave && mandado.current !== null && mandado.current !== firma) sinLlave = await llave.otra();
    if (sinLlave) { setError(nm(sinLlave)); setOcupado(false); return; }
    mandado.current = firma;
    try {
      const r = await mayoreoEnviar({ negocio: biz, clave: llave.clave.current, lineas, modo, fecha, hora: horaOk,
        pago: local ? { tipo: "local", forma: local } : { tipo: "tarjeta", pm: tarjeta!.pm }, direccion: dl ? cat.entrega.dir?.id : null, regla: cat.cargos.regla, total, ordenCompra: orden.trim(), nota: nota.trim() });
      if (!(await llave.contesto(r, r.ok ? `/mercado/${r.numero}` : null))) { setOcupado(false); return; }
      if (r.ok) { guardarCarritoMay(biz, []); router.push(`/mercado/${r.numero}`); return; }
      if (r.entrar) { router.push(`/entrar?volver=${encodeURIComponent(`/n/${biz}/mercado?may=1`)}`); return; }
      if (V.pide(r, () => { void enviar(); })) { setOcupado(false); return; }
      // Qué cambió, producto por producto y el total nuevo.
      const C2 = (r.precio ?? []).map((c) => { const x = C.L.find((y) => y.p.id === c.item); return x ? E2(`${x.p.nombre.es}: antes ${money(x.unit)}, ahora ${money(c.cents)} cada una.`, `${nm(x.p.nombre)}: was ${money(x.unit)}, now ${money(c.cents)} each.`) : ""; }).filter(Boolean);
      if (r.total != null && r.total !== total) C2.push(E2(`Total: antes ${money(total)}, ahora ${money(r.total)}.`, `Total: was ${money(total)}, now ${money(r.total)}.`));
      setCambios(C2);
      if (r.tarjeta && tarjeta) setDeclinada(tarjeta.pm);
      if (r.fecha) { setHora(""); setFecha(""); }
      if (r.comprador) setHojaN(true);
      if (r.precio || r.total != null || r.cargos || r.fecha || r.linea != null) refrescar(router);
      setError(nm(r.msg));
    } catch { setError(E2("No se pudo enviar. Revisa tu conexión y prueba de nuevo.", "Could not send. Check your connection and try again.")); }
    setOcupado(false);
  };

  const cuando = dia && horaOk ? `${nm(diaTexto(dia.fecha))}, ${franja(horaOk)}` : E2("Elige el día y la hora", "Pick the day and time");
  const filas: [string, string][] = [[E2("Cajas", "Cases"), money(sub)], [E2("Impuesto", "Tax"), money(tax)], ...(dl ? [[E2("Envío", "Delivery"), envio ? money(envio) : E2("Gratis", "Free")] as [string, string]] : []),
    ...(KC.servicio ? [[E2("Cargo de servicio (de To’Latino)", "Service fee (To’Latino’s)"), money(KC.servicio)] as [string, string]] : []), ...(KC.pequeno ? [[E2("Pedido pequeño", "Small order fee"), money(KC.pequeno)] as [string, string]] : [])];
  const sg = dia ? sigla(new Date(`${dia.fecha}T12:00:00Z`), cat.tz, miZona) : "", enTz = sg ? ` ${sg}` : ""; // OA · la hora es la del mayorista
  const condiciones: [string, string][] = [[dl ? E2("Te lo entregan", "Delivered") : E2("Lo recoges", "Pickup"), cuando],
    [E2("Se cobra", "You’re charged"), conTarjeta ? E2("Cuando el mayorista acepte", "When the wholesaler accepts") : E2("En el local, al recoger", "At the store, at pickup")],
    [E2("El mayorista contesta en", "The wholesaler answers within"), E2(`${cat.responderH} h con el local abierto como mucho, y al menos 2 h antes de tu hora`, `${cat.responderH} open hours at most, and at least 2 h before your time`)],
    [E2("Cancelas gratis", "Free cancellation"), dia && horaOk ? E2(`Hasta ${momentoTexto(antes(dia.fecha, horaOk, cat.cancelarH, cat.tz)).es}${enTz}, o hasta que empiece a armarse`, `Until ${momentoTexto(antes(dia.fecha, horaOk, cat.cancelarH, cat.tz)).en}${enTz}, or until packing starts`) : E2(`Hasta ${cat.cancelarH} h antes de tu hora`, `Until ${cat.cancelarH} h before your time`)]];
  const notaT = `${E2("Para tu pedido de ", "For your order of ")}${money(total)}. ${E2("Se retiene al enviar.", "Held when you order.")}`;
  return { cat, es, yo, pago, comprador, E2, nm, router, biz, lines, setModo, modo, dl, fecha, setFecha, setHora, payK, setPayK, tarjetas, setTarjetas, tarjeta, setTarjeta, hojaT, setHojaT, declinada, setDeclinada, orden, setOrden, nota, setNota, comp, setComp, hojaN, setHojaN, error, setError, cambios, ocupado, V, llave, C, total, local, conTarjeta, dias, dia, horas, horaOk, franja, DOW, miss, falta, minimo, faltaNegocio, notaT, cambiar, enviar, cuando, filas, condiciones, KC, tax, sub, envio };
}

export function PedidoMayoreo({ limpio, ...p }: PropsPedidoMayoreo & { limpio?: boolean }) {
  return limpio ? <MayoreoL {...p} /> : <PedidoMayoreoDeSiempre {...p} />;
}
function PedidoMayoreoDeSiempre(p: PropsPedidoMayoreo) {
  const { cat, es, yo, pago, comprador, E2, nm, router, biz, lines, setModo, modo, dl, fecha, setFecha, setHora, payK, setPayK, tarjetas, setTarjetas, tarjeta, setTarjeta, hojaT, setHojaT, declinada, setDeclinada, orden, setOrden, nota, setNota, comp, setComp, hojaN, setHojaN, error, setError, cambios, ocupado, V, llave, C, total, local, conTarjeta, dias, dia, horas, horaOk, franja, DOW, miss, notaT, cambiar, enviar, cuando, filas, condiciones, KC, tax, sub, envio } = usePedidoMayoreo(p);
  const opcion = (on: boolean) => `flex min-h-11 w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"}`;
  const radio = (on: boolean) => <span className={`box-border h-5 w-5 flex-none rounded-full ${on ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />;
  const cajas = (
    <div className={caja} data-may-cajas>
      <div className="flex items-baseline justify-between"><div className={K}>{E2("TU PEDIDO", "YOUR ORDER")}</div><button type="button" onClick={() => router.push(`/n/${biz}?tab=svc`)} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{E2("Agregar más", "Add more")}</button></div>
      {C.L.map((x, i) => (
        <div key={`${x.l.item}-${i}`} data-linea={x.p.id} className="border-t border-ink/[.07] py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><div className="text-[13.5px] font-bold">{nm(x.p.nombre)}</div>
              <div className="mt-0.5 text-[12px] font-medium leading-[1.45] text-ink/60">{`${vieneTexto(x.p, es)} · ${money(x.unit)} · ${porUnaTexto(porUnidad(x.unit, x.p.trae), x.p, es)}`}</div>
              {x.E.ok && x.E.ops.length > 0 && <div className="mt-0.5 text-[12px] font-medium text-ink/70">{opcionesTexto(x.E.ops, es, false)}</div>}
              {x.l.nota && <div className="mt-0.5 break-words text-[12px] font-medium text-ink/70">«{x.l.nota}»</div>}</div>
            <div className="text-[13.5px] font-bold">{money(x.unit * x.l.q)}</div>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <Button size="md" variant="secondary" aria-label={E2(`Una menos de ${x.p.nombre.es}`, `One less ${nm(x.p.nombre)}`)} onClick={() => cambiar(i, -1)}>−</Button>
            <span data-cajas className="min-w-0 text-center text-[13px] font-bold">{cajasTexto(x.p.empaque, x.l.q, es)}</span>
            <Button size="md" variant="secondary" aria-label={E2(`Una más de ${x.p.nombre.es}`, `One more ${nm(x.p.nombre)}`)} onClick={() => cambiar(i, 1)}>+</Button>
          </div>
          {siguienteTexto(x.p, x.cajas, es) && <div className="mt-1.5 text-[12px] font-bold text-action">{siguienteTexto(x.p, x.cajas, es)}</div>}
        </div>))}
    </div>
  );
  const como = (
    <div className={`${caja} flex flex-col gap-3`} data-para-cuando>
      {cat.recoger && cat.entrega.on && <Modos modes={[{ k: "pickup", l: E2("Recoger", "Pickup"), icon: "bag", on: !dl, onClick: () => { setModo("pickup"); setError(null); } }, { k: "delivery", l: E2("Entrega", "Delivery"), icon: "truck", on: dl, onClick: () => { setModo("delivery"); setError(null); } }]} />}
      <div className="text-[12.5px] font-medium leading-[1.55] text-ink/70">{dl ? E2("Lo lleva el mayorista con su propio equipo.", "The wholesaler delivers it with their own team.") : `${E2("Recoges en ", "Pick up at ")}${cat.negocio.dir || cat.negocio.nombre}.`}</div>
      {dl && (cat.entrega.dir ? <div className="text-[13px] font-bold">{`${cat.entrega.dir.street}`}</div> : <div role="alert" className="text-[12.5px] font-semibold text-danger">{cat.entrega.motivo ? nm(cat.entrega.motivo) : E2("Agrega tu dirección.", "Add your address.")}</div>)}
      {dl && <button type="button" onClick={() => router.push("/cuenta/direcciones")} className="inline-flex min-h-11 items-center self-start text-[12.5px] font-bold text-action">{E2("Mis direcciones", "My addresses")}</button>}
      {!dl && cat.entrega.on === false && <div className="text-[12px] font-medium text-ink/60">{E2("Este mayorista no hace entregas en línea.", "This wholesaler does not deliver online.")}</div>}
      <div className={K}>{E2("¿PARA CUÁNDO?", "FOR WHEN?")}</div>
      {dias.length ? <div className="grid min-w-0"><DateStrip days={dias.map((d) => ({ id: d.fecha, dow: DOW[new Date(`${d.fecha}T12:00:00Z`).getUTCDay()], num: String(new Date(`${d.fecha}T12:00:00Z`).getUTCDate()) }))} selected={fecha} onSelect={(x: string) => { setFecha(x); setHora(""); setError(null); }} /></div>
        : <div className="text-[13px] font-semibold text-ink/60">{E2("No hay horas en los próximos días.", "There are no times in the coming days.")}</div>}
      {dia ? <><div data-dia-elegido className="text-[13.5px] font-bold">{nm(diaTexto(dia.fecha))}</div>
        <div className="grid"><TimeSlots slots={horas.map((h) => ({ t: franja(h), taken: false }))} selected={horaOk ? franja(horaOk) : ""} onSelect={(t: string) => { const h = horas.find((x) => franja(x) === t); if (h) { setHora(h); setError(null); } }} /></div></>
        : dias.length ? <div className="text-[12px] font-medium text-ink/60">{E2("Elige un día para ver las horas.", "Pick a day to see the times.")}</div> : null}
    </div>
  );
  const negocio = yo && (
    <div className={caja} data-may-negocio>
      <div className={K}>{E2("DATOS DE TU NEGOCIO", "YOUR BUSINESS DETAILS")}</div>
      {comp ? <div className="mt-1.5 text-[13px] font-semibold leading-[1.5]">{comp.nombre}{comp.giro ? ` · ${comp.giro}` : ""}<div className="font-medium text-ink/60">{`${comp.calle}, ${comp.ciudad}, ${comp.estado} ${comp.zip}`}</div></div>
        : <div className="mt-1.5 text-[12.5px] font-medium leading-[1.5] text-ink/70">{cat.soloNegocios ? E2("Este mayorista vende solo a negocios: pide tus datos antes de enviar.", "This wholesaler sells to businesses only: fill in your details first.") : E2("Opcional: salen en tu factura.", "Optional: they show on your invoice.")}</div>}
      <button type="button" onClick={() => setHojaN(true)} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{comp ? E2("Cambiar", "Change") : E2("Agregar datos", "Add details")}</button>
      <input value={orden} onChange={(e) => setOrden(e.target.value)} maxLength={30} className={input} aria-label={E2("Tu número de orden (opcional)", "Your order number (optional)")} placeholder={E2("Tu número de orden (opcional)", "Your order number (optional)")} />
      <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={140} className={`${input} mt-2`} aria-label={E2("Nota para el mayorista (opcional)", "Note for the wholesaler (optional)")} placeholder={E2("Nota para el mayorista (opcional)", "Note for the wholesaler (optional)")} />
    </div>
  );
  const formas = (
    <div className={caja} data-may-pago>
      <div className={K}>{E2("CÓMO PAGAS", "HOW YOU PAY")}</div>
      <div role="radiogroup" aria-label={E2("Cómo pagas", "How you pay")} className="mt-2 flex flex-col gap-2">
        {pago && cat.formas.tarjeta && <button type="button" role="radio" aria-checked={conTarjeta} onClick={() => { setPayK("card"); setError(null); }} className={opcion(conTarjeta)}>{radio(conTarjeta)}<span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Tarjeta en To’Latino", "Card on To’Latino")}</span><span className="block text-[12px] font-medium text-ink/60">{tarjeta ? tarjetaL(tarjeta) : E2("Agrega una tarjeta", "Add a card")}</span></span></button>}
        {conTarjeta && pago && <button type="button" data-screen-label="Mayoreo · tarjeta" onClick={() => setHojaT(true)} className="inline-flex min-h-11 items-center self-start text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar tarjeta", "Change card") : E2("Agregar tarjeta", "Add card")}</button>}
        {!dl && cat.formas.efectivo && <button type="button" role="radio" aria-checked={local === "efectivo"} onClick={() => { setPayK("efectivo"); setError(null); }} className={opcion(local === "efectivo")}>{radio(local === "efectivo")}<span className="text-[13.5px] font-bold">{E2("Efectivo en el local, al recoger", "Cash at the store, at pickup")}</span></button>}
        {!dl && cat.formas.tarjetaLocal && <button type="button" role="radio" aria-checked={local === "tarjeta"} onClick={() => { setPayK("tarjeta"); setError(null); }} className={opcion(local === "tarjeta")}>{radio(local === "tarjeta")}<span className="text-[13.5px] font-bold">{E2("Tarjeta en el local, al recoger", "Card at the store, at pickup")}</span></button>}
        {dl && <div className="text-[12px] font-medium text-ink/60">{E2("Con entrega se paga con tarjeta.", "Delivery is paid by card.")}</div>}
      </div>
    </div>
  );
  const revisar = (
    <div className={`${caja} flex flex-col gap-3`} data-may-revisar>
      <div className={K}>{E2("ANTES DE ENVIAR", "BEFORE YOU SEND")}</div>
      <div className="flex flex-col">{filas.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-ink/[.06] py-2 text-[13px] font-semibold"><span className="text-ink/70">{k}</span><span>{v}</span></div>)}
        <div className="flex justify-between gap-3 py-2.5 text-[15px] font-extrabold"><span>{E2("Total", "Total")}</span><span data-may-total>{money(total)}</span></div>
        {condiciones.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-3.5 border-t border-ink/[.07] py-2.5"><span className="min-w-0 text-[12.5px] font-medium text-ink/60">{k}</span><span className="max-w-[58%] text-right text-[12.5px] font-bold leading-[1.4]">{v}</span></div>)}</div>
      {!conTarjeta || <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{E2("Al enviar se retiene el total en tu tarjeta. Si el mayorista no acepta, se suelta y no se cobra nada.", "The total is held on your card when you send. If the wholesaler does not accept, it is released and nothing is charged.")}</div>}
      {cambios.length > 0 && <div data-may-cambios role="status" className="rounded-[14px] bg-pro/[.14] px-3.5 py-3"><div className={K}>{E2("ESTO CAMBIÓ", "THIS CHANGED")}</div>{cambios.map((c) => <div key={c} className="mt-1 text-[12.5px] font-semibold">{c}</div>)}</div>}
      {cat.sinRecoger && <div className="rounded-[14px] bg-pro/[.12] px-3.5 py-3 text-[12.5px] font-semibold leading-[1.5] text-pro-ink">{E2(`En los últimos ${cat.sinRecoger.dias} días dejaste sin recoger ${cat.sinRecoger.veces} pedidos al por mayor. El mayorista lo verá antes de decidir si acepta este.`, `In the last ${cat.sinRecoger.dias} days you left ${cat.sinRecoger.veces} wholesale orders uncollected. The wholesaler will see that before deciding whether to accept this one.`)}</div>}
      {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
      {miss.length > 0 && <div className="rounded-[14px] bg-pro/[.14] px-3.5 py-3"><div className={K}>{E2("TE FALTA", "STILL NEEDED")}</div>{miss.map((m) => <div key={m} className="mt-1 text-[12.5px] font-semibold text-pro-ink">{m}</div>)}</div>}
      <div className="hidden lg:flex"><Button block icon="bag" disabled={ocupado} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : yo ? E2("Enviar pedido", "Send order") : E2("Entra para enviar", "Sign in to send")}</Button></div>
    </div>
  );
  return (
    <div data-pantalla="APP-NEG-MAY-PEDIDO" className="min-h-dvh bg-paper pb-[130px] lg:px-[30px] lg:pb-[60px] lg:pt-[22px]">
      <div className="mx-auto lg:max-w-[1080px]">
        <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:static lg:border-0 lg:bg-transparent lg:px-0">
          <button type="button" aria-label={E2("Volver", "Back")} onClick={() => volverA(router, `/n/${biz}?tab=svc`)} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-paper lg:bg-white"><Icon name="chevronLeft" size={16} strokeWidth={2} /></button>
          <div className="min-w-0 flex-1"><div className="truncate font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em] lg:text-[26px]">{E2("Tu pedido al por mayor", "Your wholesale order")}</div><div className="mt-[3px] truncate font-mono text-[9px] font-semibold tracking-[0.06em] text-ink/60">{cat.negocio.nombre.toUpperCase()}</div></div>
        </div>
        {lines && !C.n ? <div className="flex flex-col items-start gap-3 px-4 pt-6 lg:px-0"><div className="text-[14px] font-semibold">{E2("Tu pedido está vacío.", "Your order is empty.")}</div><Button onClick={() => router.push(`/n/${biz}?tab=svc`)}>{E2("Ver productos", "See products")}</Button></div> : lines && (
          <div className="flex flex-col gap-3 px-4 pt-4 lg:mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-x-10 lg:px-0 lg:pt-0">
            <div className="flex min-w-0 flex-col gap-3">{cajas}{como}{negocio}{formas}</div>
            <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-6">{revisar}</div>
          </div>)}
      </div>
      {!!C.n && <div data-screen-label="Pedido al por mayor · barra" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-ink/[.08] bg-paper/95 px-5 pb-[22px] pt-3 backdrop-blur-[14px] lg:hidden">
        <div className="min-w-0 flex-1"><div className="font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink/60">TOTAL</div><div className="mt-1 font-display text-[18px] font-extrabold leading-none tracking-[-0.02em]">{money(total)}</div></div>
        <Button icon="bag" disabled={ocupado} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : yo ? E2("Enviar pedido", "Send order") : E2("Entra para enviar", "Sign in to send")}</Button>
      </div>}
      {V.hoja}
      {llave.hoja}
      {hojaN && <HojaNegocio es={es} v={comp} onClose={() => setHojaN(false)} onGuardado={(c) => { setComp(c); setHojaN(false); setError(null); refrescar(router); }} onQuitado={() => { setComp(null); setHojaN(false); refrescar(router); }} />}
      {hojaT && pago && <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={declinada} modo={pago.modo} pk={pago.pk} nota={notaT}
        onClose={() => setHojaT(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setTarjeta(t); setHojaT(false); setDeclinada(null); }} />}
    </div>
  );
}

/* «Los datos de tu negocio»: se piden una vez y se copian al pedido. To'Latino no los verifica. */
export type PropsHojaNegocio = { es: boolean; v: Comprador | null; onClose: () => void; onGuardado: (c: Comprador) => void; onQuitado: () => void };
export function useHojaNegocio({ es, v, onGuardado, onQuitado }: PropsHojaNegocio) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [f, setF] = useState<Record<keyof Comprador, string>>({ nombre: v?.nombre ?? "", giro: v?.giro ?? "", telefono: v?.telefono?.replace(/^\+1/, "") ?? "", calle: v?.calle ?? "", ciudad: v?.ciudad ?? "", estado: v?.estado ?? "", zip: v?.zip ?? "" });
  const [mal, setMal] = useState<{ campo?: string; msg: string } | null>(null), [ocupado, setOcupado] = useState(false), [quita, setQuita] = useState(false);
  const campos: [keyof Comprador, string, number][] = [["nombre", E2("Nombre del negocio", "Business name"), 80], ["giro", E2("Qué hace tu negocio", "What your business does"), 60], ["telefono", E2("Teléfono del negocio", "Business phone"), 20],
    ["calle", E2("Dirección", "Address"), 120], ["ciudad", E2("Ciudad", "City"), 60], ["estado", E2("Estado (2 letras)", "State (2 letters)"), 2], ["zip", E2("Código postal", "ZIP code"), 5]];
  const guardar = async () => {
    setOcupado(true); setMal(null);
    const r = await mayoreoMiNegocio(f).catch(() => null);
    setOcupado(false);
    if (!r) { setMal({ msg: E2("No se pudo guardar. Prueba de nuevo.", "Could not save. Try again.") }); return; }
    if (!r.ok) { setMal({ campo: r.campo, msg: es ? r.msg.es : r.msg.en }); return; }
    onGuardado({ ...f, giro: f.giro.trim() || null, telefono: f.telefono || null, estado: f.estado.toUpperCase() });
  };
  const quitar = async () => {
    if (!quita) { setQuita(true); return; }
    setOcupado(true); setMal(null);
    const r = await mayoreoQuitarMiNegocio().catch(() => null);
    setOcupado(false);
    if (!r?.ok) { setMal({ msg: E2("No se pudo quitar. Prueba de nuevo.", "Could not remove. Try again.") }); return; }
    onQuitado();
  };
  return { E2, f, setF, mal, ocupado, quita, campos, guardar, quitar };
}
function HojaNegocio(p: PropsHojaNegocio) {
  const { v, onClose } = p, { E2, f, setF, mal, ocupado, quita, campos, guardar, quitar } = useHojaNegocio(p);
  return (
    <div data-screen-label="Mayoreo · datos de tu negocio" className="fixed inset-0 z-[60]">
      <div onClick={onClose} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={E2("Los datos de tu negocio", "Your business details")} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white lg:inset-auto lg:left-1/2 lg:top-1/2 lg:max-h-[86vh] lg:w-[520px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
        <div className="flex flex-none items-center justify-between gap-3 px-5 pt-4"><div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{E2("Los datos de tu negocio", "Your business details")}</div>
          <button type="button" aria-label={E2("Cerrar", "Close")} onClick={onClose} className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-ink/[.06]"><Icon name="close" size={15} strokeWidth={2.4} /></button></div>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
          <div className="text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Los ve el mayorista de tu pedido y salen en tu factura. El teléfono no sale en la factura: lo ve mientras el pedido está en curso y un día más.", "The wholesaler of your order sees them and they show on your invoice. The phone is not on the invoice: they see it while the order is open and one more day.")}</div>
          {campos.map(([k, l, max]) => <label key={k} className="block"><span className="text-[12.5px] font-bold">{l}</span><input value={f[k]} maxLength={max} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={mal?.campo === k} className={`${input} mt-1 ${mal?.campo === k ? "!border-danger" : ""}`} /></label>)}
          {mal && <div role="alert" ref={verAviso} className="text-[12.5px] font-semibold text-danger">{mal.msg}</div>}
        </div>
        {quita && <div className="flex-none px-5 pb-2 text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Se borran de tu cuenta. Los pedidos que ya hiciste conservan los suyos para su factura.", "They are deleted from your account. Orders you already placed keep theirs for the invoice.")}</div>}
        <div className="flex flex-none gap-2 border-t border-ink/[.08] px-4 pb-[22px] pt-3">{v && <Button variant="secondary" disabled={ocupado} onClick={() => void quitar()}>{quita ? E2("Sí, quitar", "Yes, remove") : E2("Quitar mis datos", "Remove my details")}</Button>}<Button block disabled={ocupado} onClick={() => void guardar()}>{E2("Guardar", "Save")}</Button></div>
      </div>
    </div>
  );
}
