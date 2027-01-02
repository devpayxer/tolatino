"use client";
/* APP-NEG-TIENDA-APARTADO (diseño neg-tienda-flow.js › bookVals, sobre la vista del Booking de Auto/Hogar):
   1 Tu apartado (lo que apartaste, nota para la tienda, avisos por SMS) → 2 Cuándo pasas (hoy, mañana o pasado; la hora)
   → 3 Revisa y envía (precio, cómo se paga: hoy $0 · en la caja; bueno saber). P-1: si la tienda lo ofrece, «¿Cuándo pagas?» y el desglose con impuesto antes de retener. En escritorio, todo en una página con el
   resumen al lado. Compuesto con el sistema de diseño.
   P-2 · Si lleva algo por encargo, «Cuándo» son los días y horas del encargo (lleno se ve lleno), solo con tarjeta y solo para recoger, y antes de enviar se ven
   el total con impuesto, cuándo se cobra, hasta cuándo contesta la tienda y hasta cuándo se cancela gratis (como el pago de Comida; todo lo decide el servidor). */
import { useTit } from "@/lib/sigla-hora";
import { volverA } from "@/lib/volver-atras";
import { verAlerta, verAviso } from "@/lib/ver-aviso";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ComponentType } from "react";
import type { OpcionesApartar } from "@/lib/apartados";
import { guardarCarrito, leerCarrito, lineaValida, llaveLinea, quedanDe, type Carrito } from "../Tienda";
import { fechasApartado, mandarApartado, verCuenta } from "./acciones";
import { horaPared, leerCampos, masDias, momentoTexto } from "@/lib/encargos-comun";
import type { FechasEncargo } from "@/lib/pedir";
import { unidad, urlFotoPrivada } from "../encargo";
import type { CuentaApartar } from "@/lib/apartados";
import { MetodoPago, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../../pago/MetodoPago";
import { ResumenPago } from "../../../pago/ResumenPago";
import { useVerificacion } from "../../../pago/Verificacion";
import { cuotas, terminos } from "@/lib/layaway-comun";
import { useLlave } from "../../../llave/useLlave"; // Seguridad · S-65
import { guardarIntento, leerIntento, olvidarIntento } from "@/lib/intento-guardado";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";
import { refrescar } from "@/lib/nativo/senal";

type N = "Icon" | "Button" | "StepHeader" | "DateStrip" | "TimeSlots";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, StepHeader, DateStrip, TimeSlots } = UI as unknown as Record<N, ComponentType<any>>;
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
import { usd as dinero } from "@/lib/dinero-comun";
const DOW = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("DOM", "SUN"), E2("LUN", "MON"), E2("MAR", "TUE"), E2("MIÉ", "WED"), E2("JUE", "THU"), E2("VIE", "FRI"), E2("SÁB", "SAT")]; };
export const hL = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; };

/* «AAAA-MM-DD HH:MM» de un instante con el reloj del negocio (para comparar con las fechas del encargo y decirlo). */
const pared = (ms: number, tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ms).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
};

const ApartarL = dynamic(() => import("./ApartarL").then((m) => m.ApartarL), { loading: () => null }); // el diseño nuevo solo se baja con cliente.limpio; la lógica es la misma (useApartar)
export type PropsApartar = Parameters<typeof useApartar>[0];
export function useApartar({ o, es, yo, pago = null, dir = null, tz }: { o: OpcionesApartar; es: boolean; yo: boolean; pago?: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null; dir?: { id: string; label: string; street: string } | null; tz: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [carro, setCarro] = useState<Carrito | null>(null), [paso, setPaso] = useState(0), [nota, setNota] = useState(""), [sms, setSms] = useState(true);
  const [i, setI] = useState(() => Math.max(0, o.dias.findIndex((d) => d.horas.length))), [h, setH] = useState<number | null>(null);
  const [mandando, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  // S-48 · Mientras se vuelven a leer los precios que cambiaron no se puede confirmar: lo que se manda es siempre lo que se ve.
  const [releyendo, releer] = useTransition(), ocupado = mandando || releyendo;
  // Envío de la tienda (4q-2): ¿cómo lo recibes?, la tarjeta (se retiene hoy, se cobra al enviarlo) y la dirección.
  const puedeEnviar = !!o.envio && !!pago, [como, setComo] = useState<"tienda" | "envio">("tienda");
  const [acepto, setAcepto] = useState(false);
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []), [tarjeta, setTarjeta] = useState<Tarjeta | null>(pago?.tarjetas.find((t) => t.def) ?? pago?.tarjetas[0] ?? null), [hojaT, setHojaT] = useState(false);
  // P-1 · «Ahora, con tarjeta» (solo si la tienda lo ofrece) y el desglose que calcula el servidor: se pide otra vez al cambiar artículos, forma o dirección.
  const [paga, setPaga] = useState<"caja" | "ahora">("caja");
  const [cta, setCta] = useState<(CuentaApartar & { de: string }) | null>(null), [vez, setVez] = useState(0);
  const mandado = useRef(false); // Seguridad · S-65
  const llave = useLlave("apartado", o.negocio.id, es, !!yo, (ver) => { olvidarIntento("apartado", o.negocio.id); mandado.current = false; if (ver) guardarCarrito(o.negocio.id, []); }), clave = llave.clave;
  useEffect(() => { setCarro(leerCarrito(o.negocio.id).filter((l) => lineaValida(o.arts, l))); }, [o]);
  const H = String(o.horas);
  const volver = () => volverA(router, `/n/${o.negocio.id}?tab=shop`);
  // TD · Todas las líneas; L · las que todavía hay: de ellas salen los totales. Lo agotado se ve y se quita aquí, antes de enviar.
  const TD = (carro ?? []).map((l) => { const a = o.arts.find((x) => x.id === l.item)!; return { ...l, a, k: llaveLinea(l), t: a?.tallas.find((z) => z.id === l.v) ?? null, hay: quedanDe(o.arts, l) }; }).filter((l) => l.a), L = TD.filter((l) => l.hay > 0);
  const mal = TD.find((l) => l.hay < l.qty);
  const sub = L.reduce((s, l) => s + l.a.precio * l.qty, 0), n = L.reduce((s, l) => s + l.qty, 0);
  // Layaway (4r): si lo apartado va en plan, el acuerdo por escrito (el mismo texto que guarda el servidor) y la tarjeta del abono.
  // P-2 · Con algo por encargo, todo sale para el día que se elija: se recoge y se paga en línea.
  const hayEnc = L.some((l) => !!l.a.encargo), mezcla = hayEnc && L.some((l) => !l.a.encargo);
  const conPlan = !hayEnc && !!o.plan && !!pago && L.length > 0 && L.every((l) => l.a.k === "plan"), cu = conPlan ? cuotas(sub, o.plan!) : null, acuerdo = conPlan ? terminos(o.negocio.nombre, sub, o.plan!) : null;
  const envio = como === "envio" && puedeEnviar && !conPlan && !hayEnc;
  const puedePagar = o.pagoLinea && !!pago && !envio && !conPlan && !hayEnc, ahora = puedePagar && paga === "ahora", conCobro = envio || ahora || hayEnc;
  const lineasC = L.map((l) => ({ item: l.item, qty: l.qty }));
  const de = conCobro && lineasC.length ? JSON.stringify([hayEnc ? "encargo" : envio ? "envio" : "pagado", envio ? dir?.id ?? null : null, lineasC, vez]) : "";
  // P-2 · Los días y las horas del encargo (los da el servidor); un día sin cupo sale lleno.
  const [fe, setFe] = useState<FechasEncargo | null>(null), [diaE, setDiaE] = useState<string | null>(null), [horaE, setHoraE] = useState<string | null>(null), [corregir, setCorregir] = useState<string | null>(null);
  const kEnc = hayEnc ? JSON.stringify(lineasC) : "";
  useEffect(() => {
    if (!kEnc) { setFe(null); return; }
    let vivo = true;
    fechasApartado(o.negocio.id, JSON.parse(kEnc) as { item: string; qty: number }[]).then((r) => {
      if (!vivo) return;
      setFe(r);
      setDiaE((d) => (r.ok && r.dias.some((x) => x.fecha === d && !x.lleno) ? d : null));
    }).catch(() => { if (vivo) setFe({ ok: false, msg: { es: "No se pudieron cargar los días. Recarga la página.", en: "Could not load the days. Reload the page." } }); });
    return () => { vivo = false; };
  }, [kEnc, vez, o.negocio.id]);
  const diaOk = fe?.ok ? fe.dias.find((x) => x.fecha === diaE && !x.lleno) ?? null : null, horaOk = diaOk && horaE && diaOk.horas.includes(horaE) ? horaE : null;
  const cuandoT = (x: string) => momentoTexto(x)[es ? "es" : "en"];
  // Los tres momentos de un encargo, con el reloj de la tienda: para cuándo, hasta cuándo se cancela gratis y hasta cuándo contesta (24 h como mucho).
  const paraT = diaOk && horaOk ? cuandoT(`${diaOk.fecha} ${horaOk}`) : null;
  const cancela = fe?.ok && diaOk && horaOk ? `${masDias(diaOk.fecha, -fe.lead)} ${horaOk}` : null;
  const contesta = fe?.ok && cancela ? (() => { const a = pared(Date.now() + Math.min(24, fe.responderH) * 3600e3, tz); return a < cancela ? a : cancela; })() : null;
  // Lo que falte de personalizar (el producto cambió desde que se agregó) se corrige antes de enviar.
  const sinDato = L.find((l) => l.a.encargo && !leerCampos(l.a.encargo.campos, l.c).ok);
  const corto = L.find((l) => l.a.encargo && L.filter((x) => x.item === l.item).reduce((s, x) => s + x.qty, 0) < l.a.encargo.min);
  useEffect(() => {
    if (!de) return;
    const [como2, dir2, lineas] = JSON.parse(de) as ["envio" | "pagado", string | null, { item: string; qty: number }[]];
    let vivo = true;
    verCuenta({ negocio: o.negocio.id, lineas, como: como2, dir: dir2 }).then((r) => { if (!vivo) return; if (r.ok) setCta({ sub: r.sub, imp: r.imp, envio: r.envio, total: r.total, de }); else setError(es ? r.msg.es : r.msg.en); })
      .catch(() => { if (vivo) setError(dosIdiomas(es, "No se pudo calcular el total. Revisa tu conexión.", "Could not work out the total. Check your connection.")); });
    return () => { vivo = false; };
  }, [de, o.negocio.id, es]);
  const cuenta = conCobro && cta?.de === de ? cta : null;
  const fee = cuenta ? cuenta.envio : envio && o.envio ? (o.envio.free > 0 && sub >= o.envio.free ? 0 : o.envio.fee) : 0, tot = cuenta ? cuenta.total : sub + fee;
  const totL = conCobro && !cuenta ? "—" : dinero(tot);
  const quitar = (k: string) => { const c = (carro ?? []).filter((l) => llaveLinea(l) !== k); setCarro(c); guardarCarrito(o.negocio.id, c); };
  const dejar = (k: string, qty: number) => { const c = (carro ?? []).map((l) => (llaveLinea(l) === k ? { ...l, qty } : l)); setCarro(c); guardarCarrito(o.negocio.id, c); };
  const talla = (l: (typeof L)[number]) => (l.t ? `${l.a.label ? nm(l.a.label) : E2("Talla", "Size")} ${l.t.label} · ` : "");
  // Sin talla no queda un punto suelto («Nombre × 1»).
  const concepto = (l: (typeof L)[number]) => (l.t ? `${nm(l.a.n)} · ${talla(l)}× ${l.qty}` : `${nm(l.a.n)} × ${l.qty}`);
  // Lo personalizado de una línea: los textos entre comillas.
  const dicho = (l: (typeof L)[number]) => (l.a.encargo?.campos ?? []).filter((x) => x.tipo === "texto" && l.c?.[x.k]).map((x) => `«${l.c![x.k]}»`).join(" · ");
  const dia = o.dias[i] ?? null, dL = (k: string, f: string) => { const d = new Date(`${f}T12:00:00Z`); return k === "hoy" ? E2("Hoy", "Today") : k === "man" ? E2("Mañana", "Tomorrow") : `${DOW(es)[d.getUTCDay()]!.charAt(0)}${DOW(es)[d.getUTCDay()]!.slice(1).toLowerCase()} ${d.getUTCDate()}`; };
  const whenL = dia && h != null ? `${dL(dia.k, dia.f)} · ${hL(h)}` : "—";
  const faltaEnc = !o.encargos || !pago ? E2("La tienda no toma encargos ahora", "The store is not taking special orders now") : sinDato ? E2("Falta personalizar un artículo", "An item still needs your details") : corto ? E2("No llega al mínimo del encargo", "Below the special order minimum") : !paraT ? E2("Elige el día y la hora", "Pick the day and time") : !tarjeta ? E2("Tu tarjeta", "Your card") : null;
  const miss = [!TD.length ? E2("Tu apartado está vacío", "Your hold is empty") : null, mal ? (mal.hay ? E2("Un artículo ya no tiene tantos", "One item no longer has that many") : E2("Quita lo agotado", "Remove what sold out")) : null, hayEnc ? faltaEnc : conPlan ? (!tarjeta ? E2("Tu tarjeta", "Your card") : !acepto ? E2("Acepta el acuerdo del plan", "Accept the plan agreement") : null) : envio ? (!dir ? E2("La dirección del envío", "The shipping address") : !tarjeta ? E2("Tu tarjeta", "Your card") : null) : h == null ? E2("Elige cuándo pasas", "Pick when you come") : ahora && !tarjeta ? E2("Tu tarjeta", "Your card") : null, conCobro && !cuenta && L.length ? E2("Calculando el total", "Working out the total") : null].filter(Boolean) as string[];
  // Solo falta la tarjeta (con sesión): el botón no se apaga, abre la hoja para agregarla o elegirla.
  const soloTarjeta = !!yo && !!pago && !tarjeta && miss.length === 1 && (conPlan || (envio && !!dir) || (ahora && h != null) || (hayEnc && !!paraT && !!o.encargos)), tarjetaL2 = tarjetas.length === 0 ? E2("Agregar tarjeta", "Add card") : E2("Elegir tarjeta", "Choose card");
  const okPaso = paso === 0 ? L.length > 0 && !mal : miss.length === 0;
  // 9k · 3-D Secure: la hoja del banco y, al confirmar, el mismo apartado otra vez con la misma clave.
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  const enviar = async () => {
    if (!yo) return router.push(`/entrar?volver=${encodeURIComponent(location.pathname)}`);
    if (miss.length || ocupado || (!envio && !conPlan && !hayEnc && (!dia || h == null))) return;
    setOcupado(true); setError(null); setCorregir(null);
    const sinLlave = await llave.lista(); if (sinLlave) { setError(llave.dice(sinLlave)); setOcupado(false); return; }
    const fuera = envio || conPlan || hayEnc, contenido = L.map((l) => [l.item, l.qty, l.v ?? null, l.c ?? null]);
    if (!mandado.current) clave.current = leerIntento("apartado", o.negocio.id, contenido)?.clave ?? clave.current;
    mandado.current = true;
    guardarIntento("apartado", o.negocio.id, contenido, { clave: clave.current, total: null, sin: [] });
    const r = await mandarApartado({ negocio: o.negocio.id, lineas: L.map((l) => ({ item: l.item, qty: l.qty, v: l.v ?? null, ...(hayEnc && l.c ? { campos: l.c } : {}) })), dia: fuera ? "" : dia!.f, hora: fuera ? 0 : h!, nota, sms, clave: clave.current, envio: envio && tarjeta ? { pm: tarjeta.pm, dir: dir?.id ?? null } : null, plan: conPlan && cu && tarjeta ? { pm: tarjeta.pm, acepto, visto: { abono: cu.abono, cuota: cu.pagos[0]!, regla: o.plan! } } : null, pago: (ahora || hayEnc) && tarjeta ? { pm: tarjeta.pm } : null, ...(hayEnc && diaOk && horaOk ? { encargo: { fecha: diaOk.fecha, hora: horaOk } } : {}), visto: tot }).then((x) => { if (x.ok || !("verificar" in x && x.verificar)) olvidarIntento("apartado", o.negocio.id); return x; }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    const nuevo = await llave.contesto(r, r.ok ? `/apartado/${r.numero}` : null);
    setOcupado(false);
    if (!nuevo) return;
    if (r.ok) { guardarCarrito(o.negocio.id, []); router.push(`/apartado/${r.numero}`); } else if (!V.pide(r, () => { void enviar(); })) {
      setError(es ? r.msg.es : r.msg.en); setVez((v) => v + 1);
      // S-48 · Cambió lo que cuesta (o la regla del plan): se lee de nuevo, se enseña y se confirma otra vez; en plan, el acuerdo nuevo se lee y se acepta otra vez.
      if ("cambio" in r && r.cambio) { if (conPlan) { setAcepto(false); setPaso(1); } releer(() => refrescar(router)); verAlerta(); }
      else refrescar(router); // lo que se agotó mientras tanto sale en su línea
      // P-2 · Qué corregir: otro día (se piden otra vez) o una línea (se vuelve a agregar desde la tienda).
      const x = "encargo" in r ? (r.encargo as { fecha?: true; item?: string } | undefined) : undefined;
      if (x?.fecha) { setHoraE(null); setPaso(1); }
      if (x?.item) setCorregir(x.item);
    }
  };
  const sigue = () => { if (paso < 2) { setPaso(paso + 1); window.scrollTo({ top: 0 }); } else void enviar(); };
  const arreglar = (item: string) => { const c = (carro ?? []).filter((l) => l.item !== item); setCarro(c); guardarCarrito(o.negocio.id, c); router.push(`/n/${o.negocio.id}?tab=shop&producto=${item}`); };
  const nombreT = hayEnc ? E2("Tu encargo", "Your special order") : E2("Tu apartado", "Your hold");
  // En plan el abono va con tarjeta y sin impuesto en la app: no se dice que se paga en la caja.
  const LINE = conCobro || conPlan ? E2("Ves el total antes de pagar, sin cargo extra.", "You see the total before paying, no extra fee.") : E2("Pagas en la caja. La tienda suma el impuesto si el artículo lo lleva.", "Pay at the register. The store adds tax if the item is taxable.");
  const planL = !cu ? [] : ([[E2("Abono hoy (se retiene)", "Down payment today (held)"), dinero(cu.abono)], ...cu.pagos.map((p, i) => [`${E2("Pago", "Payment")} ${i + 1} · ${E2(`día ${(i + 1) * o.plan!.cada}`, `day ${(i + 1) * o.plan!.cada}`)}`, dinero(p)]), [E2("Total · sin intereses", "Total · no interest"), dinero(sub)]] as [string, string][]);
  const feeL = o.envio ? (o.envio.fee ? `${dinero(o.envio.fee)}${o.envio.free ? E2(` · gratis desde ${dinero(o.envio.free)}`, ` · free over ${dinero(o.envio.free)}`) : ""}` : E2("Gratis", "Free")) : "";
  const dias = o.dias.map((d, k) => ({ id: `d${k}`, dow: d.k === "hoy" ? E2("HOY", "TODAY") : DOW(es)[new Date(`${d.f}T12:00:00Z`).getUTCDay()], num: String(new Date(`${d.f}T12:00:00Z`).getUTCDate()), off: !d.horas.length }));
  const dias2 = fe?.ok ? fe.dias : [], llenos = dias2.filter((d) => d.lleno);
  const filas: [string, string][] = hayEnc ? [[E2("ARTÍCULOS", "ITEMS"), String(n)], [E2("CÓMO", "HOW"), E2("Por encargo · recoger en tienda", "Made to order · store pickup")], [E2("CUÁNDO", "WHEN"), paraT ?? "—"], [E2("PAGO", "PAYMENT"), `${E2("En línea, con tarjeta", "Online, by card")}${tarjeta ? ` · ${tarjetaL(tarjeta)}` : ""}`]] : conPlan && cu ? [[E2("ARTÍCULOS", "ITEMS"), String(n)], [E2("CÓMO", "HOW"), E2("Plan de pagos · lo recoges al terminar", "Layaway · pick up when paid")], [E2("ABONO", "DOWN PAYMENT"), dinero(cu.abono)], [E2("PAGOS", "PAYMENTS"), `${o.plan!.n} × ${dinero(cu.pagos[0]!)} · ${E2(`cada ${o.plan!.cada} días`, `every ${o.plan!.cada} days`)}`]] : envio ? [[E2("ARTÍCULOS", "ITEMS"), String(n)], [E2("CÓMO", "HOW"), E2("Envío a tu casa", "Ship to your home")], [E2("A DÓNDE", "WHERE TO"), dir ? `${dir.label} · ${dir.street}` : "—"], [E2("LLEGA", "ARRIVES"), E2(`${o.envio?.dias ?? ""} días después de enviarlo`, `${o.envio?.dias ?? ""} days after it ships`)]]
    : [[E2("ARTÍCULOS", "ITEMS"), String(n)], [E2("CÓMO", "HOW"), E2("Recoger en tienda", "Pick up in store")], [E2("CUÁNDO", "WHEN"), whenL], [E2("TE LO GUARDAN", "HELD UNTIL"), E2(`${H} horas`, `${H} hours`)], ...(o.pagoLinea && !!pago ? [[E2("PAGO", "PAYMENT"), ahora ? `${E2("Ahora, con tarjeta", "Now, by card")}${tarjeta ? ` · ${tarjetaL(tarjeta)}` : ""}` : E2("Al recoger, en la tienda", "At pickup, in store")] as [string, string]] : [])];
  const condL = [[E2("Lo recoges", "Pickup"), paraT ?? E2("Elige el día y la hora", "Pick the day and time")],
          [E2("Total con impuesto", "Total with tax"), totL],
          [E2("Se cobra", "You’re charged"), E2("Todo, cuando la tienda confirma (no al recoger)", "In full, when the store confirms (not at pickup)")],
          [E2("La tienda contesta antes del", "The store answers before"), contesta ? cuandoT(contesta) : "—"],
          [E2("Cancelas gratis hasta el", "Free cancellation until"), cancela ? cuandoT(cancela) : "—"]] as const;
  const pay = { screenLabel: "Apartado · pago", priceLabel: E2("PRECIO", "PRICE"), lines: L.map((l) => ({ label: concepto(l), value: dinero(l.a.precio * l.qty) })).concat(conCobro ? [{ label: E2("Impuesto", "Tax"), value: cuenta ? dinero(cuenta.imp) : "—" }] : []).concat(envio ? [{ label: E2("Envío", "Shipping"), value: fee ? dinero(fee) : E2("Gratis", "Free") }] : []), totalLabel: conCobro || conPlan ? E2("Total", "Total") : E2("En la caja", "At the register"), total: totL, howLabel: E2("CÓMO SE PAGA", "HOW YOU PAY"), bar: null,
    rows: hayEnc ? [{ label: E2("Hoy se retiene", "Held today"), sub: E2("No se cobra todavía.", "Not charged yet."), value: totL, dot: "var(--tl-ink)", color: "var(--tl-ink)" }, { label: E2("Al confirmar la tienda", "When the store confirms"), sub: E2("Se cobra todo; al recoger no pagas nada.", "Charged in full; nothing to pay at pickup."), value: totL, dot: "rgba(11,14,18,.18)", color: "var(--tl-ink)" }]
      : conPlan && cu ? [{ label: E2("Hoy se retiene el abono", "Down payment held today"), sub: E2("Se cobra cuando la tienda confirma que lo tiene.", "Charged when the store confirms it has it."), value: dinero(cu.abono), dot: "var(--tl-ink)", color: "var(--tl-ink)" }, { label: E2(`En ${o.plan!.n} pagos`, `In ${o.plan!.n} payments`), sub: E2("En la app o en la tienda; nada se cobra solo.", "In the app or at the store; nothing is charged automatically."), value: dinero(sub - cu.abono), dot: "rgba(11,14,18,.18)", color: "var(--tl-ink)" }]
      : envio ? [{ label: E2("Hoy se retiene", "Held today"), sub: E2("No se cobra todavía.", "Not charged yet."), value: totL, dot: "var(--tl-ink)", color: "var(--tl-ink)" }, { label: E2("Al enviarlo", "When it ships"), sub: E2("Se cobra lo que de verdad te envían.", "You pay for what actually ships."), value: totL, dot: "rgba(11,14,18,.18)", color: "var(--tl-ink)" }]
      : ahora ? [{ label: E2("Hoy se retiene", "Held today"), sub: E2("No se cobra todavía.", "Not charged yet."), value: totL, dot: "var(--tl-ink)", color: "var(--tl-ink)" }, { label: E2("Al recogerlo", "At pickup"), sub: E2("Se cobra cuando la tienda te lo entrega.", "Charged when the store hands it over."), value: totL, dot: "rgba(11,14,18,.18)", color: "var(--tl-ink)" }]
      : [{ label: E2("Hoy", "Today"), sub: E2("Apartar no cobra nada.", "Holding costs nothing."), value: dinero(0), dot: "var(--tl-ink)", color: "var(--tl-ink)" }, { label: E2("En la caja", "At the register"), sub: E2("La tienda suma el impuesto si el artículo lo lleva.", "The store adds tax if the item is taxable."), value: dinero(tot), dot: "rgba(11,14,18,.18)", color: "var(--tl-ink)" }], card: null };
  const buenoL = hayEnc ? [LINE, E2("La tienda confirma o dice que no puede; si no contesta a tiempo, se suelta lo retenido y no se cobra nada.", "The store confirms or says it cannot; if it does not answer in time, the hold is released and nothing is charged."), E2("Se cobra todo cuando confirma y lo recoges el día que elegiste.", "You are charged in full when it confirms and you pick it up on the day you chose."), E2("Verás un código de 4 cifras: dilo al recogerlo, o muestra tu identificación.", "You get a 4-digit code: say it at pickup, or show your ID.")] : [LINE, envio ? E2("Si la tienda no lo tiene o no lo envía en 6 días, se libera lo retenido.", "If the store does not have it or does not ship it within 6 days, the hold is released.") : ahora ? E2(`Si no pasas en ${H} horas, vuelve al estante: se suelta lo retenido y no se cobra nada.`, `If you do not come within ${H} hours, it goes back on the shelf: the hold on your card is released and nothing is charged.`) : E2(`Si no pasas en ${H} horas, vuelve al estante y no se cobra nada.`, `If you do not come within ${H} hours, it goes back on the shelf and nothing is charged.`), E2("La tienda confirma que lo tiene; si falta algo, tú decides si sigues con lo demás.", "The store confirms it has it; if something is missing, you decide whether to keep the rest."), ...(ahora ? [E2("Al confirmar la tienda verás un código de 4 cifras: dilo al recogerlo, o muestra tu identificación.", "Once the store confirms you get a 4-digit code: say it at pickup, or show your ID."), E2("Si la tarjeta no pasa al entregarlo, pagas en la tienda.", "If the card does not go through at pickup, you pay in store.")] : [])];
  const malo = corregir ?? (hayEnc ? sinDato?.item : null) ?? null;
  const T = [nombreT, hayEnc ? E2("Para cuándo", "For when") : conPlan ? E2("El acuerdo y el abono", "Agreement and down payment") : envio ? E2("A dónde y cómo pagas", "Where and how you pay") : E2("Cuándo pasas", "When you come"), E2("Revisa y envía", "Review and send")];
  const hoyL = conCobro || conPlan ? E2("SE RETIENE", "HELD TODAY") : E2("HOY PAGAS", "TODAY YOU PAY"), hoyV = conPlan && cu ? dinero(cu.abono) : conCobro ? totL : dinero(0);
  const botonL = hayEnc ? E2("Enviar encargo", "Send order") : conPlan ? E2("Aceptar y apartar", "Accept and hold") : E2("Apartar", "Hold");
  const yendo = hayEnc ? E2("Enviando…", "Sending…") : E2("Apartando…", "Holding…");
  const barS = conPlan || hayEnc ? E2("SE COBRA AL CONFIRMAR", "CHARGED ON CONFIRMATION") : envio ? E2("SE COBRA AL ENVIARLO", "CHARGED WHEN IT SHIPS") : ahora ? E2("SE COBRA AL ENTREGAR", "CHARGED AT PICKUP") : `${E2("EN LA CAJA ", "AT THE REGISTER ")}${dinero(tot)}`;
  const hojaN = hayEnc ? `${E2("Se retienen ", "Holding ")}${totL}. ${E2("Se cobra todo cuando la tienda confirma.", "Charged in full when the store confirms.")}` : conPlan && cu ? `${E2("Se retiene el abono de ", "Holding the down payment of ")}${dinero(cu.abono)}.` : `${E2("Se retienen ", "Holding ")}${totL}. ${ahora ? E2("Se cobra cuando te lo entregan.", "Charged when they hand it over.") : E2("Se cobra al enviarlo.", "Charged when it ships.")}`;
  const smsT = E2("Avisos por SMS", "Text updates");
  return { smsT, o, es, yo, pago, dir, tz, E2, router, nm, carro, paso, setPaso, nota, setNota, sms, setSms, i, setI, h, setH, ocupado, error, setError, setComo, acepto, setAcepto, tarjetas, setTarjetas, tarjeta, setTarjeta, hojaT, setHojaT, setPaga, llave, H, volver, TD, mal, n, sub, hayEnc, mezcla, conPlan, cu, acuerdo, envio, puedeEnviar, puedePagar, ahora, conCobro, fe, diaE, setDiaE, horaE, setHoraE, diaOk, horaOk, cuenta, quitar, dejar, talla, dicho, dia, miss, soloTarjeta, tarjetaL2, okPaso, V, enviar, sigue, arreglar, nombreT, LINE, planL, feeL, dias, dias2, llenos, filas, condL, pay, buenoL, malo, T, hoyL, hoyV, botonL, yendo, barS, hojaN };
}

export function Apartar({ limpio, ...p }: PropsApartar & { limpio?: boolean }) {
  return limpio ? <ApartarL {...p} /> : <ApartarDeSiempre {...p} />;
}
function ApartarDeSiempre(p: PropsApartar) {
  const tit = useTit(); // OA · la sigla en el título del selector
  const { o, es, yo, pago, dir, tz, E2, router, nm, carro, paso, setPaso, nota, setNota, sms, setSms, i, setI, h, setH, ocupado, error, setError, setComo, acepto, setAcepto, tarjetas, setTarjetas, tarjeta, setTarjeta, hojaT, setHojaT, setPaga, llave, H, volver, TD, mal, n, sub, hayEnc, mezcla, conPlan, cu, acuerdo, envio, puedeEnviar, puedePagar, ahora, conCobro, fe, diaE, setDiaE, horaE, setHoraE, diaOk, horaOk, cuenta, quitar, dejar, talla, dicho, dia, miss, soloTarjeta, tarjetaL2, okPaso, V, enviar, sigue, arreglar, nombreT, LINE, planL, feeL, dias, dias2, llenos, filas, condL, pay, buenoL, malo, T, hoyL, hoyV, botonL, yendo, barS, hojaN } = useApartar(p);
  const tarjetaAp = (
    <div className={`flex items-center gap-3 p-4 ${caja}`}>
      <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[13px] bg-ink"><Icon name="bag" size={20} color="var(--tl-white)" /></span>
      <span className="min-w-0 flex-1"><span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{nombreT.toUpperCase()}</span>
        <span className="mt-1 block text-[14.5px] font-bold leading-[1.3]">{`${n} ${n === 1 ? E2("artículo", "item") : E2("artículos", "items")} · ${dinero(sub)}`}</span>
        <span className="mt-1.5 flex items-center gap-[5px] text-[11.5px] font-bold text-open-text"><Icon name="check" size={13} color="currentColor" />{LINE}</span></span>
      <button type="button" onClick={volver} className="inline-flex min-h-11 flex-none items-center text-[12.5px] font-bold text-action">{E2("Editar", "Edit")}</button>
    </div>
  );
  const lineas = (
    <div className={`flex flex-col gap-2.5 p-4 ${caja}`}>
      {carro && !TD.length && <div className="text-[12.5px] font-medium text-ink/60">{E2("No tienes nada apartado en esta tienda.", "You have nothing on hold at this store.")}</div>}
      {TD.map((l) => (
        <div key={l.k} data-agotado={l.hay ? undefined : ""} className="flex items-center gap-3">
          <span className={`h-12 w-12 flex-none rounded-xl bg-photo-bg ${l.hay ? "" : "opacity-50"}`} style={l.a.foto ? { backgroundImage: fotoFondo(l.a.foto, 48), backgroundSize: "cover", backgroundPosition: "center" } : undefined} />
          <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold leading-[1.3]">{nm(l.a.n)}</span><span className="mt-0.5 block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{`${talla(l)}× ${l.qty}${l.a.encargo && l.a.encargo.pack > 1 ? ` ${unidad(E2, l.a.encargo.pack, l.qty)}` : ""} · ${dinero(l.a.precio * l.qty)}`}</span>
            {l.hay < l.qty && <span className="mt-1 block text-[12px] font-bold text-danger">{l.hay ? E2(l.hay === 1 ? "Solo queda 1" : `Solo quedan ${l.hay}`, `Only ${l.hay} left`) : E2("Se agotó. Quítalo para seguir.", "Sold out. Remove it to continue.")}</span>}
            {l.a.encargo && <span className="mt-0.5 block font-mono text-[9.5px] font-bold tracking-[0.06em] text-action">{E2("POR ENCARGO", "MADE TO ORDER")}</span>}
            {dicho(l) && <span data-personalizado className="mt-1 block break-words text-[12px] font-medium leading-[1.45] text-ink/70">{dicho(l)}</span>}
            {(l.a.encargo?.campos ?? []).filter((x) => x.tipo === "foto" && l.c?.[x.k]).map((x) => <span key={x.k} role="img" aria-label={es ? x.es : x.en || x.es} className="mt-1.5 block h-12 w-12 rounded-[10px] bg-photo-bg bg-cover bg-center" style={{ backgroundImage: fotoFondo(urlFotoPrivada(l.c![x.k]!), 48) }} />)}</span>
          {l.hay > 0 && l.hay < l.qty && <button type="button" onClick={() => dejar(l.k, l.hay)} className="min-h-11 flex-none text-[12px] font-bold text-action">{E2(`Dejar ${l.hay}`, `Keep ${l.hay}`)}</button>}
          <button type="button" onClick={() => quitar(l.k)} aria-label={`${E2("Quitar", "Remove")} ${nm(l.a.n)}`} className="flex-none text-[12px] font-bold text-danger">{E2("Quitar", "Remove")}</button>
        </div>))}
    </div>
  );
  const radio = (on: boolean) => `box-border h-5 w-5 flex-none rounded-full ${on ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`;
  const opcion = (on: boolean) => `flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"}`;
  const planB = conPlan && cu ? (
    <div data-screen-label="Apartado · tu plan" className={`p-4 ${caja}`}>
      <div className={K}>{E2("TU PLAN", "YOUR PLAN")}</div>
      <div className="mt-2.5 flex flex-col">{planL.map(([k, v2], z, arr) =>
        <div key={k} className={`flex justify-between gap-3 py-2 ${z ? "border-t border-ink/[.06]" : ""} ${z === arr.length - 1 ? "font-bold" : ""}`}><span className="text-[13px] font-semibold text-ink/70">{k}</span><span className="text-[13px] font-bold">{v2}</span></div>)}</div>
      <div className="mt-2 text-pretty text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Los días cuentan desde que la tienda confirma que lo tiene. Te lo entregan al terminar de pagar.", "Days count from when the store confirms it has it. You get it when fully paid.")}</div>
    </div>
  ) : null;
  const acuerdoB = conPlan && acuerdo ? (
    <div data-screen-label="Apartado · acuerdo del plan" className={`flex flex-col gap-4 p-4 ${caja}`}>
      <div><div className={K}>{E2("EL ACUERDO, POR ESCRITO", "THE AGREEMENT, IN WRITING")}</div><p className="m-0 mt-2 text-pretty text-[13px] leading-[1.6] text-ink/75">{es ? acuerdo.es : acuerdo.en}</p></div>
      <div><div className={K}>{E2("CON QUÉ PAGAS EL ABONO", "CARD FOR THE DOWN PAYMENT")}</div>
        <div className="mt-2 flex items-center gap-3"><span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-paper"><Icon name="card" size={16} /></span><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{tarjeta ? tarjetaL(tarjeta) : E2("Agrega una tarjeta", "Add a card")}</span><span className="block text-[12px] font-medium text-ink/60">{E2("Se retiene hoy y se cobra cuando confirman.", "Held today, charged when they confirm.")}</span></span><button type="button" onClick={() => setHojaT(true)} className="inline-flex min-h-11 flex-none items-center text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</button></div></div>
      <button type="button" role="checkbox" aria-checked={acepto} onClick={() => setAcepto(!acepto)} className="flex items-start gap-3 text-left"><span className={`mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-[6px] ${acepto ? "bg-ink" : "border-[1.5px] border-ink/25"}`}>{acepto && <Icon name="check" size={13} color="var(--tl-white)" strokeWidth={2.6} />}</span><span className="text-[13px] font-semibold leading-[1.45]">{E2("Leí el acuerdo y lo acepto", "I read the agreement and accept it")}</span></button>
    </div>
  ) : null;
  const comoB = puedeEnviar && !conPlan ? (
    <div data-screen-label="Apartado · cómo lo recibes" className={`p-4 ${caja}`}>
      <div className={K}>{E2("¿CÓMO LO RECIBES?", "HOW DO YOU GET IT?")}</div>
      <div role="radiogroup" aria-label={E2("Cómo lo recibes", "How you get it")} className="mt-2.5 flex flex-col gap-2">
        <button type="button" role="radio" aria-checked={!envio} onClick={() => setComo("tienda")} className={opcion(!envio)}><span className={radio(!envio)} /><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Lo recojo en la tienda", "I pick it up in store")}</span><span className="block text-[12px] font-medium text-ink/60">{o.pagoLinea ? E2("Pagas al recoger o ahora, con tarjeta", "Pay at pickup or now, by card") : E2("Hoy no se cobra nada · pagas en la caja", "Nothing today · pay at the register")}</span></span><span className="text-[12.5px] font-bold">{E2("Gratis", "Free")}</span></button>
        <button type="button" role="radio" aria-checked={envio} onClick={() => setComo("envio")} className={opcion(envio)}><span className={radio(envio)} /><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Envío a tu casa", "Ship to your home")}</span><span className="block text-[12px] font-medium text-ink/60">{`${E2("Llega en ", "Arrives in ")}${o.envio!.dias} ${E2("días · con tarjeta", "days · by card")}`}</span></span><span className="text-right text-[12.5px] font-bold">{feeL}</span></button>
      </div>
    </div>
  ) : null;
  const adonde = (
    <div data-screen-label="Apartado · envío" className={`flex flex-col gap-4 p-4 ${caja}`}>
      <div><div className={K}>{E2("A DÓNDE", "WHERE TO")}</div>
        {dir ? <div className="mt-2 flex items-center gap-3"><span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-paper"><Icon name="pin" size={16} /></span><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{dir.label}</span><span className="block truncate text-[12px] font-medium text-ink/60">{dir.street}</span></span><button type="button" onClick={() => router.push("/cuenta/direcciones")} className="inline-flex min-h-11 flex-none items-center text-[12.5px] font-bold text-action">{E2("Cambiar", "Change")}</button></div>
          : <button type="button" onClick={() => router.push("/cuenta/direcciones")} className="inline-flex min-h-11 items-center mt-2 text-[12.5px] font-bold text-action">{E2("Agrega tu dirección en Mis direcciones", "Add your address in My addresses")}</button>}</div>
      <div><div className={K}>{E2("CÓMO PAGAS", "HOW YOU PAY")}</div>
        <div className="mt-2 flex items-center gap-3"><span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-paper"><Icon name="card" size={16} /></span><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{tarjeta ? tarjetaL(tarjeta) : E2("Agrega una tarjeta", "Add a card")}</span><span className="block text-[12px] font-medium text-ink/60">{E2("Se retiene hoy y se cobra al enviarlo.", "Held today, charged when it ships.")}</span></span><button type="button" onClick={() => setHojaT(true)} className="inline-flex min-h-11 flex-none items-center text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</button></div></div>
      <div className="flex items-start gap-2 rounded-[12px] bg-paper px-3 py-2.5"><span className="grid flex-none pt-0.5"><Icon name="clock" size={14} color="var(--tl-open-text)" /></span><span className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{E2(`La tienda confirma que lo tiene y lo envía; llega en ${o.envio?.dias ?? ""} días después de enviarlo.`, `The store confirms it has it and ships it; it arrives ${o.envio?.dias ?? ""} days after it ships.`)}</span></div>
    </div>
  );
  const notaB = (
    <div className={`flex flex-col gap-4 p-4 ${caja}`}>
      <div>
        <div className="flex justify-between gap-2.5"><span className="font-display text-[16px] font-extrabold tracking-[-0.03em]">{E2("Nota para la tienda", "Note for the store")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / 200</span></div>
        <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 200))} rows={2} aria-label={E2("Nota para la tienda", "Note for the store")} placeholder={E2("Ej.: es para regalo…", "E.g. it is a gift…")} className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" />
      </div>
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Avisos por SMS", "Text updates")}</span><span className="mt-0.5 block text-[12px] font-medium text-ink/60">{hayEnc ? E2("Cuando la tienda conteste y cuando esté listo.", "When the store answers and when it is ready.") : E2("Cuando esté listo y antes de que venza.", "When it is ready and before it expires.")}</span></span>
        <span role="switch" aria-checked={sms} aria-label={E2("Avisos por SMS", "Text updates")} tabIndex={0} onClick={() => setSms(!sms)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSms(!sms); } }} className="relative h-6 w-[42px] flex-none cursor-pointer rounded-full" style={{ background: sms ? "var(--tl-ink)" : "rgba(11,14,18,.15)" }}><span className="absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-[left]" style={{ left: sms ? 21 : 3 }} /></span>
      </div>
    </div>
  );
  const cuando = (
    <div className={`flex flex-col gap-4 p-4 ${caja}`}>
      <div><div className={K}>{E2("DÍA", "DAY")}</div><div className="mt-[11px] grid min-w-0"><DateStrip days={dias} selected={`d${i}`} onSelect={(id: string) => { setI(Number(id.slice(1))); setH(null); }} /></div></div>
      <div><div className={K}>{tit(E2("HORA EN QUE PASAS", "PICKUP TIME"))}</div>
        {dia?.horas.length ? <div className="mt-[9px] grid"><TimeSlots slots={dia.horas.map((m) => ({ t: hL(m), taken: false }))} selected={h != null ? hL(h) : ""} onSelect={(t: string) => { const m = dia.horas.find((z) => hL(z) === t); if (m != null) setH(m); }} /></div>
          : <div className="mt-2 text-[12.5px] font-medium text-ink/60">{E2("Cerrado ese día.", "Closed that day.")}</div>}</div>
      <div className="flex items-start gap-2 rounded-[12px] bg-paper px-3 py-2.5"><span className="grid flex-none pt-0.5"><Icon name="clock" size={14} color="var(--tl-open-text)" /></span><span className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{E2(`Te lo guardan ${H} horas desde esa hora.`, `They keep it ${H} hours from that time.`)}</span></div>
    </div>
  );
  const cardFila = (sub: string) => (
    <div className="mt-2 flex items-center gap-3"><span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-paper"><Icon name="card" size={16} /></span><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{tarjeta ? tarjetaL(tarjeta) : E2("Agrega una tarjeta", "Add a card")}</span><span className="block text-[12px] font-medium text-ink/60">{sub}</span></span><button type="button" onClick={() => setHojaT(true)} className="inline-flex min-h-11 flex-none items-center text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</button></div>
  );
  const paraCuando = (
    <>
      <div data-para-cuando className={`p-4 ${caja}`}>
        <div className={K}>{E2("¿PARA CUÁNDO?", "FOR WHEN?")}</div>
        {mezcla && <div data-mezcla className="mt-2.5 text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">{E2("Todo sale junto para el día que elijas, también lo que no es por encargo.", "Everything comes together on the day you pick, including what isn’t made to order.")}</div>}
        {!fe && <div className="mt-2.5 text-[12.5px] font-medium text-ink/60">{E2("Buscando los días…", "Loading days…")}</div>}
        {fe && !fe.ok && <div role="alert" className="mt-2.5 text-[12.5px] font-semibold leading-[1.5] text-danger">{es ? fe.msg.es : fe.msg.en}</div>}
        {fe?.ok && !dias2.length && <div role="alert" className="mt-2.5 text-[12.5px] font-semibold text-danger">{E2("No quedan días disponibles para este encargo.", "There are no days left for this special order.")}</div>}
        {dias2.length > 0 && (
          <>
            <div className="mt-[11px] grid min-w-0"><DateStrip days={dias2.map((d) => ({ id: d.fecha, dow: d.lleno ? E2("LLENO", "FULL") : DOW(es)[new Date(`${d.fecha}T12:00:00Z`).getUTCDay()], num: String(new Date(`${d.fecha}T12:00:00Z`).getUTCDate()), off: d.lleno }))}
              selected={diaE ?? ""} onSelect={(x: string) => { setDiaE(x); setHoraE(null); setError(null); }} /></div>
            {llenos.length > 0 && <div data-llenos className="mt-2 text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{E2("Sin cupo: ", "Fully booked: ")}{llenos.map((d) => (es ? d.dia.es : d.dia.en)).join(" · ")}</div>}
            {diaOk ? (
              <>
                <div data-dia-elegido className="mt-3 text-[13.5px] font-bold">{es ? diaOk.dia.es : diaOk.dia.en}{diaOk.quedan != null && diaOk.quedan <= 3 ? E2(` · ${diaOk.quedan === 1 ? "queda 1 lugar" : `quedan ${diaOk.quedan} lugares`}`, ` · ${diaOk.quedan} ${diaOk.quedan === 1 ? "spot" : "spots"} left`) : ""}</div>
                <div className="mt-2 grid"><TimeSlots slots={diaOk.horas.map((x) => ({ t: horaPared(x), taken: false }))} selected={horaOk ? horaPared(horaOk) : ""} onSelect={(t: string) => { const x = diaOk.horas.find((z) => horaPared(z) === t); if (x) { setHoraE(x); setError(null); } }} /></div>
              </>
            ) : <div className="mt-2.5 text-[12px] font-medium text-ink/60">{E2("Elige un día para ver las horas.", "Pick a day to see the times.")}</div>}
          </>
        )}
      </div>
      {pago && <div data-screen-label="Apartado · tarjeta del encargo" className={`p-4 ${caja}`}>
        <div className={K}>{E2("CON QUÉ PAGAS", "CARD YOU PAY WITH")}</div>
        {cardFila(E2("Hoy se retiene; se cobra todo cuando la tienda confirma.", "Held today; charged in full when the store confirms."))}
      </div>}
    </>
  );
  /* P-2 · Antes de enviar: cuánto, cuándo se cobra, hasta cuándo contestan y hasta cuándo se cancela gratis. */
  const condiciones = (
    <div data-encargo-condiciones className={`p-4 ${caja}`}>
      <div className={K}>{E2("ANTES DE ENVIAR", "BEFORE YOU SEND")}</div>
      <div className="mt-1.5 flex flex-col">
        {condL.map(([k, v2], z) => (
          <div key={k} className={`flex items-baseline justify-between gap-3.5 py-2.5 ${z ? "border-t border-ink/[.07]" : ""}`}><span className="min-w-0 text-[12.5px] font-medium text-ink/60">{k}</span><span className="max-w-[58%] text-right text-[12.5px] font-bold leading-[1.4]">{v2}</span></div>
        ))}
      </div>
      <div className="mt-1 text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{E2("Después de esa hora solo lo puede cancelar la tienda, y te devuelve lo cobrado.", "After that only the store can cancel it, and you get back what was charged.")}</div>
    </div>
  );
  const pagaB = puedePagar ? (
    <div data-screen-label="Apartado · cuándo pagas" className={`flex flex-col gap-4 p-4 ${caja}`}>
      <div><div className={K}>{E2("¿CUÁNDO PAGAS?", "WHEN DO YOU PAY?")}</div>
        <div role="radiogroup" aria-label={E2("Cuándo pagas", "When you pay")} className="mt-2.5 flex flex-col gap-2">
          <button type="button" role="radio" aria-checked={!ahora} onClick={() => { setPaga("caja"); setError(null); }} className={opcion(!ahora)}><span className={radio(!ahora)} /><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Al recoger, en la tienda", "At pickup, in store")}</span><span className="block text-[12px] font-medium text-ink/60">{E2("Hoy no se cobra nada.", "Nothing is charged today.")}</span></span></button>
          <button type="button" role="radio" aria-checked={ahora} onClick={() => { setPaga("ahora"); setError(null); }} className={opcion(ahora)}><span className={radio(ahora)} /><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Ahora, con tarjeta", "Now, by card")}</span><span className="block text-[12px] font-medium text-ink/60">{E2("Hoy se retiene; se cobra cuando te lo entregan.", "Held today; charged when they hand it over.")}</span></span></button>
        </div></div>
      {ahora && <div><div className={K}>{E2("CON QUÉ PAGAS", "CARD YOU PAY WITH")}</div>
        <div className="mt-2 flex items-center gap-3"><span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-paper"><Icon name="card" size={16} /></span><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{tarjeta ? tarjetaL(tarjeta) : E2("Agrega una tarjeta", "Add a card")}</span><span className="block text-[12px] font-medium text-ink/60">{E2("Si no pasas, se suelta y no se cobra.", "If you do not come, it is released and not charged.")}</span></span><button type="button" onClick={() => setHojaT(true)} className="inline-flex min-h-11 flex-none items-center text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</button></div></div>}
    </div>
  ) : null;
  const resumen = (
    <div className={`overflow-hidden ${caja}`}>
      <div className="border-b border-ink/[.07] px-[15px] py-3.5"><div className={K}>{E2("RESUMEN", "SUMMARY")}</div><div className="mt-[5px] font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em]">{nombreT}</div><div className="mt-1 font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{o.negocio.nombre.toUpperCase()}</div></div>
      <div className="px-[15px] py-0.5">{filas.map(([k, v2], z) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${z ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-right text-[12.5px] font-bold leading-[1.45]">{v2}</span></div>)}</div>
    </div>
  );
  const bueno = (
    <div className={`p-4 ${caja}`}>
      <div className={K}>{E2("BUENO SABER", "GOOD TO KNOW")}</div>
      <div className="mt-3 flex flex-col gap-2.5">{buenoL.map((t, z) => <div key={z} className="flex items-start gap-2.5"><span className="grid flex-none pt-0.5"><Icon name="check" size={13} color="var(--tl-open)" strokeWidth={2.2} /></span><span className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{t}</span></div>)}</div>
    </div>
  );
  const errorBox = (error || malo) ? <div className="flex flex-col gap-2">
    {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
    {malo && <div className="flex"><Button variant="secondary" size="md" onClick={() => arreglar(malo)}>{E2("Corregir", "Fix it")}</Button></div>}
  </div> : null;
  const paso2 = hayEnc ? paraCuando : conPlan ? acuerdoB : envio ? adonde : <>{cuando}{pagaB}</>;
  return (
    <div className="min-h-[100dvh] bg-paper">
      <div data-screen-label="APP-NEG-TIENDA-APARTADO · móvil" className="pb-[150px] lg:hidden">
        <div className="sticky top-[57px] z-20 grid"><StepHeader title={T[paso]} step={paso + 1} total={3} backLabel={E2("Volver", "Back")} onBack={paso > 0 ? () => { setPaso(paso - 1); window.scrollTo({ top: 0 }); } : volver} /></div>
        <div className="flex flex-col gap-3 px-4 pt-4">
          {paso === 0 && <>{tarjetaAp}{lineas}{planB}{comoB}{notaB}</>}
          {paso === 1 && paso2}
          {paso === 2 && <>{resumen}{hayEnc && condiciones}<ResumenPago {...pay} />{bueno}</>}
          {errorBox}
        </div>
        <div data-screen-label="Apartado · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px]">
          <div className="flex items-center gap-3.5">
            <div className="flex-none pl-1"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{hoyL}</div><div className="mt-1 font-display text-[19px] font-extrabold leading-none tracking-[-0.02em]">{hoyV}</div>
              <div className="mt-1 font-mono text-[8.5px] font-semibold tracking-[0.08em] text-ink/60">{barS}</div></div>
            <div className="flex min-w-0 flex-1"><Button block disabled={(!okPaso && !(paso === 2 && soloTarjeta)) || ocupado} onClick={paso === 2 && soloTarjeta ? () => setHojaT(true) : sigue}>{paso === 2 ? (ocupado ? yendo : soloTarjeta ? tarjetaL2 : botonL) : E2("Continuar", "Continue")}</Button></div>
          </div>
          {!okPaso && miss[0] && !(paso === 2 && soloTarjeta) && <div className="mt-[9px] text-center font-mono text-[9.5px] font-semibold tracking-[0.1em] text-pro-ink">{(paso === 0 ? miss[0] : miss[miss.length - 1]!).toUpperCase()}</div>}
        </div>
      </div>
      <div data-screen-label="APP-NEG-TIENDA-APARTADO · desktop" className="mx-auto hidden max-w-[1180px] px-[30px] pb-[60px] pt-[22px] lg:block">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{o.negocio.nombre}</button>
        <div className="mt-3.5"><h1 className="m-0 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em]">{nombreT}</h1><div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{o.negocio.nombre.toUpperCase()}</div></div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_400px] items-start gap-x-12 gap-y-8">
          <div className="flex min-w-0 flex-col gap-[26px]">
            <div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{T[0]}</div><div className="flex flex-col gap-3">{tarjetaAp}{lineas}{planB}{comoB}{notaB}</div></div>
            <div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{T[1]}</div><div className="flex flex-col gap-3">{paso2}</div></div>
            <div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{E2("Antes de enviar", "Before you send")}</div><div className="flex flex-col gap-3">{hayEnc && condiciones}{bueno}</div></div>
          </div>
          <aside className="sticky top-[96px] flex flex-col gap-3">
            {resumen}<ResumenPago {...pay} />
            <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white px-5 py-[18px] shadow-[var(--shadow-float)]">
              {miss.length > 0 && !soloTarjeta && <div className="text-center text-[12px] font-bold text-pro-ink">{miss[0]}</div>}
              <div className="flex items-center gap-3.5">
                <div className="flex-none pl-0.5"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{hoyL}</div><div className="mt-1 font-display text-[21px] font-extrabold leading-none tracking-[-0.02em]">{hoyV}</div></div>
                <div className="flex min-w-0 flex-1"><Button variant="primary" block disabled={(miss.length > 0 && !soloTarjeta) || ocupado} onClick={() => (soloTarjeta ? setHojaT(true) : void enviar())}>{ocupado ? yendo : soloTarjeta ? tarjetaL2 : botonL}</Button></div>
              </div>
              {errorBox}
            </div>
          </aside>
        </div>
      </div>
      {V.hoja}
      {llave.hoja}
      {hojaT && pago && (
        <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={null} modo={pago.modo} pk={pago.pk} nota={hojaN}
          onClose={() => setHojaT(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((Z) => [nueva, ...Z]); setTarjeta(t); setHojaT(false); }} />)}
    </div>
  );
}
