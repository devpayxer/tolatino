"use client";
/* Entrega (Panel v2 · dlvBlocks, revisión 25 oct): cómo entregas (Delivery, Pickup), cómo se recoge, zona y costo,
   tiempo y horario, quién entrega (mi equipo o una app externa) y «Así lo ve el cliente». Con «Mi equipo»: Tus repartidores
   (invitar con código, quitar), quién está en línea y el cuadre de efectivo de hoy (plan apps-delivery-checkin §1.5; sin
   diseño propio: compuesto, ver REVISION). El despacho (asignar) vive en el detalle de cada pedido.
   9n · El mercado (NEG-MERC) también tiene Entrega: solo Tus repartidores y lo que pide al recoger y al entregar (la zona, el costo y las franjas se
   ponen en Tu herramienta). Los mismos bloques (repartidoresBloques); en el mercado la prueba de entrega es siempre obligatoria. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import dynamic from "next/dynamic";
import type { AjustesPed } from "@/lib/pedidos";
import { entregaAjustes, type EntregaIn } from "./acciones-pedidos";
import { usd2 } from "./limpio/nombres";
import { repInvitar, repAuto, repCobroRecibido, repPruebas, repQuitar } from "./acciones-repartidores";
import { driveEjemplo, driveGuardar } from "./acciones-drive";
import type { ValoresDrive } from "@/lib/drive-dinero";
import type { Ctx, Editor } from "./Panel";
import { alcoholEntrega } from "./AlcoholPanel";
import { cobrosPorDecidir } from "./CobroTardePanel";
import { notaSinEnvio } from "./Pedidos";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cajaDinero, leerDinero, textoDeCentavos } from "@/lib/dinero-comun";
import { numVisible } from "@/lib/reparto-comun";

// Comida, panel nuevo · el envío según la distancia y la línea de recoger (limpio/Envio.tsx, que se baja solo aquí).
const Tramos = dynamic(() => import("./limpio/Envio").then((m) => m.Tramos)), Recogida = dynamic(() => import("./limpio/Envio").then((m) => m.Recogida));

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
/* 9dd-6 · El formulario de Entrega lleva también lo de «DoorDash de respaldo» (drv, solo si el negocio puede encenderlo) y la línea de las leyes de comida. */
type EntregaForm = EntregaIn & { drv: ValoresDrive | null; leyes: boolean; feeT: string; autoT: string /* C-4a · como se escriben; al servidor van en centavos */ };
const AUTO_LIM = { min: 1, max: 10_000 }; // en dólares, como los del servidor (acciones-pedidos › AUTO_MAX)
const mn = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
const diaCorto = (d: string, es: boolean) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${d}T12:00:00Z`)).replace(/\./g, "");
const ZONA = (es: unknown): Record<number, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { 1: E2("Unas cuadras a la redonda", "A few blocks around"), 3: E2("Tu barrio y los de al lado", "Your neighborhood and nearby"), 5: E2("Casi toda la ciudad", "Most of the city"), 10: E2("La ciudad y pueblos cercanos", "The city and nearby towns") }; };
export const extL = (ext: string | null, es: boolean) => (ext === "doordash" ? "DoorDash" : ext === "uber_eats" ? "Uber Eats" : es ? "una app externa" : "an external app");

/* Con tramos, lo que ve el cliente va de su precio más bajo al más alto. */
function porTramos(E2: Ctx["E2"], T: { mi: number; fee: number }[]): string {
  const f = T.map((z) => z.fee), a = Math.min(...f), b = Math.max(...f), u = T[T.length - 1]!.mi, m = `${u} ${u === 1 ? E2("milla", "mile") : E2("millas", "miles")}`, $ = usd2;
  return a === b ? E2(`Tu cliente ve: hasta ${m}, ${a ? `${$(a)} de delivery` : "delivery gratis"}.`, `Your customer sees: up to ${m}, ${a ? `${$(a)} delivery` : "free delivery"}.`)
    : E2(`Tu cliente ve: hasta ${m}, de ${a ? $(a) : "gratis"} a ${$(b)} de delivery según la distancia.`, `Your customer sees: up to ${m}, ${a ? $(a) : "free"} to ${$(b)} delivery depending on distance.`);
}

export function entregaBloques(c: Ctx): Sec {
  const { E2, es, d } = c, a = c.ped?.aj;
  // Comida, panel nuevo: «Delivery», y con tramos el resumen de lo que ve el cliente va arriba, como en el dibujo.
  const arriba = c.comida?.envio?.on ? c.comida.envio.tramos : null;
  const out: (Bloque | null)[] = [{ type: "head", t: c.comida ? "Delivery" : E2("Entrega", "Delivery"), s: arriba?.length ? porTramos(E2, arriba) : E2("Cómo llegan tus pedidos. La usa Menú.", "How your orders get there. Used by Menu.") }];
  if (!a) return { blocks: out, ed: null };
  if (a.dlvAdm) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tu delivery: en tu página solo sale recoger. Motivo: ${a.dlvAdm}`, `To’Latino paused your delivery: your page only offers pickup. Reason: ${a.dlvAdm}`) });
  if (a.drivePausa) out.push({ type: "note", tone: "danger", icon: "warning", t: E2("DoorDash pausado por To’Latino: tus pedidos no se mandan a DoorDash y no se puede encender desde aquí. Los entregas con tu equipo o los recogen en tu local. Si tienes dudas, escríbenos en Ayuda.", "DoorDash paused by To’Latino: your orders are not sent to DoorDash and it can't be turned on from here. Your team delivers them or clients pick them up. If you have questions, write to us in Help.") });
  if (a.admOff) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Pedidos en línea: nadie puede pedir en la app. Motivo: ${a.admOff}`, `To’Latino paused your Online orders: nobody can order in the app. Reason: ${a.admOff}`) });
  else if (!a.on) out.push({ type: "note", tone: "info", icon: "bag", t: E2("Pedidos en línea está apagado: esto se aplica cuando lo enciendas.", "Online orders is off: this applies once you turn it on."), cta: E2("Pedidos en línea", "Online orders"), onCta: () => c.go("mod", "pedidos") });

  const A = c.ped?.drv ?? null, baseDrv: ValoresDrive | null = A?.puede ? A.valores : null;
  const nuevo = !!c.comida, notaGuardada = (es ? a.pickupNote?.es : a.pickupNote?.en) ?? "", E0 = c.comida?.envio?.on ? c.comida.envio : null, T = E0?.tramos?.length ? E0.tramos : null; // tramos: con ellos no cuentan la zona, el costo ni el mínimo de uno solo
  const base: EntregaForm = { delivery: a.delivery, pickup: a.pickup, pkNote: c.comida ? "" /* el panel nuevo la guarda aparte (Recogida) */ : notaGuardada, zone: a.zone, fee: a.fee, free: a.free, min: a.min, travel: a.travel, dEnd: a.dEnd, who: a.who, ext: a.ext, drv: baseDrv, leyes: A?.leyes ?? false, feeT: textoDeCentavos(a.fee), autoT: textoDeCentavos(a.autoMax) };
  const F = c.form<EntregaForm>(`dlv:${d.id}`, base), v = F.d;
  // C-4a (regla 13) · De $0 a $15; uno mayor que ya estaba guardado se deja como está (ese mismo, ni un centavo distinto: lo que acepta el servidor).
  const limDe = (t: string) => { const r = leerDinero(t); return { min: 0, max: r.ok && r.v === a.fee ? Math.max(15, a.fee / 100) : 15 }; }, feeLim = limDe(v.feeT);
  const pk = a.prep + a.busy, dl = [pk + v.travel, pk + 2 * v.travel];
  const chips = <K extends keyof EntregaIn>(k: string, key: K, ops: [EntregaIn[K], string][], help?: string): Bloque => ({ type: "chips", k, help, items: ops.map(([n, l]) => ({ l, v: v[key] === n ? "selected" : "filter", onClick: () => F.set({ [key]: n } as Partial<EntregaForm>) })) });

  out.push({ type: "group", k: E2("CÓMO ENTREGAS", "HOW YOU DELIVER"), first: true }, { type: "rows", items: [
    { icon: "truck", t: "Delivery", s: E2("Llevas el pedido a la casa", "You bring it to their home"), tgOn: v.delivery, onTg: () => F.set({ delivery: !v.delivery }), chev: false },
    { icon: "store", t: E2("Recoger", "Pickup"), s: E2("Lo recogen en tu local", "They pick it up at your place"), tgOn: v.pickup, onTg: () => F.set({ pickup: !v.pickup }), chev: false },
  ] });
  const none = !v.delivery && !v.pickup;
  if (a.sinPunto && v.delivery) out.push({ type: "note", tone: "warn", icon: "pin", t: E2("No ubicamos tu local en el mapa: hasta que pongas el pin, tu página solo ofrece recoger.", "We could not place your business on the map: until you set the pin, your page only offers pickup."), cta: E2("Poner el pin", "Set the pin"), onCta: () => c.go("pag", "dir") });
  if (none) out.push({ type: "note", tone: "warn", t: E2("Con todo apagado nadie puede pedir en la app. Enciende al menos una.", "With everything off nobody can order in the app. Turn on at least one.") });
  if (v.pickup && !nuevo) out.push({ type: "group", k: E2("RECOGER", "PICKUP") }, { type: "field", k: E2("CÓMO SE RECOGE · OPCIONAL", "HOW TO PICK UP · OPTIONAL"), val: v.pkNote, max: 120, onChange: (x) => F.set({ pkNote: x }),
    ph: E2("Ej. Pide en la caja con tu número de pedido.", "e.g. Ask at the register with your order number."), help: E2("Lo ve el cliente al pedir y en su pedido.", "The client sees it when ordering and in their order."), count: `${v.pkNote.length}/120` });
  if (v.delivery) {
    out.push({ type: "group", k: E2("ZONA Y COSTO", "AREA AND FEE") });
    if (E0) out.push({ type: "pieza", el: <Tramos c={c} T={T} base={{ mi: v.zone, fee: v.fee, min: v.min }} /> });
    if (!T) out.push(
      chips(E2("HASTA DÓNDE LLEVAS", "HOW FAR YOU DELIVER"), "zone", [1, 3, 5, 10].map((z) => [z, `${z} mi`] as [number, string]), (ZONA(es)[v.zone]!).toUpperCase()),
      cajaDinero(E2, { k: E2("LO QUE COBRAS POR LLEVARLO · DE $0 A $15", "DELIVERY FEE · $0 TO $15"), val: v.feeT, cero: true, ...feeLim, ph: "3.50", onChange: (t) => { const r = leerDinero(t, limDe(t)); F.set({ feeT: t, ...(r.ok ? { fee: r.v } : {}) }); } }));
    if (T ? T.some((z) => z.fee) : v.fee) out.push(chips(E2("GRATIS DESDE", "FREE FROM"), "free", [[0, E2("Nunca", "Never")], [2500, "$25"], [4000, "$40"], [6000, "$60"]]));
    if (!T) out.push(chips(E2("PEDIDO MÍNIMO PARA DELIVERY", "DELIVERY MINIMUM"), "min", [[0, E2("Sin mínimo", "No minimum")], [1000, "$10"], [1500, "$15"], [2000, "$20"], [2500, "$25"]]));
    if (!T && v.fee && v.free && v.min >= v.free) out.push({ type: "note", tone: "info", t: E2("Tu mínimo es igual o mayor que «gratis desde»: todos los delivery salen gratis.", "Your minimum is at or above “free from”: every delivery is free.") });
    out.push({ type: "group", k: E2("TIEMPO Y HORARIO", "TIME AND HOURS") },
      chips(E2("TIEMPO DE CAMINO", "TRAVEL TIME"), "travel", [[10, "10–20 min"], [15, "15–30 min"], [20, "20–40 min"]], `${E2("LLEGA EN ", "ARRIVES IN ")}${dl[0]}–${dl[1]} MIN`),
      { type: "rows", items: [{ icon: "clock", t: `${E2("Preparación: ", "Prep: ")}${pk} min`, s: E2("Se cambia en Pedidos en línea. El cliente ve preparación + camino.", "Change it in Online orders. The client sees prep + travel."), onClick: () => c.go("mod", "pedidos") }] },
      chips(E2("ÚLTIMO DELIVERY", "LAST DELIVERY"), "dEnd", [[0, E2("Con tu último pedido", "With your last order")], [30, E2("30 min antes de cerrar", "30 min before closing")], [60, E2("1 h antes de cerrar", "1 h before closing")]]));
    out.push({ type: "group", k: E2("QUIÉN ENTREGA", "WHO DELIVERS") }, chips("", "who", [["team", E2("Mi equipo", "My team")], ["external", E2("Una app externa", "An external app")]]));
    if (v.who === "external") out.push(chips(E2("CUÁL", "WHICH ONE"), "ext", [["doordash", "DoorDash"], ["uber_eats", "Uber Eats"], ["other", E2("Otra", "Other")]]),
      { type: "note", tone: "info", t: E2(`Tomas el pedido aquí y lo mandas por ${extL(v.ext, true)}. Pegas el enlace de seguimiento en el pedido y el cliente lo ve. Con una app externa no se cobra efectivo al entregar.`, `You take the order here and send it through ${extL(v.ext, false)}. Paste the tracking link on the order and the client sees it. External apps do not collect cash on delivery.`) });
  }
  // C-4a (regla 10) · Desde qué monto un pedido lo decide una persona, aunque acepte al instante.
  out.push({ type: "group", k: E2("PEDIDOS GRANDES", "LARGE ORDERS") }, cajaDinero(E2, { k: E2("DECÍDELO TÚ SI PASA DE", "DECIDE YOURSELF OVER"), val: v.autoT, cero: false, ...AUTO_LIM, ph: "150", onChange: (t) => F.set({ autoT: t }) }),
    { type: "note", tone: "info", icon: "bag", t: a.auto ? E2("Aceptas al instante, menos los pedidos que pasen de este monto (sin impuestos ni envío) o que lleven muchos de un mismo plato: esos esperan tu respuesta.", "You accept instantly, except orders over this amount (before taxes and delivery) or with many of one dish: those wait for your answer.")
      : E2("Hoy contestas cada pedido. Si enciendes «Aceptar al instante» en Pedidos en línea, los que pasen de este monto te siguen esperando.", "Today you answer every order. If you turn on “Accept instantly” in Online orders, the ones over this amount still wait for you.") });
  // 9dd-6 · DoorDash de respaldo (decisión BN): solo con delivery y «Mi equipo»; con una app externa a mano, DoorDash Drive no se mete.
  const needLeyes = !!(A?.puede && A.cocinaCasa && !A.leyes && v.drv && v.drv.modo !== "off" && !v.leyes);
  if (nuevo && v.pickup) out.push({ type: "pieza", el: <Recogida c={c} guardada={notaGuardada} /> });
  if (A && v.delivery && v.who === "team") out.push(...driveBloques(c, A, baseDrv, v, F));
  const nota = nuevo ? notaGuardada : v.pkNote;
  const VW: [string, string][] = [
    ...(v.delivery ? [
      ...(T ? [] : [["truck", E2(`Delivery hasta ${v.zone} mi · envío ${v.fee ? `${mn(v.fee)}${v.free ? `, gratis desde ${mn(v.free)}` : ""}` : "gratis"}${v.min ? ` · mínimo ${mn(v.min)}` : ""} · llega en ${dl[0]}–${dl[1]} min.`, `Delivery up to ${v.zone} mi · fee ${v.fee ? `${mn(v.fee)}${v.free ? `, free from ${mn(v.free)}` : ""}` : "free"}${v.min ? ` · minimum ${mn(v.min)}` : ""} · arrives in ${dl[0]}–${dl[1]} min.`)] as [string, string]]),
      ["pin", E2("Si vive más lejos: «No llega a tu dirección · pide para recoger».", "If they live farther: “Does not reach your address · order pickup”.")],
    ] as [string, string][] : []),
    ...(v.delivery && v.who === "external" ? [["car", E2(`Lo lleva ${extL(v.ext, true)} y lo sigue con el enlace.`, `Delivered by ${extL(v.ext, false)}; they follow it with the link.`)]] as [string, string][] : []),
    ...(v.delivery && v.who === "team" && A?.puede && v.drv && v.drv.modo !== "off" ? [["truck", E2(`${v.drv.modo === "always" ? "Lo lleva DoorDash" : "Si tu equipo no puede, lo lleva DoorDash"} y lo sigue con el enlace de DoorDash.`, `${v.drv.modo === "always" ? "DoorDash delivers it" : "If your team can't, DoorDash delivers it"} and they follow it with DoorDash's link.`)]] as [string, string][] : []),
    ...(v.pickup ? [["store", `${E2(`Recoger · listo en ${pk} min`, `Pickup · ready in ${pk} min`)}${nota.trim() ? ` · «${nota.trim()}»` : ""}.`]] as [string, string][] : []),
  ];
  if (VW.length) out.push({ type: "rows", k: E2("ASÍ LO VE EL CLIENTE", "HOW THE CLIENT SEES IT"), items: VW.map(([icon, t]) => ({ icon, t, compact: true, chev: false })) });
  // Tus repartidores (con «Mi equipo»): la app To'Latino Repartidor en su teléfono.
  out.push(...repartidoresBloques(c, a, false));
  // El pago en delivery vive en Pedidos en línea: si falta, se dice aquí.
  if (v.delivery && a.delivery && !a.cashD && !a.card) out.push({ type: "note", tone: "warn", t: E2("Falta cómo te pagan en delivery: enciende «Efectivo al entregar» en Pedidos en línea.", "Missing how they pay on delivery: turn on “Cash on delivery” in Online orders."), cta: E2("Pedidos en línea", "Online orders"), onCta: () => c.go("mod", "pedidos") });
  if (none && F.dirty) out.push({ type: "note", falta: true, tone: "warn", t: E2("Para guardar falta: una forma de entrega.", "To save, add: a delivery method.") });
  if (needLeyes && F.dirty) out.push({ type: "note", falta: true, tone: "warn", t: E2("Para guardar falta: aceptar que cumples las leyes de comida de tu estado.", "To save, add: accept that you comply with your state’s food laws.") });
  const ed: Editor = { F, l: E2("Guardar", "Save"), valid: !none && !needLeyes && leerDinero(v.feeT, feeLim).ok && leerDinero(v.autoT, AUTO_LIM).ok, toast: E2("Guardado · el cliente ya lo ve así.", "Saved · clients see it like this now."),
    apply: async (x: EntregaForm) => {
      const { drv, leyes, feeT: _f, autoT, ...e } = x, tope = leerDinero(autoT, AUTO_LIM);
      if (!tope.ok) return { ok: false as const, mensaje: tope.msg };
      const r = await entregaAjustes(d.id, { ...e, ...(nuevo ? { pkNote: notaGuardada } : {}), ...(tope.v !== a.autoMax ? { autoMax: tope.v } : {}) });
      // La regla de DoorDash solo se guarda si cambió y el negocio la puede tener (el servidor la vuelve a comprobar con los límites de su ciudad).
      if (r.ok && A?.puede && drv && JSON.stringify(drv) !== JSON.stringify(baseDrv)) return driveGuardar(d.id, drv, A.vista, leyes);
      return r;
    } };
  out.push(...alcoholEntrega(c)); // 9al-7 · Entrega › Alcohol (AlcoholPanel.tsx)
  return { blocks: out, ed };
}

/* 9n · Entrega del mercado: Tus repartidores (invitar, quitar, en línea) y lo que pides al recoger y al entregar. Con una app externa, o con el envío
   apagado, lo dice y lleva a donde se cambia. */
export function entregaMercado(c: Ctx): Sec {
  const { E2, d } = c, a = c.mped?.aj;
  const out: (Bloque | null)[] = [{ type: "head", t: E2("Entrega", "Delivery"), s: E2("Tus repartidores llevan los envíos del mercado con la app To’Latino Repartidor. La zona, el costo y las franjas se cambian en Tu herramienta.", "Your drivers deliver the market orders with the To’Latino Driver app. Area, fee and time slots are changed in Your tool.") }];
  if (!a) return { blocks: out, ed: null };
  if (a.dlvAdm) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tu envío: en tu página solo sale recoger. Motivo: ${a.dlvAdm}`, `To’Latino paused your delivery: your page only offers pickup. Reason: ${a.dlvAdm}`) });
  if (a.drivePausa) out.push({ type: "note", tone: "danger", icon: "warning", t: E2("DoorDash pausado por To’Latino: tus pedidos no se mandan a DoorDash y no se puede encender desde aquí. Los entregas con tu equipo o los recogen en tu local. Si tienes dudas, escríbenos en Ayuda.", "DoorDash paused by To’Latino: your orders are not sent to DoorDash and it can't be turned on from here. Your team delivers them or clients pick them up. If you have questions, write to us in Help.") });
  if (!a.delivery) out.push({ type: "note", tone: "info", icon: "truck", t: E2("El envío está apagado: tus clientes solo piden para recoger. Lo enciendes en Tu herramienta.", "Delivery is off: your clients only order pickup. Turn it on in Your tool."), cta: E2("Tu herramienta", "Your tool"), onCta: () => c.go("mod") });
  else if (a.who === "external") out.push({ type: "note", tone: "info", icon: "truck", t: E2("Entregas con una app externa: tú marcas «Va en camino» y «Entregado» en cada pedido.", "You deliver with an external app: you mark “On the way” and “Delivered” on each order.") });
  if (c.mped?.sinEnvio) out.push(notaSinEnvio(c, c.mped.sinEnvio));
  // MER-0b (S3) · DoorDash de respaldo, igual que en Comida: encender, apagar y lo que cuesta. Lo demás del envío (zona, costo, franjas) sigue en Tu herramienta.
  const A = c.mped?.drv ?? null, baseDrv: ValoresDrive | null = A?.puede ? A.valores : null;
  let ed: Editor | null = null;
  if (A && a.delivery && a.who === "team") {
    const F = c.form<{ drv: ValoresDrive | null; leyes: boolean }>(`dlvm:${d.id}`, { drv: baseDrv, leyes: A.leyes }), v = F.d;
    out.push(...driveBloques(c, A, baseDrv, v, F));
    if (A.puede) ed = { F, l: E2("Guardar", "Save"), valid: !!v.drv, toast: E2("Guardado · el cliente ya lo ve así.", "Saved · clients see it like this now."),
      apply: async (x: { drv: ValoresDrive | null; leyes: boolean }) => (x.drv && JSON.stringify(x.drv) !== JSON.stringify(baseDrv) ? driveGuardar(d.id, x.drv, A.vista, x.leyes) : { ok: true }) };
  }
  out.push(...repartidoresBloques(c, a, true));
  out.push(...alcoholEntrega(c)); // 9al-7 · Entrega › Alcohol (AlcoholPanel.tsx)
  return { blocks: out, ed };
}

/* Tus repartidores (con «Mi equipo» y el delivery encendido): invitar, quitar, quién está en línea, lo que pides al recoger y al entregar y el
   efectivo de hoy. `mercado`: en el mercado la prueba de entrega no se apaga (ahí se cobra lo real) y «Ofrecer solo» sale al marcar «Está listo». */
function repartidoresBloques(c: Ctx, a: AjustesPed, mercado: boolean): Bloque[] {
  const { E2, es, d } = c, out: Bloque[] = [];
  if (a.delivery && a.who === "team" && c.reps) {
    const R = c.reps, inv = c.ui.repInv as { n: string; t: string } | undefined, cod = c.ui.repCod as string | undefined;
    const VH: Record<string, [string, string]> = { pie: ["a pie", "on foot"], bici: ["bici", "bike"], moto: ["moto", "motorbike"], auto: ["auto", "car"], camioneta: ["camioneta", "van"] };
    out.push({ type: "group", k: E2(`TUS REPARTIDORES · ${R.filter((x) => x.estado === "active").length}`, `YOUR DRIVERS · ${R.filter((x) => x.estado === "active").length}`) });
    if (R.length) out.push({ type: "rows", items: R.map((x) => ({ key: x.id, icon: "truck", t: x.nombre,
      s: x.estado === "invited" ? E2(`Invitado · código ${x.codigo ?? "—"} · que entre a tolatino.com/repartidor con su teléfono`, `Invited · code ${x.codigo ?? "—"} · they open tolatino.com/repartidor with their phone`)
        : `${(VH[x.vehiculo ?? ""] ?? ["", ""])[es ? 0 : 1]}${x.enLinea ? E2(" · en línea", " · online") : E2(" · fuera de línea", " · offline")} · ${x.hoy.entregas} ${E2("hoy", "today")}${x.hoy.activos ? ` · ${x.hoy.activos} ${E2("en curso", "active")}` : ""}`,
      tag: x.estado === "invited" ? E2("INVITADO", "INVITED") : x.enLinea ? E2("EN LÍNEA", "ONLINE") : null, tone: x.enLinea ? "signal" : "neutral", chev: true, onClick: () => c.det(`rep:${x.id}`),
      acts: [{ l: x.estado === "invited" ? E2("Cancelar", "Cancel") : E2("Quitar", "Remove"), v: "secondary", off: c.pending,
        onClick: () => { if (window.confirm(E2(`¿Quitar a ${x.nombre}?`, `Remove ${x.nombre}?`) + (x.hoy.activos ? E2(" Lleva pedidos: si alguno es en efectivo y no tiene señal, puede que ya lo haya cobrado. Llámale antes.", " They have orders: if one is paid in cash and they have no signal, they may already have collected it. Call them first.") : ""))) c.run(() => repQuitar(d.id, x.id, ""), E2("Quitado. Lo que tenía asignado queda sin repartidor.", "Removed. Their assigned orders are unassigned.")); } }] })) });
    if (cod) out.push({ type: "note", tone: "ok", icon: "check", t: E2(`Dale este código: ${cod}. Que abra tolatino.com/repartidor, entre con su teléfono y escriba el código. Vence en 7 días.`, `Give them this code: ${cod}. They open tolatino.com/repartidor, sign in with their phone and type the code. It expires in 7 days.`), cta: E2("Listo", "Done"), onCta: () => c.setUi({ repCod: undefined }) });
    if (inv) {
      out.push({ type: "field", k: E2("NOMBRE", "NAME"), val: inv.n, onChange: (v: string) => c.setUi({ repInv: { ...inv, n: v.slice(0, 40) } }) });
      out.push({ type: "field", k: E2("TELÉFONO · CON ESE NÚMERO ENTRA", "PHONE · THEY SIGN IN WITH IT"), val: inv.t, onChange: (v: string) => c.setUi({ repInv: { ...inv, t: v.replace(/[^0-9()\- ]/g, "").slice(0, 16) } }) });
      out.push({ type: "acts", items: [{ l: E2("Crear código", "Create code"), v: "primary", icon: "check", off: c.pending || inv.n.trim().length < 2 || inv.t.replace(/\D/g, "").length < 10,
        onClick: () => c.run(() => repInvitar(d.id, inv.n, inv.t), undefined, (r) => c.setUi({ repInv: undefined, repCod: r?.codigo })) }, { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ repInv: undefined }) }] });
    } else out.push({ type: "acts", items: [{ l: E2("Invitar repartidor", "Invite a driver"), v: "secondary", icon: "plus", onClick: () => c.setUi({ repInv: { n: "", t: "" } }) }] });
    // 9n · Lo que pide el negocio al recoger y al entregar (se guarda al tocar; queda en la auditoría).
    out.push({ type: "rows", k: E2("AL RECOGER Y AL ENTREGAR", "AT PICKUP AND DELIVERY"), items: [
      { icon: "lock", t: E2("Código de recogida", "Pickup code"), s: E2("Cada pedido trae un código de 4 números en su detalle: se lo dices al repartidor cuando le das el pedido.", "Each order has a 4-digit code in its detail: tell it to the driver when you hand over the order."),
        tgOn: a.pickupCode, onTg: () => c.run(() => repPruebas(d.id, a.proof, !a.pickupCode), a.pickupCode ? E2("Ya no se pide el código de recogida.", "Pickup code no longer required.") : E2("Listo: el repartidor escribe el código al recoger.", "Done: the driver types the code at pickup.")), chev: false },
      mercado ? { icon: "image", t: E2("Prueba de entrega", "Proof of delivery"), s: E2("En el mercado es siempre obligatoria: el repartidor toma la foto o escribe el código que le dice el cliente, y ahí se cobra lo real.", "For the market it is always required: the driver takes the photo or types the code the customer gives them, and that is when the real total is charged."), tag: E2("SIEMPRE", "ALWAYS"), tone: "signal", chev: false }
        : { icon: "image", t: E2("Prueba de entrega", "Proof of delivery"), s: E2("El repartidor toma una foto de la entrega o escribe el código que le dice el cliente. Sin prueba no se marca «Entregado».", "The driver takes a delivery photo or types the code the customer gives them. Without proof it cannot be marked “Delivered”."),
        tgOn: a.proof, onTg: () => c.run(() => repPruebas(d.id, !a.proof, a.pickupCode), a.proof ? E2("Ya no se pide prueba de entrega.", "Proof of delivery no longer required.") : E2("Listo: cada entrega lleva foto o código.", "Done: every delivery has a photo or a code.")), chev: false },
      // 9n-4 · La asignación automática: la misma oferta con cuenta regresiva, sin que nadie la mande (y los programados, antes de su hora).
      { icon: "truck", t: E2("Ofrecer solo a los repartidores", "Offer to drivers automatically"), s: mercado ? E2("Cuando marcas «Está listo» un envío, se ofrece solo a los que están en línea; el primero que acepta se lo lleva. Si lo pesaste temprano, sale cerca de la franja que eligió el cliente. Si nadie lo toma, te avisamos.", "When you mark a delivery “Ready”, it is offered to the drivers who are online; the first to accept takes it. If you weighed it early, it goes out near the slot the client chose. If nobody takes it, we tell you.")
          : E2("Cuando aceptas un delivery, se ofrece solo a los que están en línea; el primero que acepta se lo lleva. Los programados, antes de su hora. Si nadie lo toma, te avisamos.", "When you accept a delivery, it is offered to the drivers who are online; the first to accept takes it. Scheduled ones, before their time. If nobody takes it, we tell you."),
        tgOn: a.autoOffer, onTg: () => c.run(() => repAuto(d.id, !a.autoOffer), a.autoOffer ? E2("Listo: ya no se ofrece solo.", "Done: no longer offered automatically.") : E2("Listo: los deliveries se ofrecen solos.", "Done: deliveries are offered automatically.")), chev: false },
    ] });
    out.push(...cobrosPorDecidir(c));
    // El corte del servidor (corteDe): incluye a quien ya no está en el equipo y cobró hoy.
    const cuadre = (c.corte ?? []).filter((x) => x.hoy.efectivo > 0 || x.hoy.falta > 0 || x.hoy.propinas > 0 || x.tarde.length > 0);
    if (cuadre.length) out.push({ type: "rows", k: E2("EFECTIVO DE HOY · LO ENTREGAN AL CERRAR", "TODAY'S CASH · THEY HAND IT IN AT CLOSING"), items: cuadre.map((x) => ({ key: `c${x.id}`, icon: "dollar", t: x.estado === "removed" ? E2(`${x.nombre} · ya no está en el equipo`, `${x.nombre} · no longer on the team`) : x.nombre, s: [`${x.hoy.entregas} ${x.hoy.entregas === 1 ? E2("entrega", "delivery") : E2("entregas", "deliveries")}`, E2(`sus propinas, ${mn(x.hoy.propinas)}, ya las tiene`, `already has their tips, ${mn(x.hoy.propinas)}`)].join(" · "),
      r: mn(x.hoy.efectivo), tag: x.hoy.falta ? E2(`FALTARON ${mn(x.hoy.falta)}`, `${mn(x.hoy.falta)} SHORT`) : null, tone: "warn", chev: false, compact: true })) });
    // REP-1 · Lo que decidió una persona: cuenta el día en que se decide; mientras no lo reciban, sigue aquí.
    const puedeRecibir = d.kind === "owner" || d.partes.includes("all") || d.partes.includes("pay");
    const tarde = (c.corte ?? []).flatMap((x) => x.tarde.map((m) => ({ m, quien: x.nombre })));
    if (tarde.length) out.push({ type: "rows", k: E2("COBROS QUE SUBIERON TARDE", "PAYMENTS SENT LATE"), items: tarde.map(({ m, quien }) => ({ key: `t${m.cobro}`, icon: "clock", t: `${quien} · ${numVisible(m.numero)}`,
      s: [E2(`cobrado el ${diaCorto(m.dia, true)}, decidido el ${diaCorto(m.decidido, true)}`, `collected ${diaCorto(m.dia, false)}, decided ${diaCorto(m.decidido, false)}`), m.enEsteCorte ? E2("sumado arriba", "included above") : E2("no está sumado hoy", "not in today's total"), m.propina ? E2(`propina ${mn(m.propina)}`, `tip ${mn(m.propina)}`) : "", m.debe && m.debe !== m.efectivo ? E2(`por entregar ${mn(m.debe)}`, `${mn(m.debe)} to hand in`) : "", m.deMas ? E2(`entregó ${mn(m.deMas)} de más: acláralo con esa persona`, `handed in ${mn(m.deMas)} too much: sort it out with them`) : ""].filter(Boolean).join(" · "),
      r: mn(m.efectivo), tag: m.porEntregar ? E2("POR ENTREGAR", "TO HAND IN") : m.recibido ? E2("RECIBIDO", "RECEIVED") : E2("CORREGIDO", "CORRECTED"), tone: m.porEntregar ? "warn" : m.recibido ? "signal" : "neutral", chev: false, compact: true,
      acts: m.porEntregar && puedeRecibir ? [{ l: E2("Ya me lo entregó", "I received it"), v: "secondary", off: c.pending, onClick: () => { if (window.confirm(E2(`¿${quien} te entregó ${mn(m.debe)}?`, `Did ${quien} hand you ${mn(m.debe)}?`))) c.run(() => repCobroRecibido(d.id, m.cobro, m.debe), E2("Anotado como recibido.", "Recorded as received.")); } }] : undefined })) });
  }
  return out;
}


/* 9dd-6 · «DoorDash de respaldo» y «Lo que paga el cliente con DoorDash» (plan doordash-drive.md §1.3, decisión BS): chips y notas del panel, sin pieza nueva. El ejemplo
   de costo es UNA fila `kv` que calcula el servidor (driveEjemplo / lib/drive-panel-calculo.ts): el teléfono no suma nada. */
function driveBloques(c: Ctx, A: NonNullable<Ctx["ped"]>["drv"] & object, baseDrv: ValoresDrive | null, v: { drv: ValoresDrive | null; leyes: boolean }, F: { set: (p: { drv?: ValoresDrive | null; leyes?: boolean }) => void }): Bloque[] {
  const { E2, es, d } = c, out: Bloque[] = [];
  out.push({ type: "group", k: E2("DOORDASH DE RESPALDO", "DOORDASH AS BACKUP") });
  if (!A.puede) { if (A.motivo) out.push({ type: "note", tone: "info", icon: "truck", t: es ? A.motivo.es : A.motivo.en }); return out; }
  const x = v.drv ?? A.valores;
  // Al cambiar algo se pide el ejemplo al servidor con lo que hay en pantalla (no se guarda nada).
  const poner = (p: Partial<ValoresDrive>) => {
    const n = { ...x, ...p };
    if (n.cliente === "fixed" || n.cliente === "full") { n.desde = 0; n.rebajado = 0; }
    else { if (!n.desde) n.desde = 4000; if (n.cliente === "free_over") n.rebajado = 0; else if (!n.rebajado || n.rebajado >= n.cargo) n.rebajado = Math.min(100, Math.max(0, n.cargo - 100)); }
    F.set({ drv: n });
    void driveEjemplo(d.id, n).then((r) => { if (r.ok && r.ejemplo) c.setUi({ drvEj: { k: JSON.stringify(n), t: r.ejemplo } }); });
  };
  const op = <T extends string | number>(k: string, cur: T, ops: [T, string][], on: (n: T) => void, help?: string): Bloque => ({ type: "chips", k, help, items: ops.map(([n, l]) => ({ l, v: cur === n ? "selected" : "filter", onClick: () => on(n) })) });
  const con = (lista: number[], cur: number, min = 0, max = Infinity) => [...new Set([...lista, cur])].filter((n) => n >= min && n <= max).sort((a, b) => a - b);
  out.push({ type: "note", tone: "info", icon: "truck", t: E2("Si tu equipo no puede llevar un pedido, lo lleva DoorDash. Solo pedidos pagados con tarjeta. La propina del cliente va entera al Dasher.", "If your team can't deliver an order, DoorDash does. Card orders only. The customer's tip goes in full to the Dasher.") });
  out.push(op("", x.modo, [["off", E2("Apagado", "Off")], ["fallback", E2("Si mi equipo no puede", "If my team can't")], ["always", E2("Siempre", "Always")]] as ["off" | "fallback" | "always", string][], (m) => poner({ modo: m })));
  out.push({ type: "note", tone: "ink", t: x.modo === "off" ? E2("Tus pedidos los lleva tu equipo, como hoy.", "Your team delivers your orders, like today.")
    : x.modo === "fallback" ? E2("Primero se le ofrece a tu equipo. Si nadie está en línea o nadie acepta a tiempo, lo lleva DoorDash.", "It is offered to your team first. If nobody is online or nobody accepts in time, DoorDash delivers it.")
      : E2("Cada pedido con delivery lo lleva DoorDash en cuanto lo aceptas.", "Every delivery order is carried by DoorDash as soon as you accept it.") });
  if (x.modo === "off") return out;
  out.push({ type: "group", k: E2("LO QUE PAGA EL CLIENTE CON DOORDASH", "WHAT THE CUSTOMER PAYS WITH DOORDASH") });
  out.push(op(E2("CÓMO SE COBRA", "HOW IT'S CHARGED"), x.cliente, [["fixed", E2("Cargo fijo", "Flat fee")], ["free_over", E2("Gratis desde", "Free from")], ["reduced_over", E2("Rebajado desde", "Reduced from")], ["full", E2("Todo el viaje", "The whole trip")]] as ["fixed" | "free_over" | "reduced_over" | "full", string][], (m) => poner({ cliente: m })));
  if (x.cliente !== "full") out.push(op(E2("EL CLIENTE PAGA", "THE CUSTOMER PAYS"), x.cargo, con([0, 200, 300, 400, 500], x.cargo, A.limites.clienteMin).map((n) => [n, n ? mn(n) : E2("Gratis", "Free")] as [number, string]), (n) => poner({ cargo: n })));
  if (x.cliente === "free_over" || x.cliente === "reduced_over") out.push(op(x.cliente === "free_over" ? E2("GRATIS DESDE UN PEDIDO DE", "FREE FROM AN ORDER OF") : E2("REBAJADO DESDE UN PEDIDO DE", "REDUCED FROM AN ORDER OF"), x.desde, con([2500, 4000, 6000], x.desde, 1).map((n) => [n, mn(n)] as [number, string]), (n) => poner({ desde: n })));
  if (x.cliente === "reduced_over") out.push(op(E2("CARGO REBAJADO", "REDUCED FEE"), x.rebajado, con([0, 100, 200, 300], x.rebajado, A.limites.clienteMin, x.cargo - 1).map((n) => [n, n ? mn(n) : E2("Gratis", "Free")] as [number, string]), (n) => poner({ rebajado: n })));
  if (x.cliente === "full") out.push({ type: "note", tone: "info", t: E2("El cliente paga lo que cuesta el viaje (lo que cotiza DoorDash al pedir). Si al despachar sube, la diferencia la cubres tú, hasta tu tope.", "The customer pays what the trip costs (what DoorDash quotes when ordering). If it goes up at dispatch, you cover the difference, up to your limit.") });
  out.push(op(E2("TOPE QUE CUBRES POR PEDIDO", "MOST YOU COVER PER ORDER"), x.tope, con([0, 300, 500, 800, 1000, 1500], x.tope, 0, A.limites.topeMax).map((n) => [n, n ? mn(n) : E2("Nada", "Nothing")] as [number, string]), (n) => poner({ tope: n }),
    E2("SI PASA, EL PEDIDO VUELVE A TU PANEL", "IF IT GOES OVER, THE ORDER COMES BACK TO YOUR DASHBOARD")));
  const clave = JSON.stringify(x), ej = clave === JSON.stringify(A.valores) ? A.ejemplo : (c.ui.drvEj as { k: string; t: { es: string; en: string } } | undefined)?.k === clave ? (c.ui.drvEj as { t: { es: string; en: string } }).t : null;
  out.push({ type: "kv", items: [{ k: E2("EJEMPLO", "EXAMPLE"), v: ej ? (es ? ej.es : ej.en) : E2("Calculando…", "Calculating…") }] });
  out.push({ type: "note", tone: "ink", icon: "info", t: E2("El cliente nunca paga más de lo que ve al pedir. Lo que pase de ahí lo cubres tú, hasta tu tope.", "The customer never pays more than they see when ordering. Anything above that you cover, up to your limit.") });
  // BP · Una cocina de casa acepta, al encender DoorDash, que cumple las leyes de comida de su estado (queda en la auditoría).
  if (A.cocinaCasa) out.push(A.leyes
    ? { type: "rows", items: [{ icon: "shield", t: E2("Cumplo las leyes de comida de mi estado", "I comply with my state’s food laws"), s: E2("Ya lo aceptaste.", "You already accepted it."), tag: E2("ACEPTADO", "ACCEPTED"), tone: "signal", chev: false, compact: true }] }
    : { type: "rows", items: [{ icon: "shield", t: E2("Cumplo las leyes de comida de mi estado", "I comply with my state’s food laws"), s: E2("Cocinas en casa: para que DoorDash lleve tus pedidos, confirma que tu cocina cumple lo que tu estado pide para vender comida.", "You cook at home: for DoorDash to deliver your orders, confirm your kitchen meets what your state requires to sell food."),
      tgOn: v.leyes, onTg: () => F.set({ leyes: !v.leyes }), chev: false }] });
  return out;
}
