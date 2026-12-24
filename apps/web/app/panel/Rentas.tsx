"use client";
/* Rentas de herramienta en el panel (4f-2; plan §4f «listas Planes y Rentas», hueco #5 del plan: el diseño no trae esta
   pantalla del panel, se compone con sus bloques). Hoy: apartadas, las que tiene la gente y las devueltas con algo
   pendiente. El detalle: «La recogió» (se cobra la renta y se retiene el depósito), «La devolvió» (qué día; los días tarde se piden y el
   cliente tiene 24 h para contestar: S-86), «No me la han devuelto», «La devolvió con un daño» (foto y monto: el cliente lo ve y decide) y «Cancelar el apartado». */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { RentaFila } from "@/lib/rentas";
import { subirFoto } from "@/lib/subir-foto";
import { rentaAccionPanel } from "./acciones-rentas";
import type { Ctx, Editor } from "./Panel";

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
import { usd as money } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const DIA = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("dom", "Sun"), E2("lun", "Mon"), E2("mar", "Tue"), E2("mié", "Wed"), E2("jue", "Thu"), E2("vie", "Fri"), E2("sáb", "Sat")]; };

export function hoyRentas(c: Ctx): Bloque[] {
  const { E2, es } = c, L = c.citas?.rentas ?? [];
  if (!L.length) return [];
  const fL = (f: string) => { const d = new Date(`${f}T12:00:00Z`); return es ? `${DIA(es)[d.getUTCDay()]} ${d.getUTCDate()} ${MES(es)[d.getUTCMonth()]}` : `${DIA(es)[d.getUTCDay()]} ${MES(es)[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  const fuera = L.filter((x) => x.st === "out").length;
  return [{ type: "rows", k: `${E2("RENTAS", "RENTALS")} · ${fuera} ${E2("FUERA", "OUT")}`, items: L.map((x: RentaFila): Fila => {
    // 27 nov (LAUNCH 9q) · Esperando que el cliente confirme el depósito con su banco (3-D Secure al recoger).
    const t = x.st === "held" ? [E2(`Recoge el ${fL(x.pick)}`, `Picks up ${fL(x.pick)}`), x.banco ? E2("ESPERA SU BANCO", "AWAITING THEIR BANK") : x.cardFailed ? E2("TARJETA NO PASÓ", "CARD DECLINED") : E2("APARTADA", "ON HOLD"), x.banco ? "action" : x.cardFailed ? "danger" : "action"]
      : x.st === "out" && (x.revisa || x.dicho) ? [x.dicho ? E2("Dice que ya la devolvió", "Says they returned it") : E2("No te la han devuelto", "Not returned to you"), x.revisa ? E2("LO REVISA TO’LATINO", "TO’LATINO REVIEWS") : E2("CONFIRMA QUE LLEGÓ", "CONFIRM IT ARRIVED"), "action"]
      : x.st === "out" ? [E2(`Devuelve el ${fL(x.due)}`, `Returns ${fL(x.due)}`), x.tarde ? `${x.tarde} ${x.tarde === 1 ? E2("DÍA TARDE", "DAY LATE") : E2("DÍAS TARDE", "DAYS LATE")}` : E2("LA TIENE", "OUT"), x.tarde ? "danger" : "signal"]
        : [E2("Devuelta", "Returned"), x.dmgSt === "asked" ? E2("DAÑO · ESPERA SU OK", "DAMAGE · AWAITING OK") : x.dmgSt === "disputed" ? E2("DAÑO · LO REVISA TO’LATINO", "DAMAGE · TO’LATINO REVIEWS")
          : x.lateSt === "asked" ? E2("DÍAS TARDE · ESPERA SU OK", "LATE DAYS · AWAITING OK") : x.lateSt === "disputed" || x.dif ? E2("DÍAS TARDE · LO REVISA TO’LATINO", "LATE DAYS · TO’LATINO REVIEWS") : E2("DEVUELTA", "RETURNED"), x.dmgSt || x.dif || x.lateSt === "asked" || x.lateSt === "disputed" ? "action" : "neutral"];
    return { key: x.numero, icon: "wrench", t: `${x.cliente} · ${es ? x.n.es : x.n.en || x.n.es}`, s: `#${x.numero} · ${t[0]}`, tag: t[1], tone: t[2] as Fila["tone"], chev: true, onClick: () => c.det(`renta:${x.numero}`) };
  }) }];
}

export function rentaDetalle(c: Ctx): Sec {
  const { E2, es } = c, x = c.citas?.rentaDet;
  if (!x) return { blocks: [{ type: "head", t: E2("Renta no encontrada", "Rental not found"), onBack: c.closeDet }, { type: "empty", icon: "wrench", t: E2("Esa renta no existe", "That rental does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  // Lo que se está escribiendo (el día recibido, el daño, su foto, las millas) es de ESTA renta: se guarda con su número y nunca pasa a otra.
  const de = (k: string): unknown => c.ui[`${k}:${x.numero}`], pon = (v: Record<string, unknown>) => c.setUi(Object.fromEntries(Object.entries(v).map(([k, z]) => [`${k}:${x.numero}`, z])));
  const nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const fL = (f: string) => { const d = new Date(`${f}T12:00:00Z`); return es ? `${DIA(es)[d.getUTCDay()]} ${d.getUTCDate()} ${MES(es)[d.getUTCMonth()]}` : `${DIA(es)[d.getUTCDay()]} ${MES(es)[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  const stL = { held: E2("APARTADA", "ON HOLD"), out: E2("LA TIENE", "OUT"), back: E2("DEVUELTA", "RETURNED"), cancelled: E2("CANCELADA", "CANCELLED"), expired: E2("VENCIDA", "EXPIRED") }[x.st];
  const depV = !x.dep ? E2("Sin depósito", "No deposit") : `${money(x.dep)}${x.depSt === "retenido" ? E2(" · retenido", " · held") : x.depSt === "soltando" ? E2(" · se está soltando", " · being released") : x.depSt === "liberado" ? E2(" · liberado", " · released") : x.depSt === "descontado" || x.depSt === "parcial" ? `${E2(" · se descontaron ", " · deducted ")}${money(x.depCobrado)}` : x.depSt === "no_retenido" ? E2(" · ya no retenido", " · no longer held") : E2(" · al recoger", " · at pickup")}`;
  const out: (Bloque | null)[] = [
    { type: "head", eye: `${E2("RENTA", "RENTAL")} · ${stL}`, t: nm(x.n), s: `#${x.numero} · ${x.cliente}`, onBack: c.closeDet },
    x.foto ? { type: "photos", cols: 3, items: [{ key: x.foto, bg: `url("${x.foto}")` }] } : null,
    { type: "kv", items: [
      { k: E2("CLIENTE", "CLIENT"), v: x.cliente },
      { k: E2("DÍAS", "DAYS"), v: `${x.dias}${x.week ? E2(" · semana, paga 5", " · week, pays 5") : ""}` },
      { k: E2("RENTA", "RENT"), v: `${money(x.rent)}${x.st === "held" ? E2(" · se cobra al recoger", " · charged at pickup") : E2(" · cobrada", " · charged")}` },
      { k: E2("DEPÓSITO", "DEPOSIT"), v: depV },
      { k: E2("RECOGE", "PICKS UP"), v: fL(x.pick) },
      { k: E2("DEVUELVE", "RETURNS"), v: `${fL(x.due)}${x.tardeHoy ? ` · ${x.tardeHoy} ${x.tardeHoy === 1 ? E2("día tarde", "day late") : E2("días tarde", "days late")}` : ""}` },
      ...(x.tarjeta ? [{ k: E2("TARJETA", "CARD"), v: x.tarjeta }] : []),
    ] },
  ];
  const acc = (a: Parameters<typeof rentaAccionPanel>[2], ok: string, after?: () => void) => c.run(() => rentaAccionPanel(c.d.id, x.numero, a), (r: { aviso?: { es: string; en: string } }) => (r.aviso ? E2(r.aviso.es, r.aviso.en) : ok), after);
  const nombre = x.cliente.split(" ")[0];
  if (x.st === "held") {
    // 27 nov (LAUNCH 9q) · El banco pidió que el cliente confirme el depósito: espera (con lo que le queda); al confirmarlo, la renta se cobra sola.
    // 28 nov (LAUNCH 9q) · O el COBRO de la renta (con el depósito ya retenido, que sigue retenido mientras espera); al confirmarlo, queda cobrada.
    if (x.banco?.que === "renta") out.push({ type: "note", tone: "warn", icon: "clock", t: x.dep
      ? E2(`El banco de ${nombre} pide que confirme el cobro de la renta de ${money(x.rent)}. Le mandamos el aviso con el enlace; le quedan ${x.banco.min} min. El depósito de ${money(x.dep)} sigue retenido. Cuando lo confirme, la renta queda cobrada y te avisamos. No la entregues todavía.`, `${nombre}'s bank asks them to confirm the ${money(x.rent)} rent charge. We sent them the notice with the link; they have ${x.banco.min} min left. The ${money(x.dep)} deposit stays held. Once they confirm, the rent is charged and we let you know. Do not hand it over yet.`)
      : E2(`El banco de ${nombre} pide que confirme el cobro de la renta de ${money(x.rent)}. Le mandamos el aviso con el enlace; le quedan ${x.banco.min} min. Cuando lo confirme, la renta queda cobrada y te avisamos. No la entregues todavía.`, `${nombre}'s bank asks them to confirm the ${money(x.rent)} rent charge. We sent them the notice with the link; they have ${x.banco.min} min left. Once they confirm, the rent is charged and we let you know. Do not hand it over yet.`) });
    else if (x.banco) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`El banco de ${nombre} pide que confirme el depósito de ${money(x.dep)}. Le mandamos el aviso con el enlace; le quedan ${x.banco.min} min. Cuando lo confirme, se cobra la renta sola y te avisamos. No la entregues todavía.`, `${nombre}'s bank asks them to confirm the ${money(x.dep)} deposit. We sent them the notice with the link; they have ${x.banco.min} min left. Once they confirm, the rent is charged by itself and we let you know. Do not hand it over yet.`) });
    else if (x.cardFailed) out.push({ type: "note", tone: "warn", icon: "card", t: E2(`La tarjeta de ${nombre} no pasó al recoger. Ya le pedimos cambiarla; te avisamos cuando lo haga. No la entregues hasta que pase.`, `${nombre}'s card did not go through at pickup. We asked them to change it and will let you know. Do not hand it over until it goes through.`) });
    // S-70 · Lo cobrado por la entrega que se deshizo todavía no vuelve: no se cobra otra vez hasta que vuelva (el servidor decide).
    const falta = !!x.vuelta && x.vuelta.st !== "hecha";
    if (falta) out.push({ type: "note", tone: "warn", icon: "card", t: `${nm(x.vuelta!.t)} ${E2("Hasta entonces no se cobra otra vez.", "Until then nothing is charged again.")}` });
    // S-70 · Antes de su día no se entrega: dice desde cuándo y ofrece proponerlo; con el sí de la persona, «La recogió» se enciende.
    const temprano = x.antes && x.adelanto?.st !== "accepted" && !x.banco;
    if (temprano) out.push({ type: "note", tone: x.adelanto ? "warn" : "info", icon: "clock", t: x.adelanto?.st === "open"
      ? E2(`Le pediste a ${nombre} entregarla antes. Con su sí se enciende «La recogió»; si no contesta, la entregas el ${fL(x.pick)}.`, `You asked ${nombre} to hand it over early. With their yes “Picked up” turns on; if they do not answer, you hand it over on ${fL(x.pick)}.`)
      : x.adelanto ? E2(`${nombre} prefiere recogerla en su día. La entregas desde el ${fL(x.pick)}.`, `${nombre} prefers to pick it up on its day. You can hand it over from ${fL(x.pick)}.`)
        : E2(`La recoge el ${fL(x.pick)}: desde ese día se puede marcar «La recogió». Si quiere llevársela antes, propónselo: ${nombre} lo acepta en su app, y el precio y el día de devolver no cambian.`, `They pick it up on ${fL(x.pick)}: from that day you can tap “Picked up”. If they want it earlier, propose it: ${nombre} accepts in their app, and the price and return day do not change.`) });
    else if (x.antes && !x.banco) out.push({ type: "note", tone: "ok", icon: "check", t: E2(`${nombre} aceptó que se la entregues antes de su día. Se cobra al tocar «La recogió».`, `${nombre} agreed to get it before its day. It is charged when you tap “Picked up”.`) });
    if (!x.banco) out.push({ type: "note", tone: "info", icon: "info", t: x.dep ? E2(`Al tocar «La recogió» se cobran ${money(x.rent)} de renta y se retiene el depósito de ${money(x.dep)} en su tarjeta. Si el banco no deja, no se cobra nada.`, `Tapping “Picked up” charges ${money(x.rent)} rent and holds the ${money(x.dep)} deposit on their card. If the bank declines, nothing is charged.`)
      : E2(`Al tocar «La recogió» se cobran ${money(x.rent)} de renta en su tarjeta.`, `Tapping “Picked up” charges ${money(x.rent)} rent on their card.`) });
    // 4y-4 · Vehículo: la licencia y la edad (21+) se revisan en persona y se anotan las millas al salir.
    const lic = !!de("rnL"), odoS = String(de("rnO") ?? ""), faltaV = x.vehiculo && (!lic || (!!x.mpd && !/^\d{1,7}$/.test(odoS)));
    if (x.vehiculo && !temprano) {
      out.push({ type: "rows", k: E2("ANTES DE ENTREGARLA", "BEFORE HANDING IT OVER"), items: [{ icon: "verified", t: E2("Revisé la licencia y la edad (21+)", "I checked the license and age (21+)"), s: E2("La licencia vigente y a nombre de quien la maneja.", "A valid license in the driver's name."), tgOn: lic, onTg: () => pon({ rnL: !lic }) }] });
      if (x.mpd) out.push({ type: "field", k: E2("MILLAS AL SALIR (ODÓMETRO)", "MILES AT PICKUP (ODOMETER)"), val: odoS, im: "numeric", max: 7, ph: "48210", onChange: (v) => pon({ rnO: v.replace(/\D/g, "").slice(0, 7) }) });
    }
    out.push({ type: "acts", items: [
      ...(temprano ? (x.adelanto ? [] : [{ l: E2("Proponer entregarla hoy", "Propose handing it over today"), v: "primary" as const, icon: "clock", off: c.pending, onClick: () => acc({ que: "proponer" }, E2(`Listo: ${nombre} ya lo ve en su app.`, `Done: ${nombre} can see it in their app.`)) }]) : [
      { l: E2("La recogió", "Picked up"), v: "primary" as const, icon: "check", off: c.pending || faltaV || falta || !!x.banco, onClick: () => acc({ que: "recogio", lic, odo: x.mpd ? Number(odoS) : undefined }, E2(`Listo: ${nombre} la tiene. Renta cobrada.`, `Done: ${nombre} has it. Rent charged.`), () => pon({ rnL: false, rnO: "" })) }]),
      { l: E2("Cancelar el apartado", "Cancel the hold"), v: "secondary", icon: "close", off: c.pending, onClick: () => acc({ que: "cancelar" }, E2("Apartado cancelado: volvió a la tienda.", "Hold cancelled: back on the shelf.")) }] });
  } else if (x.st === "out") {
    // S-86 · Qué día la recibiste: por defecto el que dijo el cliente, o hoy; de la entrega a hoy. Los días tarde cuentan hasta el menor de los dos; la diferencia la decide To'Latino.
    const dano = !!de("rnD"), mas = (f: string, n: number) => new Date(new Date(`${f}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10), entre = (a: string, b: string) => Math.max(0, Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86400000));
    const rec = String(de("rnR") ?? x.dicho ?? x.hoy), min = x.salio ?? x.pick, tarde = entre(x.due, x.dicho && x.dicho < rec ? x.dicho : rec), pide = Math.min(tarde * x.p, x.tope), dif = Math.min((entre(x.due, rec) - tarde) * x.p, x.tope - pide), diasL = (n: number) => E2(`${n} ${n === 1 ? "día" : "días"}`, `${n} ${n === 1 ? "day" : "days"}`);
    const max = Math.max(0, x.dep - pide);
    const dc = Math.min(max, Math.max(100, Number(de("rnC") ?? Math.min(2500, max)))), nota = String(de("rnN") ?? ""), f = de("rnF") as { id: string; url: string } | null | undefined;
    if (x.dicho) out.push({ type: "note", tone: "warn", icon: "clock", t: x.revisa ? E2(`${nombre} dice que la devolvió el ${fL(x.dicho)}. Lo revisa To'Latino con los dos. Si ya la tienes, marca «La devolvió».`, `${nombre} says they returned it on ${fL(x.dicho)}. To'Latino is reviewing it with both of you. If you already have it, tap “Returned”.`)
      : E2(`${nombre} dice que la devolvió el ${fL(x.dicho)}: desde ese día no suman días tarde. Confirma qué día la recibiste. Si no contestas en 48 horas, lo revisa To'Latino.`, `${nombre} says they returned it on ${fL(x.dicho)}: no late days add up after that day. Confirm which day you received it. If you do not answer in 48 hours, To'Latino reviews it.`) });
    else if (x.revisa) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Dijiste que no te la han devuelto: lo revisa To'Latino con los dos. Si aparece, marca «La devolvió».`, `You said it was not returned: To'Latino is reviewing it with both of you. If it shows up, tap “Returned”.`) });
    if (x.dichoFoto) out.push({ type: "photos", k: x.dichoMi != null ? E2(`SU FOTO · ESCRIBIÓ ${x.dichoMi.toLocaleString("en-US")} MI`, `THEIR PHOTO · TYPED ${x.dichoMi.toLocaleString("en-US")} MI`) : E2("SU FOTO DE LA DEVOLUCIÓN", "THEIR RETURN PHOTO"), cols: 3, items: [{ key: x.dichoFoto, bg: `url("${x.dichoFoto}")`, onClick: () => window.open(x.dichoFoto!, "_blank", "noopener") }] });
    // S-70 · Se marcó entregada antes de su día: hasta que llegue, se puede deshacer (todo vuelve y sigue apartada).
    if (x.puedeDeshacer && !dano) {
      // Deshacer devuelve dinero: lo hace quien tiene «Cobros y plan»; los demás leen a quién pedírselo.
      const cobra = c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("pay");
      if (!cobra) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Se marcó entregada antes de su día (${fL(x.pick)}). Si fue un error, pídele al dueño o a alguien con «Cobros y plan» que la deshaga: devuelve dinero a ${nombre}.`, `It was marked as handed over before its day (${fL(x.pick)}). If it was a mistake, ask the owner or someone with “Payouts and plan” to undo it: it refunds money to ${nombre}.`) });
      else out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Se marcó entregada antes de su día (${fL(x.pick)}). Si fue un error, deshazlo: ${nombre} recibe toda la renta${x.dep ? ", se suelta el depósito" : ""} y sigue apartada para ese día.`, `It was marked as handed over before its day (${fL(x.pick)}). If it was a mistake, undo it: ${nombre} gets the full rent back${x.dep ? ", the deposit is released" : ""} and it stays on hold for that day.`) });
      if (cobra) out.push({ type: "acts", items: de("rnU") ? [
        { l: E2("Sí, deshacer y devolver todo", "Yes, undo and refund everything"), v: "danger", icon: "check", off: c.pending, onClick: () => acc({ que: "deshacer" }, E2(`Listo: se le devuelve todo a ${nombre} y sigue apartada.`, `Done: ${nombre} gets everything back and it stays on hold.`), () => pon({ rnU: false })) },
        { l: E2("Volver", "Back"), v: "secondary", icon: "close", off: c.pending, onClick: () => pon({ rnU: false }) }] : [{ l: E2("Deshacer la entrega", "Undo the handover"), v: "secondary", icon: "close", off: c.pending, onClick: () => pon({ rnU: true }) }] });
    }
    // 4y-4 · Vehículo: millas al volver → recorridas, incluidas (por día) y las de más (se descuentan con foto del odómetro).
    const odoS = String(de("rnI") ?? ""), odoN = /^\d{1,7}$/.test(odoS) ? Number(odoS) : null, conOdo = x.vehiculo && x.odoOut != null;
    const odoOk = !conOdo || (odoN != null && odoN >= x.odoOut!), recorrio = conOdo && odoN != null ? odoN - x.odoOut! : 0, incl = (x.mpd ?? 0) * x.dias, deMas = Math.max(0, recorrio - incl), deMasC = deMas * (x.mi ?? 0);
    if (conOdo) {
      out.push({ type: "field", k: E2("MILLAS AL VOLVER (ODÓMETRO)", "MILES AT RETURN (ODOMETER)"), val: odoS, im: "numeric", max: 7, ph: String(x.odoOut), help: E2(`Salió con ${x.odoOut!.toLocaleString("en-US")}.`, `Left with ${x.odoOut!.toLocaleString("en-US")}.`), onChange: (v) => pon({ rnI: v.replace(/\D/g, "").slice(0, 7) }) });
      if (odoN != null && odoOk) out.push({ type: "note", tone: deMas ? "warn" : "ok", icon: "car", t: deMas
        ? E2(`Recorrió ${recorrio.toLocaleString("en-US")} mi; incluidas ${incl.toLocaleString("en-US")}. Millas de más: ${deMas.toLocaleString("en-US")} × ${money(x.mi ?? 0)} = ${money(deMasC)}. Descuéntalas del depósito con la foto del odómetro: ${nombre} la ve antes.`, `Drove ${recorrio.toLocaleString("en-US")} mi; ${incl.toLocaleString("en-US")} included. Extra miles: ${deMas.toLocaleString("en-US")} × ${money(x.mi ?? 0)} = ${money(deMasC)}. Deduct them from the deposit with the odometer photo: ${nombre} sees it first.`)
        : E2(`Recorrió ${recorrio.toLocaleString("en-US")} mi de ${incl.toLocaleString("en-US")} incluidas: no hay millas de más.`, `Drove ${recorrio.toLocaleString("en-US")} of ${incl.toLocaleString("en-US")} included miles: no extra miles.`) });
      if (odoN != null && !odoOk) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`Las millas al volver no pueden ser menos que al salir (${x.odoOut!.toLocaleString("en-US")}).`, `Return miles cannot be less than at pickup (${x.odoOut!.toLocaleString("en-US")}).`) });
    }
    out.push({ type: "step", t: E2("Qué día la recibiste", "Which day you received it"), s: x.dicho ? E2(`${nombre} dice que el ${fL(x.dicho)}.`, `${nombre} says ${fL(x.dicho)}.`) : E2(`Se tenía que devolver el ${fL(x.due)}.`, `It was due on ${fL(x.due)}.`), v: rec === x.hoy ? E2("Hoy", "Today") : fL(rec),
      onM: () => { if (rec > min) pon({ rnR: mas(rec, -1) }); }, onP: () => { if (rec < x.hoy) pon({ rnR: mas(rec, 1) }); } });
    const resto = x.dep - pide - dif;
    out.push({ type: "note", tone: tarde || dif ? "warn" : "info", icon: tarde || dif ? "clock" : "info", t: tarde || dif ? [
      tarde ? E2(`Llegó ${diasL(tarde)} tarde: le pedimos ${money(pide)} a ${nombre}. No se cobra al marcar: tiene al menos 24 horas para decir si no está de acuerdo; si no contesta, queda aceptado.`, `${diasL(tarde)} late: we ask ${nombre} for ${money(pide)}. Nothing is charged when you tap: they have at least 24 hours to say if they disagree; if they do not answer, it counts as accepted.`) : "",
      dif ? E2(`La diferencia entre los dos días (${money(dif)}) la decide To'Latino.`, `To'Latino decides the difference between the two days (${money(dif)}).`) : "",
      tarde * x.p > x.tope ? E2(`El tope es ${money(x.tope)} (${x.dep ? "el depósito" : "lo que costó la renta"}): lo que pasa de ahí no se cobra en la app.`, `The cap is ${money(x.tope)} (${x.dep ? "the deposit" : "what the rental cost"}): anything above it is not charged in the app.`) : "",
      x.dep && x.sinDep ? E2("La retención del depósito ya no está en su tarjeta: lo que se apruebe lo revisa To'Latino.", "The deposit hold is no longer on their card: To'Latino reviews whatever is approved.") : x.dep ? E2(`El depósito sigue retenido hasta que se cierre${resto > 0 ? `; ahí se liberan ${money(resto)}` : ""}.`, `The deposit stays held until it is closed${resto > 0 ? `; then ${money(resto)} is released` : ""}.`) : ""].filter(Boolean).join(" ")
      : x.dep && x.sinDep ? E2("La retención del depósito ya no está en su tarjeta: al devolverla se cierra la renta.", "The deposit hold is no longer on their card: returning it closes the rental.") : x.dep ? E2(`Al tocar «La devolvió» se libera el depósito de ${money(x.dep)}.`, `Tapping “Returned” releases the ${money(x.dep)} deposit.`) : E2("Sin depósito: al devolverla se cierra la renta.", "No deposit: returning it closes the rental.") });
    if (!dano) out.push({ type: "acts", items: [
      { l: E2("La devolvió", "Returned"), v: deMasC ? "secondary" : "primary", icon: "check", off: c.pending || (conOdo && (odoN == null || !odoOk)), onClick: () => acc({ que: "devolvio", dia: rec, odo: odoN ?? undefined }, E2("Listo: devuelta.", "Done: returned."), () => pon({ rnI: "", rnR: null })) },
      ...(x.dep && max >= 100 && deMasC >= 100 ? [{ l: E2("Descontar las millas de más", "Deduct the extra miles"), v: "primary" as const, icon: "car", off: c.pending || !odoOk, onClick: () => pon({ rnD: true, rnC: Math.min(max, deMasC), rnN: E2(`Millas de más: ${deMas} mi × ${money(x.mi ?? 0)}`, `Extra miles: ${deMas} mi × ${money(x.mi ?? 0)}`) }) }] : []),
      ...(x.dep && max >= 100 ? [{ l: E2("La devolvió con un daño", "Returned with damage"), v: "secondary" as const, icon: "warning", off: c.pending || (conOdo && (odoN == null || !odoOk)), onClick: () => pon({ rnD: true }) }] : []),
      ...(!x.revisa && (x.dicho || x.hoy > x.due) ? [{ l: E2("No me la han devuelto", "It has not been returned"), v: "secondary" as const, icon: "close", off: c.pending, onClick: () => acc({ que: "no_volvio" }, E2("Listo: lo revisa To’Latino.", "Done: To’Latino is reviewing it.")) }] : [])] });
    else {
      out.push({ type: "group", k: E2("EL DAÑO · EL CLIENTE LO VE ANTES DE DESCONTAR", "THE DAMAGE · THE CLIENT SEES IT BEFORE ANYTHING IS DEDUCTED") });
      out.push({ type: "photos", k: E2("FOTO · OBLIGATORIA", "PHOTO · REQUIRED"), count: `${f ? 1 : 0}/1`, cols: 3, items: f ? [{ key: f.url, bg: `url("${f.url}")`, onClick: () => pon({ rnF: null }) }] : [],
        addL: E2("Tomar o subir foto", "Take or upload photo"), onAdd: f ? undefined : () => c.pickFiles(false, async (fs) => { const r = await subirFoto(fs[0]!, "privado"); if (r.ok && r.id && r.url) pon({ rnF: { id: r.id, url: r.url } }); else c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo.")); }) });
      out.push({ type: "step", t: E2("Cuánto descontar", "How much to deduct"), s: E2(`Hasta ${money(max)}: lo que queda del depósito.`, `Up to ${money(max)}: what is left of the deposit.`), v: money(dc), onM: () => pon({ rnC: Math.max(500, dc - 500) }), onP: () => pon({ rnC: Math.min(max, dc + 500) }) });
      out.push({ type: "field", area: true, rows: 2, max: 300, k: E2("QUÉ SE DAÑÓ", "WHAT WAS DAMAGED"), val: nota, count: `${nota.length}/300`, ph: E2("Ej.: la manguera llegó cortada", "E.g. the hose came back cut"), onChange: (v) => pon({ rnN: v.slice(0, 300) }) });
      out.push({ type: "note", tone: "info", icon: "shield", t: E2(`${nombre} ve la foto y el monto y decide. Si no está de acuerdo (o no responde en 72 horas), lo revisa To'Latino.${x.sinDep ? "" : " El depósito sigue retenido mientras tanto."}`, `${nombre} sees the photo and amount and decides. If they disagree (or do not answer in 72 hours), To'Latino reviews it.${x.sinDep ? "" : " The deposit stays held meanwhile."}`) });
      out.push({ type: "acts", items: [
        { l: E2("Mandar el daño", "Send the damage"), v: "primary", icon: "check", off: c.pending || !f || nota.trim().length < 4, onClick: () => acc({ que: "dano", cents: dc, foto: f!.id, nota, dia: rec, odo: odoN ?? undefined }, E2(`${nombre} ya ve el daño.`, `${nombre} can see the damage.`), () => pon({ rnD: false, rnF: null, rnN: "", rnC: null, rnR: null })) },
        { l: E2("Volver", "Back"), v: "secondary", icon: "close", off: c.pending, onClick: () => pon({ rnD: false }) }] });
    }
  } else if (x.st === "back") {
    if (x.perdido) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`La retención del depósito ya no está en la tarjeta de ${nombre}: no se descontó nada. Lo revisa To'Latino.`, `The deposit hold is no longer on ${nombre}'s card: nothing was deducted. To'Latino is reviewing it.`) });
    else if (x.abierta && x.dep && x.depSt === "retenido") out.push({ type: "note", tone: "info", icon: "shield", t: E2("El depósito sigue retenido hasta que se cierre.", "The deposit stays held until it is closed.") });
    if (x.perdida) out.push({ type: "note", tone: "warn", icon: "warning", t: E2("To'Latino cerró esta renta: no volvió. La unidad no regresó a tu Tienda; si aparece, súmala en «Lo que rentas».", "To'Latino closed this rental: it did not come back. The unit did not return to your Store; if it shows up, add it in “What you rent”.") });
    if (x.dmgSt) out.push({ type: "note", tone: x.dmgSt === "asked" || x.dmgSt === "disputed" ? "warn" : "ok", icon: "warning", t: x.dmgSt === "asked" ? E2(`Mandaste un daño de ${money(x.dmgC ?? 0)}. Espera el OK de ${nombre}${x.dmgEsperaH != null ? ` (si no responde en ${x.dmgEsperaH} h, lo revisa To'Latino)` : ""}.`, `You sent ${money(x.dmgC ?? 0)} damage. Waiting for ${nombre}'s OK${x.dmgEsperaH != null ? ` (if no answer in ${x.dmgEsperaH} h, To'Latino reviews it)` : ""}.`)
      : x.dmgSt === "disputed" ? (x.dmgCalla ? E2(`${nombre} no contestó a tiempo el daño de ${money(x.dmgC ?? 0)}: lo está revisando To'Latino.`, `${nombre} did not answer about the ${money(x.dmgC ?? 0)} damage in time: To'Latino is reviewing it.`) : E2(`${nombre} no está de acuerdo con el daño de ${money(x.dmgC ?? 0)}: To'Latino lo revisa con los dos.`, `${nombre} disagrees with the ${money(x.dmgC ?? 0)} damage: To'Latino reviews it with both.`))
        : x.dmgSt === "waived" ? E2("To'Latino decidió no descontar el daño.", "To'Latino decided not to deduct the damage.") : x.dmgSt === "failed" ? E2("El daño no se cobró en la app: la retención ya no estaba. Se arregla en el local.", "The damage was not charged in the app: the hold was gone. Settle it in person.")
          : x.dmgSt === "accepted" ? E2(`Aprobado: ${money(x.dmgDec ?? x.dmgC ?? 0)} por el daño. Se descuenta cuando todo quede resuelto.`, `Approved: ${money(x.dmgDec ?? x.dmgC ?? 0)} for the damage. It is deducted once everything is settled.`) : E2(`Se descontaron ${money(x.dmgDec ?? x.dmgC ?? 0)} por el daño.`, `${money(x.dmgDec ?? x.dmgC ?? 0)} deducted for the damage.`) });
    if (x.dmgFoto) out.push({ type: "photos", k: E2("FOTO DEL DAÑO", "DAMAGE PHOTO"), cols: 3, items: [{ key: x.dmgFoto, bg: `url("${x.dmgFoto}")`, onClick: () => window.open(x.dmgFoto!, "_blank", "noopener") }] });
    // 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · Sin depósito, los días tarde se cobran en su tarjeta: si su banco pide que lo
    // confirme, espera (con lo que le queda); si no, lo que se cobró de verdad (nunca «$0 del depósito»).
    if (x.banco?.que === "tarde") out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Llegó ${x.lateD} ${x.lateD === 1 ? "día" : "días"} tarde. El banco de ${nombre} pide que confirme el cobro de los días tarde (${money(x.fijo ?? x.lateD * x.p)}). Le mandamos el aviso con el enlace; le quedan ${Math.max(1, Math.round(x.banco.min / 60))} h. Si no lo confirma, no se cobra nada y se arregla en el local.`,
      `${x.lateD} ${x.lateD === 1 ? "day" : "days"} late. ${nombre}'s bank asks them to confirm the late-days charge (${money(x.fijo ?? x.lateD * x.p)}). We sent them the notice with the link; they have ${Math.max(1, Math.round(x.banco.min / 60))} h left. If they do not confirm it, nothing is charged and it is settled in person.`) });
    else if (x.lateSt || x.lateD) out.push({ type: "note", tone: x.lateSt === "asked" || x.lateSt === "disputed" ? "warn" : "info", icon: "clock", t: `${x.lateD ? E2(`Llegó ${x.lateD} ${x.lateD === 1 ? "día" : "días"} tarde`, `${x.lateD} ${x.lateD === 1 ? "day" : "days"} late`) : E2("Días tarde", "Late days")}: ${
      x.lateSt === "asked" ? E2(`le pedimos ${money(x.lateAsk)} a ${nombre}. ${x.lateHasta ? `Tiene hasta ${x.lateHasta.es} para contestar; si no contesta, queda aceptado.` : "Estamos mandándole el aviso; el plazo empieza cuando salga."}`, `we asked ${nombre} for ${money(x.lateAsk)}. ${x.lateHasta ? `They have until ${x.lateHasta.en} to answer; if they do not, it counts as accepted.` : "We are sending them the notice; the deadline starts when it goes out."}`)
      : x.lateSt === "disputed" ? x.lateCalla ? E2(`los ${money(x.lateAsk)} los está revisando To'Latino.`, `To'Latino is reviewing the ${money(x.lateAsk)}.`) : E2(`${nombre} no está de acuerdo con los ${money(x.lateAsk)}. To'Latino lo revisa con los dos.`, `${nombre} disagrees with the ${money(x.lateAsk)}. To'Latino reviews it with both.`)
      : x.lateSt === "waived" ? E2("no se cobran.", "not charged.") : x.lateSt === "accepted" ? E2(`aprobado, ${money(x.lateC)}. Se cobra cuando todo quede resuelto.`, `approved, ${money(x.lateC)}. It is charged once everything is settled.`)
      : x.lateC > 0 ? x.dep ? E2(`${money(x.lateC)} del depósito.`, `${money(x.lateC)} from the deposit.`) : E2(`se cobraron ${money(x.lateC)} en su tarjeta.`, `${money(x.lateC)} charged to their card.`) : E2("no se cobró nada por la app.", "nothing was charged in the app.")}` });
    const difP = x.dif > 0 && x.difD == null;
    if (difP) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Dijiste que la recibiste el ${fL(x.recibida ?? x.hoy)} y ${nombre} dice que la devolvió el ${fL(x.dicho ?? x.hoy)}. La diferencia (${money(x.dif)}) la decide To'Latino.`, `You said you received it on ${fL(x.recibida ?? x.hoy)} and ${nombre} says they returned it on ${fL(x.dicho ?? x.hoy)}. To'Latino decides the difference (${money(x.dif)}).`) });
    if (x.dichoFoto && x.abierta) out.push({ type: "photos", k: E2("SU FOTO DE LA DEVOLUCIÓN", "THEIR RETURN PHOTO"), cols: 3, items: [{ key: x.dichoFoto, bg: `url("${x.dichoFoto}")`, onClick: () => window.open(x.dichoFoto!, "_blank", "noopener") }] });
    if (x.lateSt === "asked" || x.lateSt === "disputed" || difP) out.push({ type: "acts", items: [{ l: E2("No cobrar los días tarde", "Don’t charge the late days"), v: "secondary", icon: "close", off: c.pending, onClick: () => acc({ que: "sin_tarde" }, E2(`Listo: ${nombre} no paga los días tarde.`, `Done: ${nombre} does not pay the late days.`)) }] });
  } else out.push({ type: "note", tone: "info", icon: "info", t: `${x.st === "expired" ? E2("Pasaron las 48 horas sin que la recogiera: volvió a la tienda.", "48 hours passed without pickup: back on the shelf.") : E2("Se canceló el apartado.", "The hold was cancelled.")} ${x.vuelta ? nm(x.vuelta.t) : E2("No se cobró nada.", "Nothing was charged.")}` });
  return { blocks: out, ed: null };
}
