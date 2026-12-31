"use client";
/* Tu cita de taller o de hogar · el estimado (diseño neg-auto-flow.js / neg-hogar-flow.js › citaVals: «Cita auto ·
   estimado», «algo más», «dinero», «listo»). Nada se hace ni se cobra sin tu OK: apruebas línea por línea y solo se retiene
   lo aprobado. Los montos vienen del servidor; aquí solo se suman para mostrar lo que marcas antes de aprobar. */
import { cubierta } from "@/lib/cita-cubierta";
import { rangoCot } from "@/lib/oficios-texto";
import { verAviso } from "@/lib/ver-aviso";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import type { CitaVista } from "@/lib/citas";
import type { LineaEst } from "@/lib/estimados";
import { descuentoVisita, totalCita } from "@/lib/cuenta-cita";
import { alAprobar, dichoTope, porQueTope, seDice, type AlAprobar } from "@/lib/deposito-tope-comun";
import { gratisSiL, visitaCero } from "@/lib/oficios-texto";
import { cuentaTxt, type CuentaCita } from "@/lib/cita-cuenta";
import { MetodoPago, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../pago/MetodoPago";
import { useVerificacion } from "../../pago/Verificacion";
import { citaAccion, estimadoDecidir, extraDecidir } from "./acciones";
import dynamic from "next/dynamic";
import { TarjetasLimpias } from "../../pago/limpio/Tarjetas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";
import { ReciboCita } from "./ReciboCita";
import { siNoContesta } from "@/lib/silencio-texto";

type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
import { usd as dinero } from "@/lib/dinero-comun";
export type PagoEst = { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null;
const EstimadoLimpio = dynamic(() => import("./limpio/Estimado").then((m) => m.EstimadoLimpio), { loading: () => null });

export function EstimadoCliente({ c, cuenta: q, es, pago, aviso, limpio = false }: { limpio?: boolean; c: CitaVista; cuenta: CuentaCita | null; es: boolean; pago: PagoEst; aviso: (t: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const e = c.est!, est = e.estimado, d = e.dinero, auto = c.rubro === "auto", recoge = auto && !c.dom /* H-1b · solo en el taller se recoge; en casa y a domicilio, no */, paso = c.paso ?? "", who = c.negocio.nombre;
  const abierto = paso === "est" && est?.st === "sent";
  const [sel, setSel] = useState<string[]>(() => (est ? est.lineas.filter((l) => l.urg === "now").map((l) => l.id) : []));
  // HGR-9 · Llegó otra versión: lo marcado vuelve a lo necesario de esta, nunca queda lo de la anterior.
  const [vSel, setVSel] = useState(est?.v ?? 0);
  // AUT-3 · Si ya estaba mirando otra versión, se le dice; y rechazarlo todo se pregunta antes, porque no se puede deshacer.
  const [otraV, setOtraV] = useState(false), [seguro, setSeguro] = useState(false);
  if (est && est.v !== vSel) { setVSel(est.v); setSel(est.lineas.filter((l) => l.urg === "now").map((l) => l.id)); setOtraV(vSel > 0); setSeguro(false); }
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []), [tarjeta, setTarjeta] = useState<Tarjeta | null>(pago?.tarjetas.find((t) => t.def) ?? pago?.tarjetas[0] ?? null);
  const [hoja, setHoja] = useState(false), [declinada, setDeclinada] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  const correr = async (f: () => Promise<{ ok: true } | { ok: false; msg: { es: string; en: string }; tarjeta?: boolean; cambio?: boolean }>, ok: string) => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await f().catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    // 9n-4 · 3-D Secure: la hoja del banco y, al confirmar, lo MISMO otra vez (la misma llave: el cobro verificado se reusa).
    if (!r.ok && V.pide(r, () => { void correr(f, ok); })) return;
    if (r.ok) { aviso(ok); refrescar(router); } else { setError(es ? r.msg.es : r.msg.en); if ("tarjeta" in r && r.tarjeta && tarjeta) setDeclinada(tarjeta.pm); if ("cambio" in r && r.cambio) refrescar(router); }
  };
  const conTarjeta = d.tarjeta && !!pago;
  // Lo que se retendría con lo marcado (vista previa: el servidor lo vuelve a calcular al aprobar).
  const selL = est ? est.lineas.filter((l) => sel.includes(l.id)) : [], selRep = selL.reduce((n, l) => n + l.tot, 0);
  const base = est?.base ?? d.base, cuenta = { base, credit: est?.credit ?? 0, minimo: est?.minimo ?? false };
  const selCred = descuentoVisita(cuenta.credit, selRep, selL.length > 0, cuenta.minimo), selTot = totalCita({ ...cuenta, lineas: selRep, aprobo: selL.length > 0 });
  const falta = (tot: number) => Math.max(0, tot - d.dep - d.mostrador - d.retenido - d.cobrado), mas = e.mas ?? { sube: 0, retiene: 0 };
  // 25 dic (Hogar) · Con el tope del estado se retiene lo que cabe y el resto se paga en persona al terminar: la misma cuenta que hace el servidor (deposito-tope-comun › alAprobar).
  const conTope = (tot: number) => alAprobar({ total: Math.max(0, tot - d.rebaja), hoy: falta(tot), tarjeta: conTarjeta, tope: e.tope }), selT = conTope(selTot), baseT = conTope(base);
  const selHold = conTarjeta || !selT.toca ? selT.retener : selT.persona, baseHold = conTarjeta || !baseT.toca ? baseT.retener : baseT.persona;
  const vioT = (a?: AlAprobar) => (a?.toca ? { vuelve: a.vuelve, suelta: a.suelta, persona: a.persona } : {}), topeL = (a: AlAprobar) => nm(dichoTope(a, dinero, { tarjeta: conTarjeta, enPersona: d.mostrador }));
  const conMonto = (t: string, n: number) => (n ? `${t} · ${dinero(n)}` : t); // el botón dice lo que se retiene (o se paga) al tocarlo; si no es nada, no dice monto
  // Lo aprobado (con lo que bajó) y si aprobó algún arreglo: sin ninguno, se paga solo la visita (o el diagnóstico).
  const okL = [...(est?.lineas ?? []), ...e.extras].filter((l) => l.dec === "ok"), okFin = okL.reduce((n, l) => n + (l.final ?? l.tot), 0), aprobo = okL.some((l) => !l.extra), soloVisita = !!est && !abierto && !okL.length;
  const tarifa = (l: LineaEst) => `${l.hrs} h${l.rate ? ` × ${dinero(l.rate)}` : ""} = ${dinero(l.lab)}`;
  const CAT: Record<LineaEst["urg"], [string, string, string]> = { now: [E2("NECESARIO AHORA", "NEEDED NOW"), "var(--tl-danger)", E2("Seguridad o la falla que traes.", "Safety or the problem you came in with.")],
    soon: [E2("RECOMENDADO PRONTO", "RECOMMENDED SOON"), "var(--tl-pro-ink)", E2("No es urgente, pero conviene este año.", "Not urgent, but worth doing this year.")], later: [E2("PUEDE ESPERAR", "CAN WAIT"), "rgba(11,14,18,.6)", E2("Te lo dicen para que lo sepas.", "So you know.")] };
  const linea = (l: LineaEst, on: boolean, toca: boolean) => (
    <div key={l.id} role={toca ? "checkbox" : undefined} aria-checked={toca ? on : undefined} tabIndex={toca ? 0 : undefined} aria-label={toca ? `${nm(l.t)} · ${dinero(l.tot)}` : undefined}
      onClick={toca ? () => setSel((s) => (on ? s.filter((x) => x !== l.id) : [...s, l.id])) : undefined}
      onKeyDown={toca ? (ev) => { if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); setSel((s) => (on ? s.filter((x) => x !== l.id) : [...s, l.id])); } } : undefined}
      className={`flex items-start gap-[11px] rounded-[15px] p-3 ${on ? "border-[1.5px] border-ink" : "border border-ink/10"} ${toca ? "cursor-pointer" : ""} ${l.dec === "no" ? "opacity-55" : ""}`}>
      <span className={`mt-px grid h-[22px] w-[22px] flex-none place-items-center rounded-[7px] ${on ? "bg-ink" : "border-[1.5px] border-ink/[.22] bg-white"}`}>{on && <Icon name="check" size={14} color="var(--tl-white)" strokeWidth={2.6} />}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2.5"><span className="min-w-0 flex-1 text-[13.5px] font-bold leading-[1.35]">{nm(l.t)}</span><span className="text-[14px] font-extrabold">{l.final != null && l.final < l.tot ? dinero(l.final) : dinero(l.tot)}</span></div>
        {l.dec === "ok" && l.final != null && l.final < l.tot && <div className="mt-0.5 text-[12px] font-bold leading-[1.4] text-open-text">{E2(`Bajó a ${dinero(l.final)} (aprobaste ${dinero(l.tot)})`, `Lowered to ${dinero(l.final)} (you approved ${dinero(l.tot)})`)}</div>}
        <div className="mt-1 text-pretty text-[12px] font-medium leading-[1.45] text-ink/65">{nm(l.why)}</div>
        <div className="mt-[7px] font-mono text-[9.5px] font-semibold leading-[1.6] tracking-[0.03em] text-ink/60">
          {l.parts.length > 0 && <div>{l.parts.map((p) => `${nm(p.n)} ${dinero(p.cents)}`).join(" · ")}</div>}
          <div>{l.hrs ? `${E2("Mano de obra ", "Labor ")}${tarifa(l)}` : E2("Mano de obra incluida", "Labor included")}</div>
          {l.tax > 0 && <div>{E2("Impuesto ", "Tax ")}{dinero(l.tax)}</div>}
          {l.dec && !toca && <div className={l.dec === "ok" ? "text-open-text" : ""}>{l.dec === "ok" ? E2("APROBADA", "APPROVED") : E2("NO APROBADA", "NOT APPROVED")}</div>}
        </div>
      </div>
      <span className="h-[52px] w-[52px] flex-none rounded-xl bg-photo-bg" style={l.foto ? { backgroundImage: fotoFondo(l.foto, 52), backgroundSize: "cover", backgroundPosition: "center" } : undefined} />
    </div>
  );
  const xt = e.extras.find((l) => l.dec == null) ?? null, xtL = e.extras.filter((l) => l.dec != null);
  const tarjetaSub = declinada && tarjeta?.pm === declinada ? E2("TU BANCO LA RECHAZÓ · CAMBIA DE TARJETA", "YOUR BANK DECLINED IT · CHANGE CARD") : E2("SE RETIENE AQUÍ · SE COBRA AL FINAL SOLO LO APROBADO", "HELD HERE · ONLY WHAT YOU APPROVE IS CHARGED AT THE END");
  const tarjetaFila = conTarjeta && (abierto || (paso === "xtra" && xt && mas.retiene > 0 && !c.parar)) && (
    <button type="button" onClick={() => setHoja(true)} className="mt-3 flex w-full items-center gap-3 rounded-[14px] border border-ink/10 px-3 py-2.5 text-left" data-screen-label="Cita · tarjeta">
      <span className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-ink/5"><Icon name="card" size={15} /></span>
      <span className="min-w-0 flex-1"><span className="block text-[13px] font-bold">{tarjeta ? tarjetaL(tarjeta) : E2("Elige tu tarjeta", "Choose your card")}</span>
        <span className="mt-0.5 block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{tarjetaSub}</span></span>
      <span className="text-[12px] font-bold text-action">{E2("Cambiar", "Change")}</span>
    </button>
  );
  const pm = conTarjeta ? tarjeta?.pm ?? null : null, faltaTarjeta = conTarjeta && !tarjeta;
  // AUT-33 y AUT-79 · «Tu dinero» dice lo que hay en la base: lo pagado, lo retenido en cada tarjeta y el depósito que todavía está retenido.
  const vivosDe = (dep: boolean) => d.pagos.filter((p) => p.st === "held" && (p.kind === "deposit") === dep), depRet = vivosDe(true).reduce((n, p) => n + p.retenido, 0), pagado = d.dep + d.cobrado + d.mostrador;
  const porTarjeta = [...vivosDe(false).reduce((M, p) => { const k = p.tarjeta ?? E2("tarjeta", "card"); return M.set(k, (M.get(k) ?? 0) + p.retenido); }, new Map<string, number>())];
  const retenidoL = porTarjeta.length > 1 ? `${E2("Retenido: ", "Held: ")}${porTarjeta.map(([t, n]) => E2(`${dinero(n)} en tu ${t}`, `${dinero(n)} on your ${t}`)).join(E2(" y ", " and "))}` : `${E2("Retenido en tu ", "Held on your ")}${porTarjeta[0]?.[0] ?? E2("tarjeta", "card")}`;
  const depL = d.dep ? E2(`Tu depósito de ${dinero(d.dep)} ya está pagado`, `Your ${dinero(d.dep)} deposit is already paid`) : depRet ? E2(`Tu depósito de ${dinero(depRet)} está retenido y todavía no se cobró`, `Your ${dinero(depRet)} deposit is held and not charged yet`) : "";
  const bancoL = d.banco ? E2(`Tu banco ya te devolvió ${dinero(d.banco)} del depósito por la disputa: no se descuentan de este total.`, `Your bank already returned ${dinero(d.banco)} of the deposit to you through the dispute: it does not come off this total.`) : "";
  // Sin aprobar nada se paga la base; lo que el depósito pase de ahí vuelve al cerrar (lib/deposito-sobra.ts).
  const sobraNada = Math.max(0, d.dep + d.cobrado - base);
  const garantia = c.garantia ? (() => { const [m, mi] = c.garantia.split("|").map(Number); return `${m} ${E2("meses", "months")}${mi ? ` / ${mi!.toLocaleString("en-US")} ${E2("millas", "miles")}` : ""}`; })() : null;
  // 22 dic (D5) · Al cerrar se cobra solo lo que está retenido (d.cierre.tarjeta); lo demás se le paga al negocio en persona y el botón no dice «pagar».
  const seCobra = d.cierre.tarjeta, enLocal = d.cierre.local;
  const cubre = cubierta(c); // HGR-62 · la cubre su plan, vuelve por garantía o es gratis: no paga nada
  // Cuánto bajó lo final de lo aprobado (la rebaja acordada tiene su línea).
  const masBarato = d.apTotal - d.final - d.rebaja;
  // «Algo más»: lo que de verdad sube el total. Si la visita (lo mínimo) ya cubre una parte, sube menos que su precio.
  // S-108 · Los dos números los hace el servidor (estimados › mas): lo que sube el total y lo que se retiene al decir que sí. El botón dice lo que se retiene.
  const totAhora = d.final, sube = xt ? mas.sube : 0, alSi = conTarjeta ? mas.retiene : sube;
  // Ya aprobado y con algo por pagar en persona: por qué no se retuvo todo.
  const yaTope = ((a) => (a?.toca ? a : null))(!abierto && !xt && !d.recibo && enLocal > 0 ? alAprobar({ total: d.final, hoy: 0, tarjeta: conTarjeta, tope: e.tope }) : null);
  const masT = xt && mas.tope && seDice(mas.tope) ? mas.tope : null;
  const visitaL = auto ? E2("el diagnóstico", "the diagnosis") : E2("la visita", "the visit");

  const preT = est && c.pre ? (() => {
    const rep = abierto ? selRep : est.lineas.filter((l) => l.dec === "ok").reduce((n, l) => n + l.tot, 0), mas = c.adds.reduce((n, a) => n + a.cents, 0) /* los extras que eligió también van en el estimado */, inR = rep <= c.pre.hi + mas + 50, extra = (abierto ? selL : est.lineas.filter((l) => l.dec === "ok")).some((l) => l.urg !== "now");
            const rg = rangoCot(c.pre.lo + mas, c.pre.hi + mas);
    return { dentro: inR, t: inR ? E2(`Dentro de tu pre-estimado (${rg}).`, `Within your pre-estimate (${rg}).`)
                : extra ? E2(`Pasa tu pre-estimado (${rg}) porque marcaste trabajos recomendados. Puedes quitarlos.`, `Over your pre-estimate (${rg}) because you checked recommended work. You can uncheck it.`)
                  : E2(`Pasa tu pre-estimado (${rg}). Cada línea explica por qué; pregunta antes de aprobar.`, `Over your pre-estimate (${rg}). Each line explains why; ask before approving.`) };
  })() : null;
  const totales: string[][] = !est ? [] : [...(soloVisita ? [] : [[auto ? E2("Arreglos aprobados", "Repairs approved") : E2("Trabajos aprobados", "Work approved"), dinero(abierto ? selRep : d.aprobado)]]),
                ...(!abierto && okFin < d.aprobado ? [[E2("Bajó el precio final", "Final price went down"), `−${dinero(d.aprobado - okFin)}`]] : []),
                ...(base ? [[auto ? E2("Diagnóstico o servicio", "Diagnosis or service") : E2("Visita", "Visit"), dinero(base)]] : []),
                ...((abierto ? selCred : d.credito) ? [[auto ? E2("Se descuenta el diagnóstico", "Diagnosis credited") : E2("La visita se descuenta", "Visit credited"), `−${dinero(abierto ? selCred : d.credito)}`]] : []),
                ...(!abierto && d.rebaja ? [[E2("Rebaja acordada", "Agreed discount"), `−${dinero(d.rebaja)}`]] : []),
                ...(abierto && d.dep ? [[E2("Depósito pagado", "Deposit paid"), `−${dinero(d.dep)}`]] : []),
                ...(abierto && d.mostrador ? [[E2("Ya pagado en persona", "Already paid in person"), `−${dinero(d.mostrador)}`]] : []),
                ...(!abierto ? [[E2("Total", "Total"), dinero(d.final)]] : [])];
  const listo: string[][] = (cubre ? [[auto ? E2("EL SERVICIO", "THE SERVICE") : E2("LA VISITA", "THE VISIT"), cubre === "plan" ? E2("La cubre tu plan. No le pagas nada al negocio.", "Your plan covers it. You pay the business nothing.") : cubre === "garantia" ? E2("Es por garantía. No le pagas nada al negocio.", "It is under warranty. You pay the business nothing.") : E2("Es gratis. No le pagas nada al negocio.", "It is free. You pay the business nothing.")], [E2("GARANTÍA", "WARRANTY"), garantia ?? (recoge ? E2("Pregunta al recoger", "Ask at pickup") : E2("Pregunta antes de que se vayan", "Ask before they leave"))]] : [[soloVisita ? (auto ? E2("EL DIAGNÓSTICO", "THE DIAGNOSIS") : E2("LA VISITA", "THE VISIT")) : E2("APROBADO", "APPROVED"), dinero(d.apTotal)], ...(d.final < d.apTotal ? [[E2("LO FINAL", "FINAL"), dinero(d.final)]] : []), ...(d.dep ? [[E2("DEPÓSITO PAGADO", "DEPOSIT PAID"), `−${dinero(d.dep)}`]] : []), ...(d.banco ? [[E2("TE LO DEVOLVIÓ TU BANCO", "RETURNED BY YOUR BANK"), dinero(d.banco)]] : []), ...(d.mostrador ? [[E2("PAGADO EN PERSONA", "PAID IN PERSON"), `−${dinero(d.mostrador)}`]] : []), ...(seCobra ? [[E2("SE COBRA A TU TARJETA", "CHARGED TO YOUR CARD"), dinero(seCobra)]] : []), ...(d.vuelve ? [[E2("VUELVE A TU TARJETA", "BACK TO YOUR CARD"), dinero(d.vuelve)]] : []), ...(enLocal || (!seCobra && !d.vuelve) ? [[E2("LE PAGAS AL NEGOCIO", "YOU PAY THE BUSINESS"), dinero(enLocal)]] : []),
              ...(soloVisita ? [] : [[E2("GARANTÍA", "WARRANTY"), garantia ?? (recoge ? E2("Pregunta al recoger", "Ask at pickup") : E2("Pregunta antes de pagar", "Ask before you pay"))]])]);
  const filasDinero: string[][] = [...(base ? [[auto ? E2("Diagnóstico o servicio", "Diagnosis or service") : E2("Visita o servicio", "Visit or service"), dinero(base)]] : []),
              ...[...(est?.lineas ?? []), ...e.extras].filter((l) => l.dec === "ok").map((l) => [nm(l.t), dinero(l.final ?? l.tot)]),
              ...(d.credito ? [[auto ? E2("Se descuenta el diagnóstico", "Diagnosis credited") : E2("La visita se descuenta", "Visit credited"), `−${dinero(d.credito)}`]] : []),
              ...(d.rebaja ? [[E2("Rebaja acordada", "Agreed discount"), `−${dinero(d.rebaja)}`]] : []),
              // Cerrada, el depósito y lo que volvió los dice el pie, con la cuenta hecha.
              ...(!d.recibo && (d.dep || d.vuelve) ? [[E2("Depósito pagado al reservar", "Deposit paid at booking"), `−${dinero(d.dep + d.volvio)}`]] : []),
              ...(!d.recibo && d.mostrador ? [[E2(`Pagado en persona, según ${who}`, `Paid in person, according to ${who}`), `−${dinero(d.mostrador)}`]] : []),
              ...(d.mostradorSobra ? [[E2("Te lo devuelve el negocio, en persona", "The business gives it back, in person"), dinero(d.mostradorSobra)]] : []),
              ...(!d.recibo && d.vuelve ? [[d.volvio >= d.vuelve ? E2("Volvió a tu tarjeta", "Back on your card") : E2("Vuelve a tu tarjeta", "Goes back to your card"), dinero(d.vuelve)]] : [])];
  /* Los textos que pintan las dos vistas (la de hoy y la nueva): una sola fuente. */
  const cubreT = xt ? (E2(`Lo que pagas por ${visitaL} ya cubre ${dinero(xt.tot - sube)} de esto: tu total ${sube ? `pasa de ${dinero(totAhora)} a ${dinero(totAhora + sube)}` : `sigue en ${dinero(totAhora)}`}.`, `What you pay for ${visitaL} already covers ${dinero(xt.tot - sube)} of this: your total ${sube ? `goes from ${dinero(totAhora)} to ${dinero(totAhora + sube)}` : `stays at ${dinero(totAhora)}`}.`)) : "";
  const retieneT = xt ? ([mas.retiene ? E2(`Se retienen ${dinero(mas.retiene)} en tu tarjeta.`, `${dinero(mas.retiene)} is held on your card.`) : "", sube > mas.retiene ? E2(`Lo que ya pagaste cubre ${dinero(sube - mas.retiene)}.`, `What you already paid covers ${dinero(sube - mas.retiene)}.`) : "",
              enLocal ? E2(`Aparte, ${dinero(enLocal)} los pagas en persona, como antes.`, `Separately, you pay ${dinero(enLocal)} in person, as before.`) : ""].filter(Boolean).join(" ")) : "";
  const siT = xt ? (alSi ? `${mas.tope?.suelta ? E2("Sí, hazlo · se retienen ", "Yes, do it · held: ") : E2("Sí, hazlo · +", "Yes, do it · +")}${dinero(alSi)}` : sube ? E2(`Sí, hazlo · tu total pasa a ${dinero(totAhora + sube)}`, `Yes, do it · your total goes to ${dinero(totAhora + sube)}`) : E2(`Sí, hazlo · tu total sigue en ${dinero(totAhora)}`, `Yes, do it · your total stays at ${dinero(totAhora)}`)) : "";
  const numT = est ? (`${auto ? E2("ESTIMADO #", "ESTIMATE #") : E2("PRECIO COMPLETO #", "FULL PRICE #")}${c.numero.replace("C-", "E-")}${est.v > 1 ? ` · V${est.v}` : ""}${c.veh ? ` · ${c.veh.toUpperCase()}` : c.casa ? ` · ${c.casa.toUpperCase()}` : ""}`) : "";
  const porT = est ? (`${E2("Lo hizo ", "By ")}${est.by ?? who}${est.rate ? E2(` · mano de obra ${dinero(est.rate)} la hora`, ` · labor ${dinero(est.rate)}/h`) : ""}`) : "";
  const otraVT = auto ? E2("El taller cambió el estimado. Revísalo otra vez: está marcado lo necesario de esta versión.", "The shop changed the estimate. Review it again: what this version needs is checked.") : E2(`${who} cambió el precio. Revísalo otra vez: está marcado lo necesario de esta versión.`, `${who} changed the price. Review it again: what this version needs is checked.`);
  const retK = conTarjeta ? E2("SE RETIENE AL APROBAR", "HELD ON APPROVAL") : E2("PAGAS AL TERMINAR", "YOU PAY WHEN DONE");
  const retD = conTarjeta ? E2("Se retiene en tu tarjeta; al final se cobra solo lo aprobado y se libera el resto.", "Held on your card; at the end only what you approved is charged and the rest is released.") : (recoge ? E2(`Pagas en ${who} al terminar, en efectivo o tarjeta.`, `You pay at ${who} when done, cash or card.`) : E2("Le pagas al negocio, en persona, al terminar: en efectivo o tarjeta.", "You pay the business, in person, when done: cash or card."));
  const minimoT = est && est.credit > 0 ? (!est.minimo ? gratisSiL(auto, est.credit, E2) : auto
                  ? E2(`Lo mínimo es el diagnóstico de ${dinero(est.credit)}. Si lo que apruebas cuesta menos, pagas ${dinero(est.credit)} con el arreglo incluido; si cuesta más, el diagnóstico se descuenta entero.`, `The minimum is the ${dinero(est.credit)} diagnosis. If what you approve costs less, you pay ${dinero(est.credit)} with the repair included; if it costs more, the diagnosis is fully credited.`)
                  : E2(`Lo mínimo es la visita de ${dinero(est.credit)}. Si lo que apruebas cuesta menos, pagas ${dinero(est.credit)} con el arreglo incluido; si cuesta más, la visita se descuenta entera.`, `The minimum is the ${dinero(est.credit)} visit. If what you approve costs less, you pay ${dinero(est.credit)} with the work included; if it costs more, the visit is fully credited.`)) : "";
  const sinCargoT = `${visitaCero({ dep: d.dep }, es).largo}.`;
  const noD = `${baseHold ? conTarjeta ? E2(`Se retienen ${dinero(baseHold)} por ${visitaL} y se cobran al cerrar.`, `${dinero(baseHold)} is held for ${visitaL} and charged at closing.`) : E2(`Pagas ${dinero(baseHold)} por ${visitaL}, en persona.`, `You pay ${dinero(baseHold)} for ${visitaL}, in person.`)
                      : base ? E2(`No pagas nada más: lo que ya pagaste cubre ${visitaL}.`, `You pay nothing more: what you already paid covers ${visitaL}.`) : E2("No pagas nada.", "You pay nothing.")}${sobraNada ? E2(` Al cerrar, ${dinero(sobraNada)} vuelven a tu tarjeta.`, ` At closing, ${dinero(sobraNada)} goes back to your card.`) : ""} ${E2("Después no se puede cambiar.", "This cannot be changed later.")}`;
  const aprobarT = selL.length ? conMonto(`${E2("Aprobar ", "Approve ")}${selL.length}${selL.length === 1 ? (auto ? E2(" arreglo", " repair") : E2(" trabajo", " item")) : auto ? E2(" arreglos", " repairs") : E2(" trabajos", " items")}`, selHold)
                      : base ? conMonto(baseHold ? E2(`Pagar solo ${visitaL}`, `Pay just ${visitaL}`) : E2(`Solo ${visitaL}, que ya pagaste`, `Just ${visitaL}, already paid`), baseHold) : auto ? E2("No hacer arreglos", "No repairs") : E2("No hacer nada", "Do nothing");
  const soloT = base ? baseHold ? E2(`Solo ${visitaL}: pago ${dinero(baseHold)} y lo dejo así.`, `Just ${visitaL}: I pay ${dinero(baseHold)} and leave it.`) : E2(`Solo ${visitaL}, que ya pagué, y lo dejo así.`, `Just ${visitaL}, which I already paid, and leave it.`) : E2("No aprobar nada por ahora.", "Approve nothing for now.");
  const listoNota = recoge ? E2("Si al recogerlo algo no está bien, dilo antes de irte. Después, en Ayuda con la cita.", "If something is not right at pickup, say so before leaving. Afterwards, use Appointment help.") : E2("Si algo no está bien, dilo antes de que se vayan. Después, en Ayuda con la cita.", "If something is not right, say so before they leave. Afterwards, use Appointment help.");
  const listoT = `${recoge ? E2("Ya lo recogí", "I picked it up") : E2("Todo bien", "All good")}${seCobra ? ` · ${E2("se cobran", "charge")} ${dinero(seCobra)}` : ""}`;
  const localT = E2(`Los ${dinero(enLocal)} se los pagas a ${who}, en efectivo o tarjeta. To'Latino no los cobra.`, `You pay the ${dinero(enLocal)} to ${who}, cash or card. To'Latino does not charge it.`);
  const ahoraK = d.retenido ? E2("RETENIDO AHORA", "HELD NOW") : pagado ? E2("PAGADO HASTA AHORA", "PAID SO FAR") : E2("POR AHORA", "SO FAR");
  const ahoraD = d.retenido ? `${retenidoL}${seCobra < d.retenido ? E2(`. Al final se cobran ${dinero(seCobra)} y se sueltan ${dinero(d.retenido - seCobra)}.`, `. At the end ${dinero(seCobra)} is charged and ${dinero(d.retenido - seCobra)} is released.`) : E2(". Se cobra al final solo lo que aprobaste.", ". Only what you approved is charged at the end.")}${enLocal ? (recoge ? E2(` Pagas ${dinero(enLocal)} en el local.`, ` You pay ${dinero(enLocal)} in person.`) : E2(` Pagas ${dinero(enLocal)} al negocio, en persona.`, ` You pay ${dinero(enLocal)} to the business, in person.`)) : ""}`
              : abierto && conTarjeta ? `${depL ? `${depL}${E2(": se descuenta de lo que apruebes.", ": it comes off what you approve.")}` : E2("Todavía no se ha retenido nada.", "Nothing has been held yet.")} ${E2("Al aprobar se retiene en tu tarjeta solo lo que falte.", "When you approve, only what is left is held on your card.")}`
              : enLocal ? (recoge ? E2(`Pagas ${dinero(enLocal)} en ${who} al terminar.`, `You pay ${dinero(enLocal)} at ${who} when done.`) : E2(`Pagas ${dinero(enLocal)} al negocio, en persona, al terminar.`, `You pay ${dinero(enLocal)} to the business, in person, when done.`)) + (d.dep || d.mostrador || d.banco ? "" : E2(" No se ha cobrado nada en la app.", " Nothing has been charged in the app.")) : d.mostrador ? E2("Lo de en persona ya está pagado. En la app no se cobra otra vez.", "The in-person part is already paid. The app does not charge it again.") : depL ? `${depL}${d.dep ? (d.vuelve ? E2(" y lo cubre todo. Lo que sobra vuelve a tu tarjeta al cerrar.", " and covers everything. What is left over goes back to your card at closing.") : abierto ? E2(": se descuenta de lo que apruebes.", ": it comes off what you approve.") : E2(" y lo cubre todo.", " and covers everything.")) : "."}` : d.banco ? E2("No hay nada más que pagar.", "There is nothing else to pay.") : E2("No se ha cobrado ni retenido nada.", "Nothing has been charged or held.");
  const reciboMas = `${d.liberado ? E2(` Se liberaron ${dinero(d.liberado)}.`, ` ${dinero(d.liberado)} released.`) : ""}${masBarato > 0 ? E2(` Lo final salió ${dinero(masBarato)} más barato de lo aprobado.`, ` The final came in ${dinero(masBarato)} under what you approved.`) : ""}`;
  if (limpio) return <EstimadoLimpio es={es} c={c} cuenta={q} who={who} est={est} xt={xt} xtL={xtL} paso={paso} abierto={abierto} auto={auto} recoge={recoge} conTarjeta={conTarjeta} d={d} mas={mas} masT={masT} selT={selT} yaTope={yaTope?.regla ?? null} topeL={topeL}
    error={error} ocupado={ocupado} sel={sel} marcar={(id, on) => setSel((s) => (on ? (s.includes(id) ? s : [...s, id]) : s.filter((x) => x !== id)))} elegir={setSel} nSel={selL.length} otraV={otraV} seguro={seguro} setSeguro={setSeguro} faltaTarjeta={faltaTarjeta} selHold={selHold} baseHold={baseHold} base={base} sube={sube} alSi={alSi} totAhora={totAhora}
    tarjeta={tarjetaFila ? { t: tarjeta ? tarjetaL(tarjeta) : E2("Elige tu tarjeta", "Choose your card"), d: tarjetaSub, on: () => setHoja(true) } : null}
    textos={{ cubreT, retieneT, siT, numT, porT, otraVT, retK, retD, minimoT, sinCargoT, noD, aprobarT, soloT, listoNota, listoT, localT, ahoraK, ahoraD, reciboMas, bancoL, preT, totales, listo, filasDinero }}
    masSi={() => { if (xt) correr(() => extraDecidir(c.numero, true, pm, { linea: xt.id, ...(conTarjeta ? { retiene: mas.retiene } : {}), ...vioT(mas.tope) }), E2("Aprobado: siguen con eso", "Approved: they go ahead")); }}
    masNo={() => { if (xt) correr(() => extraDecidir(c.numero, false, null, { linea: xt.id }), E2("Listo: no se hace ni se cobra", "Done: not done or charged")); }}
    nada={() => { if (est) correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { v: est.v, ...(conTarjeta ? { retiene: baseHold } : {}), ...vioT(baseT) }), base ? E2(`Listo: pagas solo ${visitaL}`, `Done: you pay just ${visitaL}`) : E2("Listo: no se hace ningún arreglo", "Done: no repairs")); }}
    aprobar={() => { if (!selL.length) return setSeguro(true); if (est) correr(() => estimadoDecidir(c.numero, sel, pm, est.minimo, { v: est.v, ...(conTarjeta ? { retiene: selHold } : {}), ...vioT(selT) }), E2("Aprobado: empiezan con eso", "Approved: they start on it")); }}
    recibir={() => void correr(() => citaAccion(c.numero, "recibi"), recoge ? E2("Listo: cita terminada", "Done: booking finished") : E2("Listo: visita terminada", "Done: visit finished"))}
    hojas={<>{V.hoja}{hoja && pago && <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={declinada} modo={pago.modo} pk={pago.pk} Vista={TarjetasLimpias} nota={E2("Se retiene solo lo que apruebas. Al final se cobra lo final y se libera el resto.", "Only what you approve is held. At the end the final amount is charged and the rest released.")}
      onClose={() => setHoja(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setTarjeta(t); setHoja(false); if (t.pm !== tarjeta?.pm) setError(null); }} />}</>} />;
  return (
    <>
      {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
      {c.esperaEst && (abierto || xt) && (
        <div data-screen-label="Cita · hasta cuándo contestas" className="flex items-start gap-[9px] rounded-[14px] bg-pro/[.16] px-[13px] py-[11px]"><span className="grid flex-none pt-px"><Icon name="clock" size={15} color="var(--tl-pro-ink)" /></span>
          <span className="text-pretty text-[12.5px] font-bold leading-[1.45] text-pro-ink">{nm(siNoContesta(c.esperaEst, "cliente"))}</span></div>)}
      {xt && (
        <div data-screen-label="Cita auto · algo más" className="overflow-hidden rounded-[18px] border-[1.5px] border-pro/60 bg-white">
          <div className="h-[150px] bg-photo-bg" style={xt.foto ? { backgroundImage: fotoFondo(xt.foto, 540), backgroundSize: "cover", backgroundPosition: "center" } : undefined} />
          <div className="p-4">
            <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-pro-ink">{c.parar ? E2("ALGO MÁS · EN REVISIÓN", "SOMETHING ELSE · UNDER REVIEW") : E2("ALGO MÁS · TU OK", "SOMETHING ELSE · YOUR OK")}</div>
            <div className="mt-1.5 flex items-baseline gap-2.5"><span className="min-w-0 flex-1 font-display text-[17px] font-extrabold leading-[1.25] tracking-[-0.02em]">{nm(xt.t)}</span><span className="font-display text-[17px] font-extrabold">{dinero(xt.tot)}</span></div>
            <div className="mt-1.5 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/65">{nm(xt.why)}</div>
            <div className="mt-2 font-mono text-[9.5px] font-semibold leading-[1.6] text-ink/60">{xt.parts.map((p) => `${nm(p.n)} ${dinero(p.cents)}`).join(" · ")}<br />{xt.hrs ? `${E2("Mano de obra ", "Labor ")}${tarifa(xt)}` : E2("Sin mano de obra", "No labor")}{xt.tax > 0 && <><br />{E2("Impuesto ", "Tax ")}{dinero(xt.tax)}</> /* HGR-11 · lo que ya suma el precio de arriba */}</div>
            {sube < xt.tot && <div className="mt-2 text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/70">{cubreT}</div>}
            {masT && !c.parar ? <div data-screen-label="Cita · el máximo del estado" className="mt-2 text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/70">{topeL(masT)}</div>
            : conTarjeta && sube > 0 && !c.parar && <div data-screen-label="Cita · lo que se retiene" className="mt-2 text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/70">{retieneT}</div>}
            {tarjetaFila}
            {c.parar ? <div className="mt-3 text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/70">{E2("Por ahora no tienes que contestar: no se hace ni se cobra mientras el equipo de To'Latino lo revisa.", "You do not have to answer for now: it is not done or charged while the To'Latino team reviews it.")}</div>
            : <div className="mt-3.5 flex flex-col gap-2">
              <div className="grid"><Button size="md" disabled={ocupado || (faltaTarjeta && mas.retiene > 0)} onClick={() => correr(() => extraDecidir(c.numero, true, pm, { linea: xt.id, ...(conTarjeta ? { retiene: mas.retiene } : {}), ...vioT(mas.tope) }), E2("Aprobado: siguen con eso", "Approved: they go ahead"))}>{siT}</Button></div>
              <div className="grid"><Button variant="secondary" size="md" disabled={ocupado} onClick={() => correr(() => extraDecidir(c.numero, false, null, { linea: xt.id }), E2("Listo: no se hace ni se cobra", "Done: not done or charged"))}>{E2("No, déjalo así", "No, leave it")}</Button></div>
            </div>}
          </div>
        </div>
      )}
      {est && (
        <div data-screen-label="Cita auto · estimado" className="rounded-[18px] border border-ink/[.08] bg-white p-4">
          <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{auto ? E2("Estimado", "Estimate") : E2("Precio completo", "Full price")}</div>
          <div className="mt-1.5 font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">{numT}</div>
          {preT && <div data-screen-label="Cita · contra tu pre-estimado" className={`mt-3 flex items-start gap-[9px] rounded-[13px] px-[13px] py-[11px] ${preT.dentro ? "bg-signal/[.14]" : "bg-pro/[.16]"}`}><span className="grid flex-none pt-px"><Icon name={preT.dentro ? "check" : "warning"} size={15} color={preT.dentro ? "var(--tl-open-text)" : "var(--tl-pro-ink)"} /></span>
              <span className="text-pretty text-[12.5px] font-bold leading-[1.45]" style={{ color: preT.dentro ? "var(--tl-open-text)" : "var(--tl-pro-ink)" }}>{preT.t}</span></div>}
          <div className="mt-[3px] text-[12px] font-medium text-ink/60">{porT}</div>
          {abierto && otraV && <div role="status" data-pieza="otra-version" className="mt-3 rounded-[13px] bg-pro/[.16] px-[13px] py-[11px] text-pretty text-[12.5px] font-bold leading-[1.45] text-pro-ink">{otraVT}</div>}
          {(["now", "soon", "later"] as const).map((k) => { const L = est.lineas.filter((l) => l.urg === k); if (!L.length) return null; return (
            <div key={k} className="mt-4">
              <div className="font-mono text-[10px] font-extrabold tracking-[0.14em]" style={{ color: CAT[k][1] }}>{CAT[k][0]}</div>
              <div className="mt-0.5 text-[11.5px] font-medium text-ink/60">{CAT[k][2]}</div>
              <div className="mt-[9px] flex flex-col gap-2">{L.map((l) => linea(l, abierto ? sel.includes(l.id) : l.dec === "ok", abierto))}</div>
            </div>); })}
          <div className="mt-3.5 border-t border-ink/[.08] pt-3">
            <div className="flex flex-col gap-1.5">
              {totales.map(([k, v]) => (
                <div key={k} className="flex gap-2.5"><span className="flex-1 text-[12.5px] font-semibold text-ink/65">{k}</span><span className="text-[13px] font-bold">{v}</span></div>))}
            </div>
            {abierto && (
              <>
                <div className="mt-2.5 flex items-baseline gap-2.5"><span className="flex-1 font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{retK}</span><span className="font-display text-[20px] font-extrabold leading-none">{dinero(selHold)}</span></div>
                <div className="mt-1.5 text-[12px] font-medium text-ink/60">{retD}</div>
                {seDice(selT) && <div data-screen-label="Cita · el máximo del estado" className="mt-2.5 rounded-[13px] bg-action/[.08] px-[13px] py-[11px] text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">{topeL(selT)}</div>}
                {est.credit > 0 && <div data-screen-label="Cita · mínimo la visita" className="mt-1.5 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{minimoT}</div>}
                {!base && !est.credit && d.dep > 0 && <div data-screen-label="Cita · sin cargo de visita" className="mt-1.5 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{sinCargoT}</div>}
                {tarjetaFila}
                {seguro && !selL.length ? (
                  <div data-pieza="no-hacer-nada" className="mt-3 flex flex-col gap-2.5 rounded-[15px] border-[1.5px] border-ink p-3.5">
                    <div className="text-pretty text-[13px] font-bold leading-[1.45]">{auto ? E2("¿Seguro que no quieres ningún arreglo?", "Sure you want no repairs?") : E2("¿Seguro que no quieres ningún trabajo?", "Sure you want no work done?")}</div>
                    <div className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{noD}</div>
                    <div className="grid"><Button size="md" block disabled={ocupado} onClick={() => setSeguro(false)}>{auto ? E2("Volver al estimado", "Back to the estimate") : E2("Volver al precio", "Back to the price")}</Button></div>
                    <div className="grid"><Button variant="secondary" size="md" block disabled={ocupado || (faltaTarjeta && baseHold > 0)} onClick={() => correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { v: est.v, ...(conTarjeta ? { retiene: baseHold } : {}), ...vioT(baseT) }), base ? E2(`Listo: pagas solo ${visitaL}`, `Done: you pay just ${visitaL}`) : E2("Listo: no se hace ningún arreglo", "Done: no repairs"))}>{auto ? E2("Sí, no hacer arreglos", "Yes, no repairs") : E2("Sí, no hacer nada", "Yes, do nothing")}</Button></div>
                  </div>
                ) : <div className="mt-3 flex flex-col gap-2">
                  <div className="grid"><Button size="md" variant={selL.length ? "primary" : "secondary"} block disabled={ocupado || (faltaTarjeta && selHold > 0)} onClick={() => !selL.length ? setSeguro(true) : correr(() => estimadoDecidir(c.numero, sel, pm, est.minimo, { v: est.v, ...(conTarjeta ? { retiene: selHold } : {}), ...vioT(selT) }), E2("Aprobado: empiezan con eso", "Approved: they start on it"))}>
                    {aprobarT}</Button></div>
                  {c.negocio.telefono && <div className="grid"><Button variant="secondary" size="md" icon="phone" block onClick={() => { location.href = `tel:${c.negocio.telefono}`; }}>{`${E2("Llamar a ", "Call ")}${who}`}</Button></div>}
                </div>}
                {sel.length > 0 && <button type="button" onClick={() => setSel([])} className="inline-flex min-h-11 items-center mt-2.5 w-full text-center text-[12px] font-bold leading-[1.45] text-action">{soloT}</button>}
              </>
            )}
          </div>
        </div>
      )}
      {xtL.length > 0 && <div className="flex flex-col gap-2">{xtL.map((l) => linea(l, l.dec === "ok", false))}</div>}
      {paso === "ready" && (
        <div data-screen-label="Cita auto · listo" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
          <div className="font-display text-[17px] font-extrabold leading-[1.2] tracking-[-0.03em]">{recoge ? E2("Al recogerlo", "At pickup") : E2("Al terminar", "When done")}</div>
          <div className="mt-2.5">
            {listo.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[118px_minmax(0,1fr)] gap-2.5 border-t border-ink/[.06] py-[9px]"><span className="font-mono text-[9.5px] font-bold leading-[1.6] tracking-[0.12em] text-ink/60">{k}</span><span className="text-pretty text-[13px] font-semibold leading-[1.45]">{v}</span></div>))}
          </div>
          <div className="mt-2.5 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{listoNota}</div>
          <div className="mt-3.5 grid"><Button size="md" block disabled={ocupado} onClick={() => correr(() => citaAccion(c.numero, "recibi"), recoge ? E2("Listo: cita terminada", "Done: booking finished") : E2("Listo: visita terminada", "Done: visit finished"))}>
            {listoT}</Button></div>
          {enLocal > 0 && <div className="mt-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{localT}</div>}
        </div>
      )}
      {(est || e.extras.length > 0) && (
        <div data-screen-label="Cita auto · dinero" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
          <div className="font-display text-[17px] font-extrabold leading-[1.2] tracking-[-0.03em]">{E2("Tu dinero", "Your money")}</div>
          <div className="mt-2.5 flex flex-col gap-1.5">
            {filasDinero.map(([k, v], i) => (
              <div key={`${k}${i}`} className="flex gap-2.5"><span className="min-w-0 flex-1 text-[12.5px] font-semibold leading-[1.45] text-ink/65">{k}</span><span className="text-[13px] font-bold">{v}</span></div>))}
          </div>
          {d.recibo ? <ReciboCita es={es} r={d.recibo} como={c.enPersona?.como ?? null} negocio={who}
            mas={reciboMas} /> : <>
            <div className="mt-3 flex items-baseline gap-2.5 border-t border-ink/[.08] pt-3">
              <span className="flex-1 font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{ahoraK}</span>
              <span className="font-display text-[20px] font-extrabold leading-none">{dinero(d.retenido || pagado)}</span>
            </div>
            <div className="mt-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{ahoraD}</div>
          </>}
          {yaTope && <div data-screen-label="Cita · por qué queda en persona" className="mt-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{nm(porQueTope(yaTope.regla, dinero))}</div>}
          {bancoL && !cuentaTxt(es, q) && <div data-screen-label="Cita · el banco devolvió el depósito" className="mt-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{bancoL}</div>}
          {cuentaTxt(es, q) && <div data-screen-label="Cita · la cuenta" className="mt-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{cuentaTxt(es, q)}</div>}
        </div>
      )}
      {V.hoja}
      {hoja && pago && (
        <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={declinada} modo={pago.modo} pk={pago.pk} nota={E2("Se retiene solo lo que apruebas. Al final se cobra lo final y se libera el resto.", "Only what you approve is held. At the end the final amount is charged and the rest released.")}
          onClose={() => setHoja(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setTarjeta(t); setHoja(false); if (t.pm !== tarjeta?.pm) setError(null); }} />
      )}
    </>
  );
}
