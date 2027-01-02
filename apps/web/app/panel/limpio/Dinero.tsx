"use client";
/* Comida, panel nuevo · Cobros › Cierre del día e Informes, como en el dibujo de la tanda 2. Todo lo cuenta el servidor (lib/cierre-dia.ts), que comprueba «Cobros y plan» con la persona de la sesión;
   aquí solo se dice. Los días son los del negocio, en la hora de su ciudad. */
import { useState, type FormEvent } from "react";
import { AvanceLimpio, BotonLimpio, ChipsLimpios, CuentaLimpia, HojaAparte, IconoLimpio, PanelBloquesLimpio } from "@tolatino/ui/limpio";
import type { CierreVista, InformeVista } from "@/lib/cocina-panel";
import type { Canal } from "@/lib/cierre-dia";
import type { Ctx } from "../Panel";
import type { Res } from "../acciones";
import { diaEmpieza } from "../acciones-comida";
import { candadoPro } from "../pro-cta";
import { diaLargo } from "./Clientes";
import { usd2 } from "./nombres";

const $ = (cents: number) => (cents < 0 ? `−${usd2(-cents)}` : usd2(cents));
const mas = (d: string, n: number) => { const y = new Date(`${d}T12:00:00Z`); y.setUTCDate(y.getUTCDate() + n); return y.toISOString().slice(0, 10); };
const semana = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
const corta = (d: string, es: boolean) => { const w = new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(`${d}T12:00:00Z`)).slice(0, 3); return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${Number(d.slice(8))}`; };
const hora = (h: number) => `${h % 12 || 12} ${h % 24 > 11 ? "PM" : "AM"}`;

export function CierreDia({ c, v }: { c: Ctx; v: CierreVista }) {
  const { E2, es, d } = c, k = v.cierre, [otro, setOtro] = useState<string | null>(null), [mal, setMal] = useState<{ es: string; en: string } | null>(null);
  const ir = (dia: string) => c.nav(`/panel/${d.id}/cobros/cierre${dia === v.hoy ? "" : `?dia=${dia}`}`);
  const dias = Array.from({ length: 8 }, (_, i) => mas(v.hoy, -i)).filter((x) => !v.duenoNuevo || x >= v.duenoNuevo);
  if (!dias.includes(v.dia)) dias.push(v.dia);
  const filas = (L: [string, number, boolean?][]): [string, string, boolean?][] => L.filter((z) => z[1]).map(([l, n, b]) => [l, $(n), b]);
  const t = k.tarjeta, efectivo = k.efectivo.local + k.efectivo.repartidores.reduce((a, z) => a + z.cents, 0);
  const aparte: [string, string, boolean?][] = [
    ...filas([[E2("Propinas que dejaron después", "Tips left later"), k.propinasDespues], [E2("No lo recogieron y quedó pagado", "Not picked up, stayed paid"), k.noRecogidos.cents]]),
    ...(k.perdidos.cancelados ? [[E2("Pedidos cancelados", "Canceled orders"), String(k.perdidos.cancelados)] as [string, string]] : []),
    ...(k.perdidos.rechazados ? [[E2("Pedidos que no aceptaste", "Orders you didn’t accept"), String(k.perdidos.rechazados)] as [string, string]] : []),
    ...(k.abiertos.n ? [[E2(`Todavía abiertos: ${k.abiertos.n}`, `Still open: ${k.abiertos.n}`), $(k.abiertos.cents)] as [string, string]] : []),
  ];
  const pie = k.abiertos.n ? E2("Lo abierto no suma hasta que lo entregas.", "Open orders don’t count until you complete them.") : k.propinasDespues || k.noRecogidos.cents ? E2("Los dos montos no suman en lo vendido: ya están en lo cobrado con tarjeta.", "Both amounts are left out of sales: they’re already in what was charged by card.") : "";
  const verOtro = (e: FormEvent) => {
    e.preventDefault();
    if (!otro || !/^\d{4}-\d\d-\d\d$/.test(otro) || otro > v.hoy) return setMal({ es: "Escoge un día hasta hoy.", en: "Pick a day up to today." });
    setOtro(null); ir(otro);
  };
  const empieza = (h: number) => {
    void c.run(() => diaEmpieza(d.id, h) as Promise<Res>, E2(`Tu día empieza a las ${hora(h)}`, `Your day starts at ${hora(h)}`));
  };
  const cuantos = k.pedidos === 1 ? E2("1 pedido entregado", "1 order completed") : E2(`${k.pedidos} pedidos entregados`, `${k.pedidos} orders completed`);
  return (<div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    <ChipsLimpios corre items={[...dias.map((x) => ({ k: x, l: x === v.hoy ? E2("Hoy", "Today") : x === mas(v.hoy, -1) ? E2("Ayer", "Yesterday") : corta(x, es), on: x === v.dia, onClick: () => ir(x) })),
      ...(v.duenoNuevo ? [] : [{ k: "otro", l: E2("Otro día", "Another day"), on: false, onClick: () => { setMal(null); setOtro(v.dia); } }])]} />
    {k.hoy || v.duenoNuevo ? <div className="lm-nt"><span>{v.duenoNuevo ? E2("Salen los días desde que el negocio es tuyo.", "Shows the days since the business became yours.") : E2("Tu día sigue abierto. Esto cambia con cada pedido.", "Your day is still open. This changes with each order.")}</span></div> : null}
    <div className="lm-vt"><strong>{$(k.vendido)}</strong><p>{k.pedidos ? E2(`${cuantos}. ${diaLargo(v.dia, es)}, desde las ${hora(v.empieza)}.`, `${cuantos}. ${diaLargo(v.dia, es)}, from ${hora(v.empieza)}.`) : E2(`Ese día no vendiste. ${diaLargo(v.dia, es)}.`, `No sales that day. ${diaLargo(v.dia, es)}.`)}</p></div>
    {k.pedidos ? <CuentaLimpia filas={filas([[E2("Platos", "Items"), k.platos], [E2("Descuentos", "Discounts"), -k.descuentos], [E2("Impuesto", "Tax"), k.impuesto], ["Delivery", k.envios], [E2("Propinas", "Tips"), k.propinas], [E2("Vendido", "Sold"), k.vendido, true]])} /> : null}
    {t.cobrado ? <><h2 className="lm-st">{E2("Con tarjeta", "By card")}</h2><CuentaLimpia filas={filas([[E2("Cobrado", "Charged"), t.cobrado], [E2("Comisión", "Commission"), -t.comision], [E2("Impuesto que To’Latino le paga al estado", "Tax To’Latino pays the state"), -t.impuestoPorTi], [E2("Devuelto", "Refunded"), -t.devuelto], [E2("Comisión que vuelve", "Commission returned"), t.vuelve], [E2("Te queda", "You keep"), t.tuyo, true]])} /></> : null}
    {efectivo ? <><h2 className="lm-st">{E2("En efectivo", "In cash")}</h2><p className="lm-in">{E2("Lo que tiene que haber en la caja y lo que te entrega cada repartidor.", "What should be in the register and what each driver hands you.")}</p>
      <CuentaLimpia filas={filas([[E2("En el local", "At the restaurant"), k.efectivo.local], ...k.efectivo.repartidores.map((z): [string, number] => [z.nombre, z.cents]), [E2("En total", "Total"), efectivo, true]])} /></> : null}
    {aparte.length ? <><h2 className="lm-st">{E2("Aparte", "Listed apart")}</h2><CuentaLimpia filas={aparte} />{pie ? <p className="lm-in">{pie}</p> : null}</> : null}
    <div className="lm-es" style={{ marginTop: 14 }}><span className="lm-tx"><b>{E2("A qué hora empieza tu día", "When your day starts")}</b><p>{E2("Lo que vendes antes de esa hora cuenta en la noche anterior.", "Sales before that time count for the night before.")}</p></span>
      <select aria-label={E2("A qué hora empieza tu día", "When your day starts")} value={String(v.empieza)} disabled={c.pending} onChange={(e) => empieza(Number(e.target.value))} style={{ minHeight: 44, borderRadius: 12, font: "inherit", fontSize: 16, padding: "0 10px" }}>
        {Array.from({ length: 11 }, (_, i) => <option key={i} value={String(i)}>{hora(i)}</option>)}</select></div>
    {otro !== null ? (
      <HojaAparte l={E2("Ver otro día", "See another day")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setOtro(null)}>
        <h1 className="lm-h1">{E2("Ver otro día", "See another day")}</h1>
        <form onSubmit={verOtro} noValidate style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="lm-campo"><b>{E2("Día", "Day")}</b><input type="date" max={v.hoy} value={otro} onChange={(e) => { setMal(null); setOtro(e.target.value); }} /></label>
          {mal ? <p className="lm-mal" role="alert">{es ? mal.es : mal.en}</p> : null}
          <BotonLimpio v="primary" grande type="submit">{E2("Ver el cierre", "See end of day")}</BotonLimpio>
        </form>
      </HojaAparte>) : null}
  </div>);
}

type Corte = "hora" | "dia" | "semana" | "canal";
export function Informes({ c, v }: { c: Ctx; v: InformeVista }) {
  const { E2, es, d } = c, at = E2("Atrás", "Back"), I = v.informe, n = v.rango;
  if (!v.pro) return <PanelBloquesLimpio atras={at} bloques={[candadoPro(c, E2("Esto viene con Pro", "This comes with Pro"), E2("Mira a qué hora, qué día y cómo te compran. El cierre del día lo tienes siempre.", "See what time, what day and how people order. End of day is always included."))]} />;
  if (!I) return null;
  const pedidos = (k: number) => `${k} ${k === 1 ? E2("pedido", "order") : E2("pedidos", "orders")}`;
  const chips = <ChipsLimpios items={[[1, E2("Hoy", "Today")] as const, [7, E2("7 días", "7 days")] as const, [30, E2("30 días", "30 days")] as const, [90, E2("90 días", "90 days")] as const].map(([k, l]) => ({ k: String(k), l, on: n === k, onClick: () => c.nav(`/panel/${d.id}/cobros/informes${k === 7 ? "" : `?rango=${k}`}`) }))} />;
  const t = I.total.cents, a = I.anterior.cents, dif = a ? Math.round((t / a - 1) * 100) : 0;
  const antes = n === 1 ? E2("ayer", "yesterday") : E2(`los ${n} días de antes`, `the ${n} days before`);
  const compara = !I.total.pedidos ? "" : !a ? (n === 1 ? E2("Ayer no vendiste.", "No sales yesterday.") : E2(`Sin ventas en ${antes}.`, `No sales in ${antes}.`))
    : dif ? (dif > 0 ? E2(`${dif}% más que ${antes}, con ${$(a)}.`, `${dif}% more than ${antes}, with ${$(a)}.`) : E2(`${-dif}% menos que ${antes}, con ${$(a)}.`, `${-dif}% less than ${antes}, with ${$(a)}.`)) : E2(`Igual que ${antes}.`, `Same as ${antes}.`);
  const cortes: [Corte, string][] = [["hora", E2("Por hora", "By hour")], ...(n > 1 && n < 90 ? [["dia", E2("Por día", "By day")] as [Corte, string]] : []), ...(n > 1 ? [["semana", E2("Por día de la semana", "By weekday")] as [Corte, string]] : []), ["canal", E2("Recoger o delivery", "Pickup or delivery")]];
  const corte: Corte = cortes.some((z) => z[0] === c.ui.corte) ? (c.ui.corte as Corte) : "hora";
  const DIAS = [E2("Domingo", "Sunday"), E2("Lunes", "Monday"), E2("Martes", "Tuesday"), E2("Miércoles", "Wednesday"), E2("Jueves", "Thursday"), E2("Viernes", "Friday"), E2("Sábado", "Saturday")];
  // Los canales que el dibujo no nombra (otro día, Fogón, semana, camión) llevan el nombre que ya tienen en el panel.
  const CANAL: Record<Canal, string> = { recoger: E2("Recoger", "Pickup"), domicilio: "Delivery", encargo: E2("Encargos", "Advance orders"), otro_dia: E2("Pedidos para otro día", "Orders for another day"), fogon: "Fogón", semana: E2("Comida por semana", "Weekly meals"), camion: E2("Tus paradas", "Your stops") };
  const L = corte === "hora" ? I.porHora.filter((x) => x.pedidos).map((x) => ({ k: String(x.hora), l: hora(x.hora), x }))
    : corte === "dia" ? [...I.porDia].reverse().map((x) => ({ k: x.dia, l: x.dia === I.hasta ? E2("Hoy", "Today") : corta(x.dia, es), x }))
    : corte === "semana" ? [1, 2, 3, 4, 5, 6, 0].map((i) => ({ k: String(i), l: DIAS[i]!, x: I.porDiaSemana[i]! }))
    : I.porCanal.map((x) => ({ k: x.canal, l: CANAL[x.canal], x }));
  const max = Math.max(1, ...L.map((z) => z.x.cents));
  return (<div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
    {chips}
    <div className="lm-vt"><strong>{$(t)}</strong>
      {I.total.pedidos ? <p>{E2(`${pedidos(I.total.pedidos)}, ${$(I.promedio)} cada uno en promedio.`, `${pedidos(I.total.pedidos)}, ${$(I.promedio)} each on average.`)}{I.devuelto ? E2(` Devolviste ${$(I.devuelto)}.`, ` You refunded ${$(I.devuelto)}.`) : ""}</p> : null}
      {compara ? <p>{compara}</p> : null}</div>
    {!I.total.pedidos ? <div className="lm-vac"><IconoLimpio k="cobros" n={64} /><b>{E2("No hay ventas en estas fechas", "No sales on these dates")}</b><p>{E2("Cuando cierres un pedido, sale aquí.", "When you complete an order, it shows here.")}</p></div> : (<>
      <h2 className="lm-st">{E2("Cuándo y cómo te compran", "When and how people order")}</h2>
      <ChipsLimpios items={cortes.map(([k, l]) => ({ k, l, on: corte === k, onClick: () => c.setUi({ corte: k }) }))} />
      <div role="list">{L.map((z) => (
        <div key={z.k} role="listitem" style={{ padding: "10px 0" }}>
          <div className="lm-fl"><b>{z.l}</b><p className="lm-in">{z.x.pedidos ? `${$(z.x.cents)}, ${pedidos(z.x.pedidos)}` : E2("Nada", "None")}</p></div>
          {z.x.cents ? <AvanceLimpio quieto pct={(z.x.cents / max) * 100} /> : null}
        </div>))}</div>
      {corte === "hora" ? <p className="lm-in">{E2("La hora en que te hicieron el pedido.", "The time the order was placed.")}</p> : null}
    </>)}
  </div>);
}
