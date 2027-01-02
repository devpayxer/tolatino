"use client";
/* Conectar Comida, 5 · La propina después de recibir o recoger, como en los dibujos aprobados (tandas 1 y 1b; NM: +$1, +$2, +$5 y otra). Solo pinta y manda el toque: cuánto se puede, hasta cuándo,
   para quién es y el cobro los decide lib/propina-despues.ts. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { DiceLf, FilaLf, Ico, UnaDeLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { conRed } from "@/lib/con-red";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { abrirLlave } from "@/lib/llave-pantalla";
import { conCentavos, plata, sinPuntos } from "../../../limpio/dinero";
import { OtraPropinaDespues } from "../../../limpio/OtraPropina";
import { MetodoPago, tarjetaL, type Tarjeta } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { useVerificacion } from "../../../pago/Verificacion";
import { dejarPropinaDespues } from "../acciones";
import type { PropinaPedido } from "./tipos";
import { Califica } from "./Vista";

type Datos = { x: PropinaPedido; numero: string; es: boolean; negocio: string; otra: boolean /* lo recibió otra persona */; alPedir: string | null /* la que ya iba en el pedido */; conPedido: boolean /* el pedido volvió entero */; avisar: (t: string) => void };

type R = Awaited<ReturnType<typeof dejarPropinaDespues>> & { otra?: true; sinRed?: true };

function usePropina({ x, numero, es }: Datos, nota: string, hecho: (centavos: number) => void) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), llaves = useRef<Record<string, ReturnType<typeof abrirLlave>>>({}), yendo = useRef(false);
  const [v, setV] = useState<{ k: string; c: number; texto?: string } | null>(null), [tarjetas, setTarjetas] = useState(x.tarjetas), [sel, setSel] = useState<Tarjeta | null>(x.tarjetas[0] ?? null);
  const [mal, setMal] = useState<{ t: string; banco: boolean } | null>(null), [declinada, setDeclinada] = useState<string | null>(null), [va, setVa] = useState(false), [hoja, setHoja] = useState<"otra" | "tarjetas" | null>(null), V = useVerificacion(es, x.modo, x.pk);
  const pon = (y: typeof v) => { setMal(null); setV(y); };
  const manda = async (): Promise<void> => {
    if (yendo.current || !v || !sel) return;
    yendo.current = true; setVa(true); setMal(null);
    // La llave la da el servidor, una por pedido y monto: el mismo toque otra vez (sin señal, tras confirmar con el banco) no cobra de nuevo. Un «no» del banco pide otra.
    const sobre = `${numero}-${v.c}`, llave = (llaves.current[sobre] ??= abrirLlave("propina_despues", sobre));
    const r: R = await llave.mandar((clave) => conRed(() => dejarPropinaDespues(numero, { k: v.k, ...(v.texto ? { texto: v.texto } : {}), pm: sel.pm, clave, visto: v.c }), { repetible: true }).then((x): R => (!x.ok && "tarjeta" in x && x.tarjeta && !x.verificar ? { ...x, otra: true } : x)), (msg): R => ({ ok: false, msg }));
    yendo.current = false; setVa(false);
    if (r.ok) { hecho(r.centavos); refrescar(router); return; }
    if (V.pide(r, () => { void mandaRef.current(); })) return;
    if (r.tarjeta) setDeclinada(sel.pm);
    setMal({ t: es ? r.msg.es : r.msg.en, banco: !!r.tarjeta });
    if (!r.tarjeta && !r.sinRed) refrescar(router); // ya no se puede, o ya la dejó en otra pestaña: la página lo dice
  };
  const mandaRef = useRef(manda); mandaRef.current = manda;
  const montos = <UnaDeLf l={E2("Propina", "Tip")} data-sumas="" ops={[...x.opciones.map((o) => ({ k: o.k, t: `+${usd(o.centavos)}`, on: v?.k === o.k, onClick: () => pon(v?.k === o.k ? null : { k: o.k, c: o.centavos }) })), { k: "otro", t: E2("Otra", "Other"), d: v?.k === "otro" ? plata(v.c) : undefined, on: v?.k === "otro", onClick: () => setHoja("otra") }]} />;
  const fila = v ? <FilaLf i="tarj" data-tarjeta-propina="" t={sel ? sinPuntos(tarjetaL(sel)) : E2("Elegir tarjeta", "Choose card")} d={mal ? <span role="alert" className="lf-err">{mal.t}</span> : E2("Se cobra ahora, aparte del pedido", "Charged now, separate from the order")} der={<DiceLf>{E2("Cambiar", "Change")}</DiceLf>} off={va} onClick={() => setHoja("tarjetas")} /> : null;
  const hojas = hoja === "otra" ? <OtraPropinaDespues es={es} de={v?.texto ?? ""} nota={nota} cierra={() => setHoja(null)} poner={(t, c) => pon({ k: "otro", c, texto: t })} />
    : hoja === "tarjetas" ? <MetodoPago es={es} tarjetas={tarjetas} sel={sel?.pm ?? null} declinada={declinada} modo={x.modo ?? "stripe"} pk={x.pk} nota="" Vista={TarjetasLimpias} onClose={() => setHoja(null)}
      onUsar={(t, nueva) => { if (nueva && !tarjetas.some((z) => z.pm === nueva.pm)) setTarjetas((Z) => [nueva, ...Z]); setSel(t); setMal(null); setHoja(null); }} /> : null;
  return { c: v?.c ?? 0, va, listo: !!v && !!sel && !va && !mal?.banco, montos, fila, hojas, banco: V.hoja, manda: () => void manda() };
}

/* En la página: dejarla, las gracias, o que volvió con el pedido. */
export function PropinaDespues(d: Datos) {
  const { x, es, negocio, otra, alPedir, conPedido, avisar } = d, E2 = (a: string, b: string) => dosIdiomas(es, a, b), rep = x.repartidor;
  const [hecha, setHecha] = useState<number | null>(null), ya = x.dejada ?? hecha;
  const nota = rep ? E2(`Es para ${rep}, que ${otra ? "lo" : "te lo"} llevó: el negocio se la paga.`, `It goes to ${rep}, who delivered it: the business pays it out.`) : E2(`Es para ${negocio}, entera.`, `All of it goes to ${negocio}.`);
  const T = usePropina(d, nota, (c) => { setHecha(c); avisar(E2(`Propina de ${plata(c)} enviada`, `${plata(c)} tip sent`)); });
  if (ya != null) return <section className="lv-prop" data-propina-pedido={x.devuelta ? "devuelta" : "dejada"}><h2>{x.devuelta ? E2("Te devolvimos la propina", "We refunded the tip") : E2("Gracias por la propina", "Thanks for the tip")}</h2>
    {x.devuelta ? conPedido ? <p className="lc-gris">{E2("Volvió con el pedido, a la misma tarjeta.", "It came back with the order, to the same card.")}</p> : null : <p className="lc-gris">{E2(`Para ${rep ?? negocio}, entera.`, `All of it goes to ${rep ?? negocio}.`)}</p>}
    {x.dejada != null ? <div className="lf-caja"><div className="lf-kv"><span>{x.tarjeta ? sinPuntos(x.tarjeta) : E2("Tarjeta", "Card")}</span><b>{plata(x.dejada)}</b></div></div> : null}</section>;
  if (!x.puede) return null;
  return <section className="lv-prop" data-propina-pedido="puede"><h2>{rep ? E2(`¿Una propina para ${rep}?`, `A tip for ${rep}?`) : E2("¿Quieres dejar propina?", "Want to leave a tip?")}</h2>
    <p className="lc-gris">{nota}{alPedir ? ` ${E2(`Ya dejaste ${conCentavos(alPedir)} al pedir.`, `You already left ${conCentavos(alPedir)} when ordering.`)}` : ""}</p>{T.montos}
    {T.fila ? <>{T.fila}<button type="button" className="lc-gde" disabled={!T.listo} onClick={T.manda}>{T.va ? E2("Enviando", "Sending") : E2(`Dejar ${plata(T.c)}`, `Leave ${plata(T.c)}`)}</button></> : null}
    {x.hasta ? <p className="lf-leg">{E2(`Una por pedido, hasta el ${x.hasta.es}.`, `One per order, until ${x.hasta.en}.`)}</p> : null}{T.hojas}{T.banco}</section>;
}

/* Recién entregado, junto a quien lo llevó: el botón y «Tu entrega». Al enviarla, sigue calificar el negocio. */
export function BotonPropina({ califica, ...d }: Datos & { califica: (e: number) => void }) {
  const { x, es, negocio, alPedir } = d, E2 = (a: string, b: string) => dosIdiomas(es, a, b), q = x.repartidor!, [abierta, setAbierta] = useState(false), [hecha, setHecha] = useState<number | null>(null), ya = x.dejada ?? hecha;
  const nota = E2(`Toda es para ${q}: el negocio se la paga.`, `It all goes to ${q}: the business pays it out.`), T = usePropina(d, nota, setHecha), cierra = () => setAbierta(false), cerrarL = E2("Cerrar", "Close");
  if (x.devuelta || (ya == null && !x.puede)) return null; // devuelta: lo dice PropinaDespues
  return <><button type="button" className="lc-b2" data-propina-pedido={ya != null ? "dejada" : "puede"} disabled={ya != null} onClick={() => setAbierta(true)}>{ya != null ? E2(`Sumaste ${usd(ya)}`, `Added ${usd(ya)}`) : <><Ico n="efec" s={19} />{E2("Propina", "Tip")}</>}</button>
    {abierta || T.banco ? createPortal(<>{abierta && hecha != null ? <Hoja t={negocio} cerrarL={cerrarL} onCerrar={cierra}><p className="lv-ok"><Ico n="ok" s={19} />{E2(`${plata(hecha)} de propina`, `${plata(hecha)} tip`)}</p><Califica es={es} manda={califica} /></Hoja>
      : abierta && !T.hojas && ya == null ? <Hoja t={E2("Tu entrega", "Your delivery")} cerrarL={cerrarL} onCerrar={cierra} pie={<><button type="button" className="lc-b2" onClick={cierra}>{E2("Ahora no", "Not now")}</button><button type="button" className="lc-gde" disabled={!T.listo} onClick={T.manda}>{T.va ? E2("Enviando", "Sending") : T.c ? E2(`Enviar, con ${plata(T.c)}`, `Send, with ${plata(T.c)}`) : E2("Enviar", "Send")}</button></>}>
        <div className="lv-tip"><h3>{E2(`¿Algo más para ${q}?`, `Anything extra for ${q}?`)}</h3><p className="lc-gris">{alPedir ? `${E2(`Ya dejaste ${conCentavos(alPedir)}.`, `You already left ${conCentavos(alPedir)}.`)} ` : ""}{nota}</p>{T.montos}{T.fila}</div></Hoja> : null}
    {abierta ? T.hojas : null}{T.banco}</>, document.querySelector(".lf-raiz") ?? document.body) : null /* fuera de la tarjeta de quien lo llevó, que tiene sus propias medidas */}</>;
}
