"use client";
/* Alcohol (9al-4, §7.1) · EL PANEL DEL NEGOCIO, compuesto con DATOS DE EJEMPLO (solo /diseno-alcohol; nada llama al servidor; las acciones no hacen nada).
   Todo con los bloques del panel (PanelBloques) y el ReasonConfirm del sistema, como Entrega.tsx y MercadoPanel.tsx. Sin pieza nueva. Cada pantalla de aquí
   se enchufa en la ola 2 (9al-7) donde dice el plan (Licencias, Menu.tsx, Entrega.tsx, Pedidos.tsx, Equipo.tsx, Cobros.tsx). Noche (botellas) queda fuera: decisión F5. */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import type { ComponentType } from "react";
import { usd } from "@/lib/dinero-comun";
import { hojaEt } from "@/app/admin/idioma-admin";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"ReasonConfirm", ComponentType<any>>;
const nada = () => undefined;
const dos = (desk: boolean) => (desk ? "repeat(2,minmax(0,1fr))" : undefined);
const Bq = ({ B }: { B: Bloque[] }) => <PanelBloques bloques={B} h1={24} />;
const chips = (k: string, items: [string, boolean][], help?: string): Bloque => ({ type: "chips", k, help, items: items.map(([l, on]) => ({ l, v: on ? "selected" : "filter", onClick: nada })) });

/* ── Tu página › Licencias › Licencia de licor ── */
type EstadoLic = "vigente" | "vence" | "vencida" | "revision";
function Licencia({ es, desk, estado }: Ctx & { estado: EstadoLic }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const venc = estado === "vence" ? E2("3 ene 2027", "Jan 3, 2027") : estado === "vencida" ? E2("30 nov 2026", "Nov 30, 2026") : E2("30 jun 2027", "Jun 30, 2027");
  const tag: [string, string] = estado === "revision" ? [E2("EN REVISIÓN", "IN REVIEW"), "pro"] : estado === "vencida" ? [E2("VENCIDA", "EXPIRED"), "danger"] : estado === "vence" ? [E2("VENCE PRONTO", "EXPIRES SOON"), "pro"] : [E2("VERIFICADA", "VERIFIED"), "signal"];
  const B: Bloque[] = [
    { type: "head", onBack: nada, eye: E2("TU PÁGINA · LICENCIAS", "YOUR PAGE · LICENSES"), t: E2("Licencia de licor", "Liquor license"), s: E2("Con una licencia verificada y vigente puedes vender alcohol por la app. Sin ella, no.", "With a verified, current license you can sell alcohol through the app. Without one, you can’t.") },
    estado === "vigente" ? { type: "note", tone: "ok", icon: "check", t: E2("Verificada contra el registro del PLCB hasta el 30 jun 2027. Vence en 199 días.", "Verified against the PLCB registry until Jun 30, 2027. Expires in 199 days.") }
      : estado === "vence" ? { type: "note", tone: "warn", icon: "clock", t: E2("Tu licencia vence en 21 días (3 ene 2027). Súbela renovada antes de esa fecha: después, el alcohol se pausa solo.", "Your license expires in 21 days (Jan 3, 2027). Upload the renewal before then: after that, alcohol pauses on its own."), cta: E2("Renovar", "Renew"), onCta: nada }
      : estado === "vencida" ? { type: "note", tone: "danger", icon: "lock", t: E2("Tu licencia venció el 30 nov 2026. El alcohol está pausado: no se muestra, no se vende y los pedidos nuevos no lo llevan.", "Your license expired Nov 30, 2026. Alcohol is paused: it is hidden, not sold, and new orders do not include it."), cta: E2("Renovar", "Renew"), onCta: nada }
      : { type: "note", tone: "info", icon: "clock", t: E2("Tu licencia está en revisión. Te avisamos cuando se verifique. Mientras tanto, el alcohol no se vende.", "Your license is in review. We tell you when it is verified. Until then, alcohol is not sold.") },
    { type: "rows", k: E2("LICENCIA", "LICENSE"), items: [{ key: "l", icon: "verified", t: E2("Mercado La Quisqueya · Hazleton", "La Quisqueya Market · Hazleton"), s: `LID 70231 · ${E2("vence", "expires")} ${venc}`, tag: tag[0], tone: tag[1], compact: true, chev: false }] },
    { type: "field", k: E2("NÚMERO DE LICENCIA (LID)", "LICENSE NUMBER (LID)"), val: "70231", onChange: nada, im: "numeric", max: 12, help: E2("Tal como sale en el documento. Lo compara To’Latino con el registro del PLCB.", "Exactly as it appears on the document. To’Latino checks it against the PLCB registry.") },
    chips(E2("TIPO", "TYPE"), [[E2("Restaurante", "Restaurant"), false], [E2("Cerveza para llevar", "Beer to go"), false], [E2("Mercado con vino y licor", "Market with wine and liquor"), true]]),
    chips(E2("PERMISOS DE LA LICENCIA", "LICENSE PERMITS"), [[E2("Cerveza", "Beer"), true], [E2("Vino", "Wine"), true], [E2("Bebidas listas para tomar", "Ready-to-drink"), false], [E2("Licor", "Liquor"), false]], E2("MARCA SOLO LO QUE DICE TU DOCUMENTO", "MARK ONLY WHAT YOUR DOCUMENT SAYS")),
    { type: "photos", k: E2("FOTO DEL DOCUMENTO", "PHOTO OF THE DOCUMENT"), count: "1/2", cols: 3, items: [{ bg: "var(--tl-photo-bg)", tag: E2("PÁGINA 1", "PAGE 1"), key: "p1", onClick: nada }], addL: E2("Agregar página", "Add page"), onAdd: nada },
    { type: "kv", cols: 2, items: [{ k: E2("VENCE", "EXPIRES"), v: venc, fg: estado === "vencida" ? "var(--tl-danger)" : undefined }, { k: E2("ESTADO", "STATUS"), v: tag[0] }, { k: E2("VERIFICADA POR", "VERIFIED BY"), v: estado === "revision" ? "—" : E2("Ana Rivas · Confianza", "Ana Rivas · Trust") }, { k: E2("ÚLTIMA REVISIÓN", "LAST REVIEW"), v: estado === "revision" ? "—" : E2("13 dic 2026", "Dec 13, 2026") }] },
    { type: "timeline", k: E2("HISTORIAL", "HISTORY"), items: [
      { t: E2("Subiste el documento", "You uploaded the document"), s: E2("1 dic 2026 · Carmen Ureña", "Dec 1, 2026 · Carmen Ureña") },
      estado === "revision" ? { t: E2("En revisión por To’Latino", "In review by To’Latino"), s: E2("Plazo: 24 h", "Deadline: 24 h"), now: true } : { t: E2("Verificada contra el registro del PLCB", "Verified against the PLCB registry"), s: E2("2 dic 2026 · Ana Rivas", "Dec 2, 2026 · Ana Rivas") },
      estado === "vencida" ? { t: E2("Venció", "Expired"), s: E2("30 nov 2026 · el alcohol se pausó solo", "Nov 30, 2026 · alcohol paused on its own"), now: true } : { t: estado === "revision" ? E2("Verificada", "Verified") : E2("Vence", "Expires"), s: venc, future: true }] },
    { type: "acts", items: [{ l: estado === "vigente" || estado === "revision" ? E2("Guardar cambios", "Save changes") : E2("Subir renovación", "Upload renewal"), v: "primary", icon: "check", onClick: nada }, { l: E2("Ver mi página", "See my page"), v: "secondary", onClick: nada }] },
    { type: "note", tone: "ink", icon: "shield", t: E2("El cobro del alcohol sale a nombre de tu negocio, con tu licencia. To’Latino es la plataforma: no vende ni distribuye alcohol.", "Alcohol is charged in your business’s name, under your license. To’Latino is the platform: it does not sell or distribute alcohol.") },
  ];
  return <Bq B={B} />;
}

/* ── Lo que vendes › un artículo › Alcohol ── */
function Articulo({ es, desk, bloqueado }: Ctx & { bloqueado?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const B: Bloque[] = [
    { type: "head", onBack: nada, eye: E2("LO QUE VENDES · MERCADO", "WHAT YOU SELL · MARKET"), t: "Cerveza Presidente · 6 pack", s: E2(`${usd(1200)} · 6 botellas de 12 oz`, `${usd(1200)} · 6 bottles of 12 oz`) },
    { type: "group", k: E2("ALCOHOL", "ALCOHOL"), first: true },
    ...(bloqueado ? [{ type: "lock", t: E2("El alcohol está pausado", "Alcohol is paused"), s: E2("Tu licencia de licor venció el 30 nov 2026. Renuévala en Tu página › Licencias para volver a vender este artículo.", "Your liquor license expired Nov 30, 2026. Renew it in Your page › Licenses to sell this item again."), cta: E2("Ir a Licencias", "Go to Licenses"), onCta: nada } as Bloque] : []),
    chips(E2("CLASE", "CLASS"), [[E2("Cerveza", "Beer"), true], [E2("Vino", "Wine"), false], [E2("Licor", "Liquor"), false], [E2("Bebida lista para tomar", "Ready-to-drink"), false]], E2("DEFINE QUÉ LÍMITE Y QUÉ HORAS LE TOCAN", "SETS ITS LIMIT AND HOURS")),
    { type: "field", k: E2("CONTENIDO DE CADA UNIDAD", "CONTENT OF EACH UNIT"), val: "355", onChange: nada, im: "numeric", suf: "ml", lock: bloqueado, max: 5 },
    { type: "field", k: E2("UNIDADES EN EL PAQUETE", "UNITS IN THE PACK"), val: "6", onChange: nada, im: "numeric", lock: bloqueado, max: 3 },
    { type: "field", k: E2("GRADO ALCOHÓLICO", "ALCOHOL BY VOLUME"), val: "5.0", onChange: nada, im: "decimal", suf: "% ALC", lock: bloqueado, max: 5 },
    { type: "note", tone: "info", icon: "shield", t: E2("Se muestra «21+» en este artículo y se pide la identificación de quien recibe. No entra en ofertas, cupones ni puntos.", "This item shows “21+” and the recipient’s ID is checked. It never takes part in offers, coupons or points.") },
    { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", off: bloqueado, onClick: nada }, { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: nada }] },
  ];
  return <Bq B={B} />;
}

/* ── Pedidos › Entrega › Alcohol ── */
function Entrega({ es, desk }: Ctx) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const B: Bloque[] = [
    { type: "head", onBack: nada, eye: E2("PEDIDOS · ENTREGA", "ORDERS · DELIVERY"), t: E2("Alcohol", "Alcohol"), s: E2("Cómo vendes y entregas alcohol. Lo que no puedes cambiar viene de tu licencia.", "How you sell and hand over alcohol. What you can’t change comes from your license.") },
    { type: "rows", k: E2("TU VENTA", "YOUR SALES"), cols: dos(desk), items: [
      { key: "v", icon: "drink", t: E2("Vender alcohol por la app", "Sell alcohol through the app"), s: E2("Apagado, tus artículos con alcohol no se muestran.", "Off, your alcohol items are hidden."), compact: true, tgOn: true, onTg: nada },
      { key: "r", icon: "bag", t: E2("Para recoger", "Pickup"), s: E2("Revisas la identificación en el mostrador, antes de entregar.", "You check ID at the counter before handing it over."), compact: true, tgOn: true, onTg: nada },
      { key: "e", icon: "truck", t: E2("Entrega con mi equipo", "Delivery with my team"), s: E2("Solo repartidores tuyos con constancia RAMP vigente.", "Only your own drivers with a current RAMP certificate."), compact: true, tgOn: true, onTg: nada },
      { key: "d", icon: "truck", t: E2("Entrega con DoorDash", "Delivery with DoorDash"), s: E2("Lo enciende To’Latino. Hoy apagado.", "To’Latino turns it on. Off for now."), tag: E2("APAGADO", "OFF"), tone: "neutral", compact: true, lock: true, chev: false }] },
    { type: "kv", cols: 2, items: [{ k: E2("HORAS DE TU LICENCIA · LUN A SÁB", "YOUR LICENSE HOURS · MON TO SAT"), v: "9:00 AM – 11:00 PM" }, { k: E2("DOMINGO", "SUNDAY"), v: "11:00 AM – 9:00 PM" }, { k: E2("CERVEZA", "BEER"), v: E2("Máximo 2 six-packs por pedido", "Up to 2 six-packs per order") }, { k: E2("VINO", "WINE"), v: E2("Máximo 2 botellas por pedido", "Up to 2 bottles per order") }] },
    { type: "note", tone: "info", icon: "lock", t: E2("Las horas y los límites los fija la regla de tu tipo de licencia. Solo To’Latino las cambia, con motivo. Si algo no te cuadra, escríbele a Soporte.", "Hours and limits come from your license type’s rule. Only To’Latino changes them, with a reason. If something doesn’t look right, write to Support.") },
    { type: "note", tone: "warn", icon: "shield", t: E2("Un pedido con alcohol nunca se deja en la puerta: se entrega en mano a una persona de 21 años o más que muestre su identificación.", "An alcohol order is never left at the door: it is handed to a person aged 21 or older who shows ID.") },
    { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", onClick: nada }] },
  ];
  return <Bq B={B} />;
}

/* ── Pedidos › un pedido con alcohol ── */
const lineas = (E2: (a: string, b: string) => string): Fila[] => [
  { key: "a", icon: "drink", t: "Cerveza Presidente · 6 pack", s: E2(`1 × ${usd(1200)} · cerrada`, `1 × ${usd(1200)} · sealed`), tag: "21+", tone: "ink", compact: true, chev: false },
  { key: "b", icon: "bag", t: E2("Pollo guisado", "Braised chicken"), s: `1 × ${usd(1400)}`, compact: true, chev: false }];
type FasePed = "recoger" | "entrega" | "vuelta";
function Pedido({ es, desk, fase }: Ctx & { fase: FasePed }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const rec = fase === "recoger";
  const B: Bloque[] = [
    { type: "head", onBack: nada, eye: `${E2("PEDIDOS", "ORDERS")} · M-2041 · ${rec ? E2("PARA RECOGER", "PICKUP") : E2("ENTREGA CON MI EQUIPO", "DELIVERY WITH MY TEAM")}`, t: "Yaritza Vargas", s: E2("Pagado hoy 6:42 PM · 2 artículos · 21+", "Paid today 6:42 PM · 2 items · 21+") },
    ...(fase === "vuelta" ? [{ type: "note", tone: "danger", icon: "warning", t: E2("Junior Almonte no pudo entregar: la persona no tenía identificación. El pedido vuelve a la tienda.", "Junior Almonte could not deliver: the person had no ID. The order is coming back to the store.") } as Bloque]
      : [{ type: "note", tone: "warn", icon: "shield", t: rec ? E2("Antes de entregarlo, revisa la identificación de quien recoge. Sin una revisión en regla, «Lo recogió» no se puede tocar.", "Before handing it over, check the pickup person’s ID. Without a passing check, “Picked up” can’t be tapped.")
        : E2("Lo entrega Junior Almonte, que debe revisar la identificación en la puerta. Tú ves el resultado aquí.", "Junior Almonte delivers it and must check ID at the door. You see the result here.") } as Bloque]),
    { type: "rows", k: E2("LO QUE LLEVA", "WHAT IT HAS"), cols: dos(desk), items: lineas(E2) },
    { type: "kv", cols: 2, items: rec
      ? [{ k: E2("QUIEN RECOGE", "PICKED UP BY"), v: E2("La persona del pedido", "The person on the order") }, { k: E2("REGLA CON LA QUE SE VENDIÓ", "RULE IT WAS SOLD UNDER"), v: E2("Mercado · versión 3", "Market · version 3") }, { k: E2("LICENCIA", "LICENSE"), v: "LID 70231" }, { k: E2("COBRO", "CHARGE"), v: E2("A nombre de tu negocio", "In your business’s name") }]
      : [{ k: E2("LO LLEVA", "DELIVERED BY"), v: "Junior Almonte" }, { k: E2("CONSTANCIA RAMP", "RAMP CERTIFICATE"), v: E2("Vigente hasta 14 sep 2027", "Current until Sep 14, 2027"), fg: "var(--tl-open-text)" }, { k: E2("LICENCIA", "LICENSE"), v: "LID 70231" }, { k: E2("COBRO", "CHARGE"), v: E2("A nombre de tu negocio", "In your business’s name") }] },
    { type: "timeline", k: E2("PASO A PASO", "STEP BY STEP"), items: rec
      ? [{ t: E2("Pagado", "Paid"), s: E2("6:42 PM · edad declarada: 21 o más", "6:42 PM · age declared: 21 or older") }, { t: E2("Listo para recoger", "Ready for pickup"), s: "6:55 PM" }, { t: E2("Revisar identificación", "Check ID"), now: true }, { t: E2("Recogido", "Picked up"), future: true }]
      : fase === "entrega"
      ? [{ t: E2("Pagado", "Paid"), s: E2("6:42 PM · edad declarada: 21 o más", "6:42 PM · age declared: 21 or older") }, { t: E2("En camino con Junior Almonte", "On the way with Junior Almonte"), s: "7:05 PM", now: true }, { t: E2("Identificación revisada en la puerta", "ID checked at the door"), future: true }, { t: E2("Entregado", "Delivered"), future: true }]
      : [{ t: E2("Pagado", "Paid"), s: "6:42 PM" }, { t: E2("En camino con Junior Almonte", "On the way with Junior Almonte"), s: "7:05 PM" }, { t: E2("Sin identificación: no se entregó", "No ID: not delivered"), s: E2("7:21 PM · Junior Almonte · la revisión queda registrada a su favor", "7:21 PM · Junior Almonte · the check is recorded in their favor") }, { t: E2("Vuelve a la tienda", "Back to the store"), now: true }, { t: E2("Devuelto", "Returned"), future: true }] },
    ...(fase === "vuelta" ? [] : [{ type: "acts", items: rec
      ? [{ l: E2("Revisar identificación", "Check ID"), v: "primary", icon: "shield", onClick: nada }, { l: E2("Lo recogió", "Picked up"), v: "secondary", off: true, onClick: nada }]
      : [{ l: E2("Ver ruta", "See route"), v: "secondary", icon: "pin", onClick: nada }, { l: E2("Escribir a Junior", "Message Junior"), v: "secondary", icon: "chat", onClick: nada }] } as Bloque]),
  ];
  return <Bq B={B} />;
}

/* «Volvió a la tienda»: lo que volvió y lo que se cobra y se devuelve (ReasonConfirm del sistema). */
function Vuelta({ es, desk }: Ctx) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <A.ReasonConfirm {...hojaEt(E2)} desk={desk} eyebrow={E2("CONFIRMAR", "CONFIRM")} title={E2("¿Qué volvió?", "What came back?")} sub={E2("La cerveza vuelve al estante: se devuelve al cliente. La comida no se recupera.", "The beer goes back on the shelf: it is refunded to the customer. The food is not recovered.")}
        choices={[{ label: E2("QUÉ VOLVIÓ", "WHAT CAME BACK"), items: [{ label: E2("Cerveza Presidente · 6 pack · cerrada", "Cerveza Presidente · 6 pack · sealed"), on: true, onClick: nada }, { label: E2("Pollo guisado", "Braised chicken"), on: false, onClick: nada }] }]}
        reasonLabel={E2("NOTA PARA EL REGISTRO · OPCIONAL", "NOTE FOR THE RECORD · OPTIONAL")} reason="" onReason={nada} placeholder={E2("Por ejemplo: llegó cerrada y sin daño.", "For example: it arrived sealed and undamaged.")}
        cta={E2("Confirmar que volvió", "Confirm it came back")} onConfirm={nada} backLabel={E2("Volver", "Back")} onBack={nada} />
      <Bq B={[
        { type: "kv", cols: 2, items: [{ k: E2("SE DEVUELVE AL CLIENTE", "REFUNDED TO THE CUSTOMER"), v: `${usd(1200)}`, fg: "var(--tl-open-text)" }, { k: E2("SE COBRA", "CHARGED"), v: E2("Pollo, entrega, servicio y propina", "Chicken, delivery, service and tip") }] },
        { type: "note", tone: "info", icon: "info", t: E2("La comisión de To’Latino sobre la cerveza no se cobra: no hubo venta. La propina es íntegra de quien hizo el viaje.", "To’Latino’s commission on the beer is not charged: there was no sale. The tip goes in full to whoever made the trip.") }]} />
    </div>);
}

/* ── Equipo › Repartidores › constancia RAMP ── */
function Ramp({ es, desk }: Ctx) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const B: Bloque[] = [
    { type: "head", onBack: nada, eye: E2("EQUIPO · REPARTIDORES", "TEAM · DRIVERS"), t: E2("Constancia RAMP", "RAMP certificate"), s: E2("Quien lleva alcohol debe tener su constancia vigente. Súbela por cada repartidor tuyo.", "Whoever carries alcohol must have a current certificate. Upload it for each of your drivers.") },
    { type: "rows", k: E2("TUS REPARTIDORES", "YOUR DRIVERS"), cols: dos(desk), items: [
      { key: "j", icon: "truck", t: "Junior Almonte", s: E2("Constancia vigente hasta 14 sep 2027", "Certificate current until Sep 14, 2027"), tag: E2("VIGENTE", "CURRENT"), tone: "signal", compact: true, chev: false, acts: [{ l: E2("Cambiar constancia", "Replace certificate"), v: "secondary", onClick: nada }] },
      { key: "k", icon: "truck", t: "Kelvin Báez", s: E2("Vence en 12 días (25 dic 2026)", "Expires in 12 days (Dec 25, 2026)"), tag: E2("VENCE PRONTO", "EXPIRES SOON"), tone: "pro", compact: true, chev: false, acts: [{ l: E2("Subir renovación", "Upload renewal"), v: "primary", onClick: nada }] },
      { key: "d", icon: "truck", t: "Daniela Reyes", s: E2("Sin constancia. No recibe pedidos con alcohol.", "No certificate. Does not receive alcohol orders."), tag: E2("SIN CONSTANCIA", "NO CERTIFICATE"), tone: "danger", compact: true, chev: false, acts: [{ l: E2("Subir constancia", "Upload certificate"), v: "primary", onClick: nada }] }] },
    { type: "field", k: E2("VENCE", "EXPIRES"), val: "14/09/2027", onChange: nada, im: "numeric", max: 10, help: E2("La fecha que dice la constancia.", "The date on the certificate.") },
    { type: "photos", k: E2("FOTO DE LA CONSTANCIA", "PHOTO OF THE CERTIFICATE"), count: "0/1", cols: 3, items: [], addL: E2("Agregar foto", "Add photo"), onAdd: nada },
    { type: "note", tone: "info", icon: "shield", t: E2("To’Latino revisa cada constancia. Si vence a mitad de turno, la persona termina el pedido que ya lleva y no recibe otro con alcohol. Te avisamos 30 días antes.", "To’Latino reviews every certificate. If it expires mid-shift, the person finishes the order they carry and gets no other alcohol order. We warn you 30 days ahead.") },
  ];
  return <Bq B={B} />;
}

/* ── Cobros ── */
function Cobros({ es, desk }: Ctx) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const B: Bloque[] = [
    { type: "head", onBack: nada, eye: E2("COBROS · PEDIDOS CON ALCOHOL", "PAYOUTS · ALCOHOL ORDERS"), t: E2("Pedidos con alcohol", "Alcohol orders"), s: E2("Cada uno se cobra a nombre de tu negocio.", "Each one is charged in your business’s name.") },
    { type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [{ k: E2("PEDIDOS · 7 DÍAS", "ORDERS · 7 DAYS"), v: "31", s: E2("de 212 en total", "of 212 total") }, { k: E2("COBRADO A TU NOMBRE", "CHARGED IN YOUR NAME"), v: `${usd(41200)}` }, { k: E2("DEVUELTOS POR ID", "RETURNED FOR ID"), v: "2", s: E2("6 %", "6%") }, { k: E2("DEVUELTO AL CLIENTE", "REFUNDED TO CUSTOMERS"), v: `${usd(2400)}` }] },
    { type: "rows", k: E2("ÚLTIMOS PEDIDOS", "LATEST ORDERS"), cols: dos(desk), items: [
      { key: "1", icon: "card", t: "M-2041 · Yaritza Vargas", s: E2(`Cobrado a nombre de tu negocio · ${usd(2407)} y ${usd(1200)} devueltos`, `Charged in your business’s name · ${usd(2407)} and ${usd(1200)} refunded`), tag: E2("DEVUELTO POR ID", "RETURNED FOR ID"), tone: "danger", compact: true, chev: true, onClick: nada },
      { key: "2", icon: "card", t: "M-2039 · Pedro Núñez", s: E2(`Cobrado a nombre de tu negocio · ${usd(1850)}`, `Charged in your business’s name · ${usd(1850)}`), tag: E2("ENTREGADO", "DELIVERED"), tone: "signal", compact: true, chev: true, onClick: nada },
      { key: "3", icon: "card", t: "M-2036 · Carlos Mena", s: E2(`Cobrado a nombre de tu negocio · ${usd(3600)}`, `Charged in your business’s name · ${usd(3600)}`), tag: E2("RECOGIDO", "PICKED UP"), tone: "signal", compact: true, chev: true, onClick: nada }] },
    { type: "kv", cols: 2, items: [{ k: E2("M-2041 · COBRADO", "M-2041 · CHARGED"), v: E2(`Pollo ${usd(1400)} · entrega ${usd(499)} · servicio ${usd(208)} · propina ${usd(300)}`, `Chicken ${usd(1400)} · delivery ${usd(499)} · service ${usd(208)} · tip ${usd(300)}`) }, { k: E2("M-2041 · DEVUELTO", "M-2041 · REFUNDED"), v: E2(`Cerveza ${usd(1200)} (volvió cerrada)`, `Beer ${usd(1200)} (came back sealed)`), fg: "var(--tl-open-text)" }] },
    { type: "note", tone: "info", icon: "info", t: E2("Si una entrega vuelve por falta de identificación, la bebida que volvió cerrada se devuelve al cliente y a ti te vuelve al estante. Lo demás se cobra. Montos antes de impuesto.", "If a delivery comes back for lack of ID, the drink that came back sealed is refunded to the customer and returns to your shelf. The rest is charged. Amounts before tax.") },
  ];
  return <Bq B={B} />;
}

const mk = (id: string, grupo: string, es: string, en: string, que: string, v: Pantalla["v"]): Pantalla => ({ id, donde: "panel", grupo, es, en, que, v });
export const PANEL_ALC: Pantalla[] = [
  mk("pan-licencia", "Licencia", "Panel · Licencia de licor (verificada)", "Panel · Liquor license (verified)", "Número, tipo, permisos, foto, estado real, historial y renovar.", (c) => <Licencia {...c} estado="vigente" />),
  mk("pan-licencia-vence", "Licencia", "Panel · Licencia por vencer", "Panel · License about to expire", "Aviso ámbar con los días que faltan y el botón Renovar.", (c) => <Licencia {...c} estado="vence" />),
  mk("pan-licencia-vencida", "Licencia", "Panel · Licencia vencida", "Panel · Expired license", "Aviso rojo: el alcohol está pausado y qué hacer.", (c) => <Licencia {...c} estado="vencida" />),
  mk("pan-licencia-revision", "Licencia", "Panel · Licencia en revisión", "Panel · License in review", "Recién subida: el alcohol no se vende hasta que se verifique.", (c) => <Licencia {...c} estado="revision" />),
  mk("pan-articulo", "Artículo", "Panel · Artículo › Alcohol", "Panel · Item › Alcohol", "Clase, contenido, unidades y grado de un artículo con alcohol.", (c) => <Articulo {...c} />),
  mk("pan-articulo-bloqueado", "Artículo", "Panel · Artículo › Alcohol (licencia no vigente)", "Panel · Item › Alcohol (license not current)", "Los campos quedan bloqueados con el motivo y el camino para renovar.", (c) => <Articulo {...c} bloqueado />),
  mk("pan-entrega", "Entrega", "Panel · Pedidos › Entrega › Alcohol", "Panel · Orders › Delivery › Alcohol", "Vender, recoger, equipo propio, DoorDash en solo lectura, horas y límites de su licencia.", (c) => <Entrega {...c} />),
  mk("pan-pedido-recoger", "Pedido", "Panel · Pedido con alcohol · para recoger", "Panel · Alcohol order · pickup", "Etiqueta 21+, «Revisar identificación» antes de «Lo recogió» (apagado).", (c) => <Pedido {...c} fase="recoger" />),
  mk("pan-pedido-entrega", "Pedido", "Panel · Pedido con alcohol · entrega con mi equipo", "Panel · Alcohol order · delivery with my team", "Quién lo lleva, su constancia RAMP y los pasos hasta la revisión en la puerta.", (c) => <Pedido {...c} fase="entrega" />),
  mk("pan-pedido-vuelta", "Pedido", "Panel · Pedido que vuelve sin identificación", "Panel · Order coming back without ID", "El pedido vuelve a la tienda y se confirma qué volvió; qué se devuelve y qué se cobra.", (c) => <Vuelta {...c} />),
  mk("pan-ramp", "Equipo", "Panel · Equipo › constancia RAMP", "Panel · Team › RAMP certificate", "Estado por repartidor, subir y renovar la constancia.", (c) => <Ramp {...c} />),
  mk("pan-cobros", "Cobros", "Panel · Cobros › pedidos con alcohol", "Panel · Payouts › alcohol orders", "Cobrado a nombre del negocio y devoluciones por falta de identificación.", (c) => <Cobros {...c} />),
];
