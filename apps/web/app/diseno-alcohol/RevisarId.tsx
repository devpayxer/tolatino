"use client";
/* Alcohol (9al-4, §7.4 y §4.3) · REVISAR LA IDENTIFICACIÓN: la hace el repartidor en la puerta («Llegué») o el equipo del negocio en el mostrador (antes de «Lo recogió»).
   Compuesto con DATOS DE EJEMPLO (solo /diseno-alcohol; nada llama al servidor). Quien revisa TECLEA la fecha de nacimiento y el vencimiento del ID; el servidor compara y
   descarta la fecha: solo queda si tiene 21 o más (F3). Sin escáner de ID (no va en la v1) y sin botón para saltarse un «no».
   Piezas: PanelBloques (field, chips, rows con interruptor, note, acts, kv), HelpReasonList, OrderTracker, InfoCard, Tag, Button. El campo de fecha es el `field` del
   panel (texto con teclado numérico): el sistema no tiene un campo de fecha propio (plan §7.5 #1). */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useState, type ComponentType } from "react";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, Tag, InfoCard, HelpReasonList, OrderTracker, Icon } = UI as unknown as Record<"Button" | "Tag" | "InfoCard" | "HelpReasonList" | "OrderTracker" | "Icon", ComponentType<any>>;
const nada = () => undefined;
const dos = (desk: boolean) => (desk ? "repeat(2,minmax(0,1fr))" : undefined);
const Bq = ({ B }: { B: Bloque[] }) => <PanelBloques bloques={B} h1={22} />;
const caja = "rounded-[18px] border border-ink/[.07] bg-white";

/* Los siete resultados que no entregan, con lo que la app le da a quien revisa para decirle a la persona. */
const NO = (L: { E2: (a: string, b: string) => string }, mostrador = false) => {
  const fin = mostrador ? L.E2("El alcohol se queda en la tienda.", "The alcohol stays in the store.") : L.E2("Voy a regresar el pedido a la tienda.", "I will take the order back to the store.");
  return [
  { v: "sin_id", icon: "ban", t: L.E2("No tiene identificación", "Has no ID"), dec: L.E2(`No puedo entregar alcohol sin una identificación vigente. ${fin}`, `I can’t hand over alcohol without a valid ID. ${fin}`) },
  { v: "menor", icon: "shield", t: L.E2("Es menor de 21", "Is under 21"), dec: L.E2(`Solo puedo entregar alcohol a personas de 21 años o más. ${fin}`, `I can only hand over alcohol to people aged 21 or older. ${fin}`) },
  { v: "id_vencida", icon: "clock", t: L.E2("La identificación está vencida", "The ID is expired"), dec: L.E2(`Su identificación está vencida y no puedo aceptarla. ${fin}`, `Your ID is expired and I can’t accept it. ${fin}`) },
  { v: "no_coincide", icon: "users", t: L.E2("La foto o el nombre no coinciden", "The photo or name does not match"), dec: L.E2(`El nombre o la foto no coinciden con el pedido. ${fin}`, `The name or photo does not match the order. ${fin}`) },
  { v: "tomado", icon: "warning", t: L.E2("La persona parece estar tomada", "The person appears intoxicated"), dec: L.E2(`No puedo entregar alcohol en este momento. ${fin}`, `I can’t hand over alcohol right now. ${fin}`) },
  { v: "se_nego", icon: "close", t: L.E2("Se negó a mostrar la identificación", "Refused to show ID"), dec: L.E2(`Sin ver su identificación no puedo entregar el alcohol. ${fin}`, `Without seeing your ID I can’t hand over the alcohol. ${fin}`) },
  { v: "no_esta", icon: "home", t: L.E2("No hay nadie que reciba", "No one is there to receive it"), dec: L.E2("", "") },
  ];
};

/* ── El formulario: tipo de ID, fecha de nacimiento, vencimiento y tres confirmaciones ── */
/* La fecha se escribe como MM/DD/YYYY: la «/» se pone sola (la maqueta lo hace con estado; el bloque field no trae máscara ni autocompletar). */
const fmtFecha = (v: string) => { const d = v.replace(/\D/g, "").slice(0, 8); return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };
const fechaReal = (t: string) => { if (!/^\d{2}\/\d{2}\/\d{4}$/.test(t)) return false; const [m, d, y] = t.split("/").map(Number) as [number, number, number]; return m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate() && y >= 1900; };
function Formulario({ es, desk, donde, invalida }: Ctx & { donde: "puerta" | "mostrador"; invalida?: boolean }) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) }, mostrador = donde === "mostrador";
  const [nac, setNac] = useState(invalida ? "02/31/1990" : "08/22/1990"), [ven, setVen] = useState(invalida ? "08/22/19" : "08/22/2028");
  const malaNac = !fechaReal(nac), malaVen = !fechaReal(ven), mala = malaNac || malaVen;
  const ph = L.E2("MM/DD/AAAA", "MM/DD/YYYY");
  const B: Bloque[] = [
    { type: "head", onBack: nada, eye: `${mostrador ? L.E2("MOSTRADOR", "COUNTER") : L.E2("2 · ENTREGAR", "2 · DELIVER")} · M-2041 · 21+`, t: L.E2("Revisar identificación", "Check ID"), s: mostrador ? L.E2("Pide la identificación a quien recoge y mírala antes de entregar. Escribe lo que ves.", "Ask the pickup person for ID and look at it before handing over. Enter what you see.") : L.E2("Pide la identificación a quien recibe y mírala antes de entregar. Escribe lo que ves.", "Ask the person receiving for ID and look at it before handing over. Enter what you see.") },
    { type: "note", tone: "ink", icon: "shield", t: mostrador ? L.E2("Yaritza Vargas · 1 artículo con 21+ · Cerveza Presidente · 6 pack", "Yaritza Vargas · 1 item with 21+ · Cerveza Presidente · 6 pack") : L.E2("Entrega a Yaritza Vargas · 1 artículo con 21+ · Cerveza Presidente · 6 pack", "Delivery to Yaritza Vargas · 1 item with 21+ · Cerveza Presidente · 6 pack") },
    { type: "chips", k: L.E2("TIPO DE IDENTIFICACIÓN", "TYPE OF ID"), items: [[L.E2("Licencia de conducir", "Driver’s license"), true], [L.E2("ID estatal", "State ID"), false], [L.E2("Pasaporte", "Passport"), false], [L.E2("ID militar", "Military ID"), false], [L.E2("Otra", "Other"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
    { type: "field", k: L.E2("FECHA DE NACIMIENTO, COMO DICE LA ID", "DATE OF BIRTH, AS ON THE ID"), val: nac, onChange: (v: string) => setNac(fmtFecha(v)), ph, max: 10, help: L.E2("La compara el servidor y se descarta: solo queda si tiene 21 o más.", "The server compares it and discards it: only whether the person is 21 or older is kept.") },
    { type: "field", k: L.E2("VENCIMIENTO DE LA ID", "ID EXPIRY DATE"), val: ven, onChange: (v: string) => setVen(fmtFecha(v)), ph, max: 10 },
    ...(mala ? [{ type: "note", tone: "danger", icon: "warning", t: malaNac ? L.E2("La fecha de nacimiento no existe. Revísala contra la identificación.", "The date of birth does not exist. Check it against the ID.") : L.E2("Falta parte del vencimiento: escribe mes, día y los cuatro números del año.", "Part of the expiry date is missing: enter month, day and the four digits of the year.") } as Bloque] : []),
    { type: "rows", k: L.E2("CONFIRMA CON TUS OJOS", "CONFIRM WITH YOUR OWN EYES"), cols: dos(desk), items: [
      { key: "f", icon: "users", t: L.E2("La foto es de la persona", "The photo is of the person"), compact: true, tgOn: true, onTg: nada },
      { key: "n", icon: "edit", t: L.E2("El nombre es el del pedido", "The name is the one on the order"), s: L.E2("Yaritza Vargas", "Yaritza Vargas"), compact: true, tgOn: true, onTg: nada },
      { key: "s", icon: "shield", t: L.E2("No se ve tomada", "Does not appear intoxicated"), compact: true, tgOn: true, onTg: nada }] },
    { type: "acts", items: [{ l: L.E2("Revisar", "Check"), v: "primary", icon: "check", off: mala, onClick: nada }, { l: L.E2("No puedo entregarlo", "I can’t hand it over"), v: "secondary", onClick: nada }] },
    { type: "note", tone: "info", icon: "lock", t: L.E2("El servidor decide con lo que escribes. No hay forma de saltarse un «no». Esta revisión queda registrada con la hora y el lugar.", "The server decides from what you enter. There is no way to skip a “no”. This check is recorded with time and place.") },
  ];
  return <Bq B={B} />;
}

/* ── Resultado: «Puedes entregar» o «No entregues» ── */
function Resultado({ es, desk, ok, donde }: Ctx & { ok: boolean; donde: "puerta" | "mostrador" }) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) }, mostrador = donde === "mostrador", m = NO(L, mostrador)[1]!;
  const B: Bloque[] = ok ? [
    { type: "head", onBack: nada, eye: `${mostrador ? L.E2("MOSTRADOR", "COUNTER") : L.E2("2 · ENTREGAR", "2 · DELIVER")} · M-2041`, t: L.E2("Puedes entregar", "You can hand it over"), s: L.E2("La revisión salió bien.", "The check passed.") },
    { type: "note", tone: "ok", icon: "check", t: L.E2("Tiene 21 o más, la identificación está vigente y el nombre coincide.", "Is 21 or older, the ID is valid and the name matches.") },
    { type: "kv", cols: 2, items: [{ k: L.E2("EDAD", "AGE"), v: L.E2("21 o más", "21 or older"), fg: "var(--tl-open-text)" }, { k: L.E2("IDENTIFICACIÓN", "ID"), v: L.E2("Vigente", "Valid"), fg: "var(--tl-open-text)" }, { k: L.E2("NOMBRE", "NAME"), v: L.E2("Coincide", "Matches"), fg: "var(--tl-open-text)" }, { k: L.E2("REGISTRADA", "RECORDED"), v: L.E2("Hoy 7:19 PM", "Today 7:19 PM") }] },
    { type: "acts", items: [{ l: mostrador ? L.E2("Lo recogió", "Picked up") : L.E2("Entregado", "Delivered"), v: "primary", icon: "check", onClick: nada }] },
  ] : [
    { type: "head", onBack: nada, eye: `${mostrador ? L.E2("MOSTRADOR", "COUNTER") : L.E2("2 · ENTREGAR", "2 · DELIVER")} · M-2041`, t: L.E2("No entregues", "Do not hand it over"), s: m.t },
    { type: "note", tone: "danger", icon: "lock", t: mostrador ? L.E2("El alcohol no se entrega. La revisión queda registrada con la hora y quién la hizo.", "The alcohol is not handed over. The check is recorded with the time and who did it.") : L.E2("El alcohol no se entrega. La revisión queda registrada con la hora y el lugar.", "The alcohol is not handed over. The check is recorded with the time and place.") },
    { type: "rows", k: L.E2("LO QUE PUEDES DECIRLE", "WHAT YOU CAN SAY"), items: [{ key: "d", icon: "chat", t: `“${m.dec}”`, s: mostrador ? L.E2("No hace falta discutir. Si insiste, llama a tu encargado.", "No need to argue. If they insist, call your manager.") : L.E2("No hace falta discutir. Si insiste, aléjate y avisa a Soporte.", "No need to argue. If they insist, step away and tell Support."), compact: true, chev: false }] },
    { type: "acts", items: [mostrador ? { l: L.E2("Dejar el alcohol en la tienda", "Keep the alcohol in the store"), v: "primary", icon: "bag", onClick: nada } : { l: L.E2("Volver a la tienda", "Back to the store"), v: "primary", icon: "pin", onClick: nada }, { l: L.E2("Escribir a Soporte", "Message Support"), v: "secondary", icon: "chat", onClick: nada }] },
  ];
  return <Bq B={B} />;
}

/* ── No se puede entregar: el motivo (los siete) ── */
function Motivo({ es }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div className="flex flex-col gap-3">
      <Bq B={[{ type: "head", onBack: nada, eye: `${L.E2("2 · ENTREGAR", "2 · DELIVER")} · M-2041`, t: L.E2("No se puede entregar", "It can’t be handed over"), s: L.E2("Elige qué pasó. La app te da lo que decirle al cliente.", "Choose what happened. The app gives you what to tell the customer.") }]} />
      <HelpReasonList items={NO(L).map((x) => ({ icon: x.icon, label: x.t, sub: x.dec || undefined, danger: x.v === "tomado" || x.v === "menor", onClick: nada }))} />
      <Bq B={[{ type: "note", tone: "info", icon: "shield", t: L.E2("Elijas el motivo que elijas, el pedido vuelve a la tienda y se cierra como «Devuelto».", "Whichever reason you choose, the order goes back to the store and closes as “Returned”.") }]} />
    </div>);
}

/* ── Volver a la tienda ── */
function Vuelta({ es }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div className="flex flex-col gap-3">
      <Bq B={[{ type: "head", onBack: nada, eye: `${L.E2("DEVUELTO", "RETURNED")} · M-2041`, t: L.E2("Llévalo de vuelta a la tienda", "Take it back to the store"), s: L.E2("Mercado La Quisqueya · 140 W Broad St, Hazleton", "La Quisqueya Market · 140 W Broad St, Hazleton"),
        act: { l: L.E2("Navegar", "Navigate"), v: "secondary", icon: "pin", onClick: nada } }]} />
      <div className={`${caja} p-4`}><OrderTracker steps={[{ label: L.E2("Recogido en la tienda", "Picked up at the store"), time: "7:05 PM", state: "done" }, { label: L.E2("Sin identificación: no se entregó", "No ID: not handed over"), time: "7:21 PM", state: "done" }, { label: L.E2("De vuelta a la tienda", "Back to the store"), time: L.E2("Ahora", "Now"), state: "current" }, { label: L.E2("La tienda confirma que volvió", "The store confirms it came back"), time: "", state: "next" }]} /></div>
    </div>);
}

/* ── Oferta y pedido: etiqueta «21+ · revisa identificación» ── */
function Oferta({ es, sin }: Ctx & { sin?: boolean }) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div className="flex flex-col gap-3">
      <Bq B={[{ type: "head", eye: L.E2("INICIO · PEDIDOS", "HOME · ORDERS"), t: sin ? L.E2("Pedidos", "Orders") : L.E2("Un pedido para ti", "An order for you"), s: sin ? undefined : L.E2("Mercado La Quisqueya · 1.8 mi", "La Quisqueya Market · 1.8 mi") }]} />
      {sin ? (
        <InfoCard label={L.E2("PEDIDOS CON ALCOHOL", "ALCOHOL ORDERS")}>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2"><Tag tone="danger">{L.E2("CONSTANCIA VENCIDA", "CERTIFICATE EXPIRED")}</Tag></div>
            <div className="text-[13px] font-bold leading-[1.4]">{L.E2("No ves pedidos con alcohol", "You don’t see alcohol orders")}</div>
            <div className="text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{L.E2("Tu constancia RAMP venció el 30 nov 2026. Pídele a tu negocio que suba la renovada. Los demás pedidos siguen llegando igual.", "Your RAMP certificate expired Nov 30, 2026. Ask your business to upload the renewal. All other orders keep arriving.")}</div>
          </div>
        </InfoCard>) : (
        <InfoCard label={L.E2("PEDIDO NUEVO", "NEW ORDER")}>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2"><Tag tone="ink">21+</Tag><span className="text-[12.5px] font-bold">{L.E2("Revisa identificación al entregar", "Check ID when you hand it over")}</span></div>
            <div className="flex items-start gap-3"><span className="grid pt-0.5"><Icon name="pin" size={16} color="var(--tl-ink)" /></span><div className="min-w-0"><div className="text-[13.5px] font-bold">{L.E2("Recoges en Mercado La Quisqueya", "Pick up at La Quisqueya Market")}</div><div className="text-[12.5px] font-medium text-ink/[.72]">{L.E2("Entregas en 214 N Wyoming St", "Deliver to 214 N Wyoming St")}</div></div></div>
            <div className="flex items-center justify-between"><span className="font-display text-[22px] font-extrabold tracking-[-0.03em]">{usd(950)}</span><span className="font-mono text-[10px] font-bold tracking-[0.12em] text-ink/60">{L.E2("2.4 MI · 14 MIN", "2.4 MI · 14 MIN")}</span></div>
            <div className="text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{L.E2("Se entrega en mano, nunca en la puerta, a una persona de 21 o más. Si no hay identificación, lo regresas a la tienda.", "Handed over in person, never at the door, to a person aged 21 or older. If there is no ID, you take it back to the store.")}</div>
            <div className="flex gap-2"><Button variant="primary" block onClick={nada}>{L.E2("Aceptar", "Accept")}</Button><Button variant="secondary" block onClick={nada}>{L.E2("Rechazar", "Decline")}</Button></div>
          </div>
        </InfoCard>)}
    </div>);
}

/* ── Mi cuenta › constancia RAMP (la sube el negocio) ── */
function Constancia({ es }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div className="flex flex-col gap-3">
      <Bq B={[{ type: "head", eye: L.E2("PERFIL", "PROFILE"), t: L.E2("Constancia RAMP", "RAMP certificate"), s: L.E2("La necesitas para llevar pedidos con alcohol.", "You need it to carry alcohol orders.") }]} />
      <InfoCard label={L.E2("TU CONSTANCIA", "YOUR CERTIFICATE")}>
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2"><Tag tone="signal">{L.E2("VIGENTE", "CURRENT")}</Tag></div>
          {([[L.E2("VENCE", "EXPIRES"), L.E2("14 sep 2027", "Sep 14, 2027")], [L.E2("LA SUBIÓ", "UPLOADED BY"), "Mercado La Quisqueya"]] as [string, string][]).map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{k}</span><span className="text-[13.5px] font-bold">{v}</span></div>))}
          <div className="text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{L.E2("Tu negocio la sube y To’Latino la revisa. Te avisamos antes de que venza.", "Your business uploads it and To’Latino reviews it. We tell you before it expires.")}</div>
        </div>
      </InfoCard>
    </div>);
}

/* ── Sin señal ── */
function SinSenal({ es }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return <Bq B={[{ type: "head", eye: `${L.E2("2 · ENTREGAR", "2 · DELIVER")} · M-2041 · 21+`, t: L.E2("Sin señal", "No signal"), s: L.E2("Mercado La Quisqueya → 214 N Wyoming St", "La Quisqueya Market → 214 N Wyoming St") },
    { type: "note", tone: "danger", icon: "wifi", t: L.E2("La identificación no se puede revisar sin señal. No entregues el alcohol hasta que vuelva: el pedido espera.", "ID can’t be checked without a signal. Do not hand over the alcohol until it is back: the order waits.") },
    { type: "acts", items: [{ l: L.E2("Reintentar", "Try again"), v: "primary", icon: "check", onClick: nada }, { l: L.E2("Llamar a Soporte", "Call Support"), v: "secondary", icon: "phone", onClick: nada }] }]} />;
}

const mk = (id: string, donde: Pantalla["donde"], grupo: string, es: string, en: string, que: string, v: Pantalla["v"]): Pantalla => ({ id, donde, grupo, es, en, que, v });
export const REVISAR_ALC: Pantalla[] = [
  mk("rep-oferta", "repartidor", "Repartidor", "Repartidor · Oferta con «21+ · revisa identificación»", "Driver · Offer with “21+ · check ID”", "La oferta que dice que habrá revisión y qué pasa sin identificación.", (c) => <Oferta {...c} />),
  mk("rep-oferta-sin-ramp", "repartidor", "Repartidor", "Repartidor · Sin constancia RAMP no ve pedidos con alcohol", "Driver · Without a RAMP certificate no alcohol orders", "Por qué no recibe pedidos con alcohol y qué hacer.", (c) => <Oferta {...c} sin />),
  mk("rep-revisar-id", "repartidor", "Repartidor", "Repartidor · Llegué › Revisar identificación", "Driver · I’m here › Check ID", "Tipo de ID, fecha de nacimiento, vencimiento y tres confirmaciones.", (c) => <Formulario {...c} donde="puerta" />),
  mk("rep-revisar-id-invalida", "repartidor", "Repartidor", "Repartidor · Revisar identificación › fecha inválida", "Driver · Check ID › invalid date", "El 31 de febrero y un vencimiento a medias: aviso y Revisar apagado.", (c) => <Formulario {...c} donde="puerta" invalida />),
  mk("rep-resultado-ok", "repartidor", "Repartidor", "Repartidor · Resultado: Puedes entregar", "Driver · Result: You can hand it over", "La revisión salió bien; se enciende «Entregado».", (c) => <Resultado {...c} ok donde="puerta" />),
  mk("rep-resultado-no", "repartidor", "Repartidor", "Repartidor · Resultado: No entregues", "Driver · Result: Do not hand it over", "Un «no» (aquí, menor de 21) con el texto que decirle a la persona.", (c) => <Resultado {...c} ok={false} donde="puerta" />),
  mk("rep-motivo", "repartidor", "Repartidor", "Repartidor · No se puede entregar: los siete motivos", "Driver · It can’t be handed over: the seven reasons", "Cada motivo con lo que decirle al cliente; ninguno cobra al repartidor.", (c) => <Motivo {...c} />),
  mk("rep-vuelta", "repartidor", "Repartidor", "Repartidor · Volver a la tienda", "Driver · Back to the store", "El camino de vuelta con navegación y el cierre como «Devuelto».", (c) => <Vuelta {...c} />),
  mk("rep-ramp", "repartidor", "Repartidor", "Repartidor · Mi cuenta › constancia RAMP", "Driver · My account › RAMP certificate", "Estado y vencimiento; la sube el negocio.", (c) => <Constancia {...c} />),
  mk("rep-sin-senal", "repartidor", "Repartidor", "Repartidor · Sin señal: no se entrega alcohol", "Driver · No signal: no alcohol is handed over", "La revisión de identificación no se hace sin servidor.", (c) => <SinSenal {...c} />),
  mk("pan-revisar-id", "panel", "Mostrador", "Panel · Revisar identificación en el mostrador", "Panel · Check ID at the counter", "Lo mismo, antes de «Lo recogió», con el equipo del negocio.", (c) => <Formulario {...c} donde="mostrador" />),
  mk("pan-revisar-id-ok", "panel", "Mostrador", "Panel · Mostrador: Puedes entregar", "Panel · Counter: You can hand it over", "El resultado bueno y «Lo recogió» ya se puede tocar.", (c) => <Resultado {...c} ok donde="mostrador" />),
  mk("pan-revisar-id-no", "panel", "Mostrador", "Panel · Mostrador: No entregues", "Panel · Counter: Do not hand it over", "Un «no» y qué hacer con el pedido.", (c) => <Resultado {...c} ok={false} donde="mostrador" />),
];
