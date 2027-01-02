"use client";
/* Comida, panel nuevo · Clientes: las fichas, como en el dibujo de la tanda 2. La lista y cada ficha las arma el servidor (lib/clientes-comida.ts), que comprueba «Clientes» con la persona de la sesión.
   La búsqueda no va a la dirección: lleva nombres. Los días son los de la ciudad del negocio (d.hoy.tz). */
import { useEffect, useRef, useState } from "react";
import { BotonLimpio, ChipsLimpios, HojaAparte, IconoLimpio, PanelBloquesLimpio, Trazo } from "@tolatino/ui/limpio";
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { ClienteFicha, ClienteFila } from "@/lib/clientes-comida";
import type { ListaClientes } from "@/lib/cocina-panel";
import type { Ctx } from "../Panel";
import type { Res } from "../acciones";
import { abre } from "@/lib/equipo-partes";
import { clienteLeer, clientesLeer, notaCliente } from "../acciones-comida";
import { usd2 } from "./nombres";

const NOTA = 300;
const reloj = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${h! % 12 || 12}:${String(m).padStart(2, "0")} ${h! > 11 ? "PM" : "AM"}`; };
/* El día en la ciudad del negocio («2027-01-02»), y dicho como en el dibujo: «Sábado 26 de diciembre». */
const diaEn = (tz: string, iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
export const diaLargo = (ymd: string, es: boolean) => {
  const P = Object.fromEntries(new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).formatToParts(new Date(`${ymd}T12:00:00Z`)).map((p) => [p.type, p.value]));
  const w = P.weekday!.charAt(0).toUpperCase() + P.weekday!.slice(1);
  return es ? `${w} ${P.day} de ${P.month}` : `${w}, ${P.month} ${P.day}`;
};

export default function ClientesLimpio({ c, lista, tabs }: { c: Ctx; lista: ListaClientes; tabs: (Bloque | null)[] }) {
  const { E2, es, d } = c, at = E2("Atrás", "Back");
  const [q, setQ] = useState(""), [orden, setOrden] = useState("ultima"), [otra, setOtra] = useState<ListaClientes | null>(null), [abierta, setAbierta] = useState<ClienteFila | null>(null), turno = useRef(0);
  const L = otra ?? lista, filtra = !!q.trim() || orden !== "ultima";
  // Buscar y ordenar los hace el servidor (la lista viene por páginas). Solo cuenta la respuesta de lo último que se pidió.
  const pide = async (antes: string | null, sigue: ListaClientes | null) => {
    const n = ++turno.current, r = await clientesLeer(d.id, { q, orden, antes });
    if (n !== turno.current || !r) return;
    setOtra(sigue ? { ...r, filas: [...sigue.filas, ...r.filas] } : r);
  };
  useEffect(() => {
    if (!filtra) { turno.current++; setOtra(null); return; }
    const t = setTimeout(() => { void pide(null, null); }, 300);
    return () => clearTimeout(t);
  }, [q, orden, lista]); // eslint-disable-line react-hooks/exhaustive-deps
  const linea = (x: ClienteFila) => {
    const dia = diaEn(d.hoy.tz, x.ultima), hoy = dia === d.hoy.fecha, cuando = hoy ? E2("hoy", "today") : es ? diaLargo(dia, true).toLowerCase() : diaLargo(dia, false);
    return `${x.pedidos} ${x.pedidos === 1 ? E2("pedido", "order") : E2("pedidos", "orders")}, ${usd2(x.gastado)}. ${E2("El último,", "Last one:")} ${cuando}.${x.conNota ? ` ${E2("Con nota.", "Has a note.")}` : ""}`;
  };
  const vacia = !L.filas.length;
  const filas: Bloque = { type: "rows", items: L.filas.map((x) => ({ key: x.id, t: x.quien, s: linea(x), imgIni: x.quien.charAt(0), chev: true, onClick: () => setAbierta(x) })) };
  return (<div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <div className="lm-cb"><div><h1 className="lm-h1">{E2("Clientes", "Clients")}</h1></div></div>
    <PanelBloquesLimpio bloques={tabs} atras={at} />
    {L.duenoNuevo ? <div className="lm-nt"><span>{E2("Salen los que te han comprado desde que el negocio es tuyo. Los de antes, con sus notas, no salen.", "Shows people who ordered since the business became yours. Earlier ones, and their notes, don’t show.")}</span></div> : null}
    {lista.filas.length ? (<>
      <PanelBloquesLimpio atras={at} bloques={[{ type: "search", val: q, ph: E2("Buscar por nombre", "Search by name"), onChange: (v) => setQ(v.slice(0, 40)), onClear: () => setQ("") }]} />
      <ChipsLimpios items={([["ultima", E2("Más reciente", "Most recent")], ["pedidos", E2("Más pedidos", "Most orders")], ["gastado", E2("Más gastado", "Top spend")]] as const).map(([k, l]) => ({ k, l, on: orden === k, onClick: () => setOrden(k) }))} />
    </>) : null}
    {vacia ? <div className="lm-vac"><IconoLimpio k="gente" n={64} />
      <b>{q.trim() ? E2(`Nadie con «${q.trim()}»`, `No one named “${q.trim()}”`) : E2("Todavía no tienes clientes", "No customers yet")}</b>
      <p>{q.trim() ? E2("Busca por el nombre, como sale en el pedido.", "Search by name, as it shows on the order.") : E2("Cuando entregues tu primer pedido, sale aquí.", "When you complete your first order, it shows here.")}</p></div>
      : <PanelBloquesLimpio bloques={[filas]} atras={at} />}
    {L.mas ? <BotonLimpio onClick={() => { void pide(L.mas, L); }}>{E2("Ver más", "See more")}</BotonLimpio> : null}
    {abierta ? <Ficha key={abierta.id} c={c} fila={abierta} cerrar={() => setAbierta(null)} guardada={() => { if (filtra) void pide(null, null); }} /> : null}
  </div>);
}

function Ficha({ c, fila, cerrar, guardada }: { c: Ctx; fila: ClienteFila; cerrar: () => void; guardada: () => void }) {
  const { E2, es, d } = c, at = E2("Atrás", "Back");
  const [f, setF] = useState<ClienteFicha | null | undefined>(undefined), [nota, setNota] = useState<string | null>(null), [mal, setMal] = useState<{ es: string; en: string } | null>(null);
  useEffect(() => { let vivo = true; void clienteLeer(d.id, fila.id).then((x) => { if (vivo) setF(x); }); return () => { vivo = false; }; }, [d.id, fila.id]);
  const escrita = f?.nota ?? "", v = nota ?? escrita, n = [...v.trim()].length, cambio = nota !== null && v.trim() !== escrita, larga = n > NOTA;
  const guarda = () => {
    if (larga || !f) return;
    let bien = false;
    const t = v.trim();
    void c.run(async () => { const r = await notaCliente(d.id, fila.id, t); if (!r.ok) { setMal(r.mensaje); return { ok: true } as Res; } bien = true; setF({ ...f, nota: t || null }); setNota(null); guardada(); return r; },
      () => (bien ? (t ? E2("Nota guardada", "Note saved") : E2("Quitaste la nota", "Note removed")) : undefined));
  };
  const veces = (k: number) => `${k} ${k === 1 ? E2("vez", "time") : E2("veces", "times")}`;
  // «Escribirle» solo si la conversación de un pedido suyo sigue abierta (lo dice el servidor): lleva a ella; aquí no se abre ninguna.
  const escribir = f?.hilo ? <BotonLimpio v="primary" grande onClick={() => { cerrar(); c.nav(`/panel/${d.id}/mensajes?det=msg:${f.hilo}`); }}>{E2("Escribirle", "Message")}</BotonLimpio> : undefined;
  const verPedido = (numero: string) => { cerrar(); c.nav(`/panel/${d.id}/hoy/pedidos?det=ped:${numero}`); };
  return (
    <HojaAparte l={fila.quien} titulo={fila.quien} cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar} pie={escribir}>
      {f === null ? <p className="lm-mal" role="alert">{E2("Ese cliente no está en tu lista.", "That client isn’t on your list.")}</p> : null}
      {f ? (<>
        <div className="lm-kd">{([[String(f.pedidos), E2("Pedidos", "Orders")], [usd2(f.gastado), E2("Ha gastado", "Spent")],
          [f.cadaDias ? `${f.cadaDias} ${f.cadaDias === 1 ? E2("día", "day") : E2("días", "days")}` : "—", E2("Entre pedidos", "Between orders")]] as const).map(([v2, l]) => <div key={l}><b>{v2}</b><p>{l}</p></div>)}</div>
        {f.ahora.length ? <div className="lm-ahora"><b className="lm-cp">{E2("Lo que tiene contigo ahora", "Open with you now")}</b>{f.ahora.map((x) => {
          const puede = abre(d, "ord"), linea = x.modo === "delivery" ? `Delivery${x.mi != null ? `, ${x.mi} mi` : ""}` : `${E2("Recoger", "Pickup")}${x.listo ? `, ${reloj(x.listo)}` : ""}`;
          return <button key={x.numero} type="button" className="lm-qo" disabled={!puede} onClick={() => verPedido(x.numero)}><span className="lm-tx"><b>{es ? x.texto.es : x.texto.en || x.texto.es}</b><p>{linea}</p></span><b>{usd2(x.cents)}</b>{puede ? <Trazo d="sigue" /> : null}</button>;
        })}</div> : null}
        <PanelBloquesLimpio atras={at} bloques={[{ type: "field", area: true, max: 1000, k: E2("Nota para tu equipo", "Note for your team"), ph: E2("Le gusta sin sal", "Likes it without salt"), val: v, onChange: (x) => { setMal(null); setNota(x); } }]} />
        <div className="lm-fl" style={{ alignItems: "center" }}><p className="lm-in">{E2(`${n} de ${NOTA} letras`, `${n} of ${NOTA} characters`)}</p>{cambio ? <BotonLimpio disabled={c.pending || larga} onClick={guarda}>{E2("Guardar nota", "Save note")}</BotonLimpio> : null}</div>
        {larga ? <p className="lm-mal" role="alert">{E2(`La nota va hasta ${NOTA} letras.`, `The note goes up to ${NOTA} characters.`)}</p> : null}
        {mal ? <p className="lm-mal" role="alert">{es ? mal.es : mal.en}</p> : null}
        <p className="lm-in">{E2("La ve tu equipo. Tu cliente no la ve en tu página, pero sale en el archivo de sus datos si lo pide.", "Your team sees it. Your customer doesn’t see it on your page, but it’s in their data file if they ask for it.")}</p>
        {f.favoritos.length ? <div><b className="lm-cp">{E2("Lo que más pide", "Orders most")}</b>{f.favoritos.map((x, i) => <div key={i} className="lm-li"><span>{es ? x.nombre.es : x.nombre.en || x.nombre.es}</span><span>{veces(x.veces)}</span></div>)}</div> : null}
        {f.ultimos.length ? <div><b className="lm-cp">{E2("Sus últimos pedidos", "Latest orders")}</b>{f.ultimos.map((x) => {
          // Lo cancelado, rechazado o vencido no llegó a venderse: sin monto.
          const no = x.estado === "cancelled" || x.estado === "declined" || x.estado === "expired", dia = diaEn(d.hoy.tz, x.at);
          return <div key={x.numero} className="lm-li"><span>{dia === d.hoy.fecha ? E2("Hoy", "Today") : diaLargo(dia, es)}<small>{no ? E2("Cancelado", "Canceled") : x.modo === "delivery" ? "Delivery" : E2("Recoger", "Pickup")}</small></span><span>{no ? "" : usd2(x.cents)}</span></div>;
        })}</div> : null}
      </>) : null}
    </HojaAparte>);
}
