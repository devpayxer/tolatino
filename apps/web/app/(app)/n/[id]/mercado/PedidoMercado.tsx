"use client";
/* APP-NEG-MERC-PEDIDO (neg-merc-flow.js · vistas ab): 1 Tu pedido (líneas con su estimado, cómo lo recibes, si algo no hay, nota)
   · 2 Cuándo (hoy / mañana; pickup cada 30 min, envío en franjas de 1 h, con cupo) · 3 Revisa y envía (lo que se retiene, cómo
   se cobra, bueno saber, tarjeta o pagar en el mercado). Los montos que se ven aquí son para mostrar: el servidor los vuelve a
   calcular y decide. Compuesto con el sistema de diseño (Button, Icon, MetodoPago). */
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { OpcionesMerc } from "@/lib/mercado";
import { MetodoPago, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../../pago/MetodoPago";
import { useVerificacion } from "../../../pago/Verificacion";
import { guardarCarritoMerc, HojaMerc, leerCarritoMerc, lineaMerc, type CarritoMerc } from "../Mercado";
import { opcionesTexto } from "@/lib/merc-texto";
import { enviarMercado } from "./acciones";
import { ofertaDrive } from "@/app/(app)/n/[id]/pagar/acciones-drive";
import type { OfertaDrive } from "@/lib/drive-cliente";
import { plazoFrase } from "@/lib/plazo-txt";
import { edadAlcohol } from "../acciones-pedido";
import { AvisoAlcohol, EdadAlcohol, RechazoAlcohol } from "../../../pago/EdadAlcohol";
import { estadoFecha, fechaParaEnviar, TEXTO_MENOR, TEXTO_MOTIVO, textoAlcohol, type Bi as BiA } from "@/lib/alcohol-pantallas";
import { cargosDe } from "@/lib/margenes-calculo";
import { refrescar } from "@/lib/nativo/senal";
import { useLlave } from "../../../llave/useLlave"; // Seguridad · S-65
import { guardarIntento, leerIntento, olvidarIntento } from "@/lib/intento-guardado";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";

type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
import { impuestoDeLinea, sinTasa, usd as money } from "@/lib/dinero-comun";
const K = "font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-4";
const T17 = "font-display text-[17px] font-extrabold leading-[1.2] tracking-[-0.03em]";

const MercadoL = dynamic(() => import("./MercadoL").then((m) => m.MercadoL), { loading: () => null }); // el diseño nuevo solo se baja con cliente.limpio; la lógica es la misma (usePedidoMercado)
export type PropsPedidoMercado = Parameters<typeof usePedidoMercado>[0];
export function usePedidoMercado({ o, es, yo, pago }: { o: OpcionesMerc; es: boolean; yo: boolean; pago: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const router = useRouter();
  const [cart, setCart] = useState<CarritoMerc | null>(null), [listo, setListo] = useState(false);
  useEffect(() => { const c = leerCarritoMerc(); setCart(c && c.biz === o.negocio.id ? c : null); setListo(true); }, [o.negocio.id]);
  const [modo, setModo] = useState<"pickup" | "delivery">(o.pk ? "pickup" : "delivery"), [sub, setSub] = useState(o.sub), [nota, setNota] = useState("");
  const dias = o.dias.filter((d) => (modo === "pickup" ? d.pk : d.dl).some((f) => !f.lleno));
  const [dia, setDia] = useState<"hoy" | "man">("hoy"), [hora, setHora] = useState<string | null>(null);
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []), [tarjeta, setTarjeta] = useState<Tarjeta | null>(pago?.tarjetas.find((t) => t.def) ?? pago?.tarjetas[0] ?? null);
  const [enMercado, setEnMercado] = useState(!pago), [hoja, setHoja] = useState(false), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  // Porción C (regla 13b) · La clave va con el monto que se mandó (como en el pago de comida, Pagar.tsx): el reintento del banco manda la misma; si el monto cambió, sale una
  // clave nueva y se manda la anterior, para que el servidor suelte la verificación que quedó con el monto viejo.
  const intento = useRef<{ clave: string; total: number | null }>({ clave: "", total: null });
  const sinRespuesta = useRef<string[]>([]); // las claves enviadas que nadie contestó (sin señal): el servidor mira si alguna ya es un pedido
  const contestado = useRef(false); // Seguridad · S-65 · el último envío tuvo un «no»: va la llave que diga el servidor
  const llave = useLlave("mercado", o.negocio.id, es, yo, (ver) => { olvidarIntento("mercado", o.negocio.id); intento.current = { clave: "", total: null }; sinRespuesta.current.length = 0; if (ver) guardarCarritoMerc(null); });
  // 9al-8 · Alcohol (plan alcohol §4.2): la edad se pide aquí (la fecha vive solo mientras se escribe), se paga con tarjeta y el rechazo de la base se dice con su
  // motivo. Todo detrás de las banderas del servidor: sin alcohol vendible no hay productos 21+ que pedir y esta parte no sale.
  const [fechaN, setFechaN] = useState(""), [confirmaE, setConfirmaE] = useState(false), [vigenteE, setVigenteE] = useState<boolean | null>(null), [errEdad, setErrEdad] = useState<string | null>(null);
  const [alcErr, setAlcErr] = useState<{ motivo: string; dato: unknown; msg: BiA | null; items: string[] } | null>(null);
  useEffect(() => { if (!dias.some((d) => d.k === dia) && dias[0]) setDia(dias[0].k); setHora(null); }, [modo]); // eslint-disable-line react-hooks/exhaustive-deps
  const lineas = (cart?.lines ?? []).map((l) => ({ l, p: o.prods.find((x) => x.id === l.item) })).filter((x): x is { l: CarritoMerc["lines"][number]; p: OpcionesMerc["prods"][number] } => !!x.p);
  const est = (x: (typeof lineas)[number]) => lineaMerc(x.p, x.l).unit * x.l.q;
  const [driveR, setDriveR] = useState<{ k: string; o: OfertaDrive | null } | null>(null), [avisosDD, setAvisosDD] = useState(false), [vueltaDD, setVueltaDD] = useState(0);
  // P-1 · La línea que se está editando (la del servidor que ya no coincide se abre sola con su motivo). Una línea que no alcanza no deja enviar.
  const [edit, setEdit] = useState<{ i: number; msg: string | null } | null>(null);
  const malas = lineas.filter((x) => !lineaMerc(x.p, x.l).E.ok);
  const alcIds = lineas.filter((x) => x.p.edad > 0).map((x) => x.l.item), conAlcohol = alcIds.length > 0;
  useEffect(() => { if (!conAlcohol) return; let vivo = true; void edadAlcohol().then((v) => { if (vivo) setVigenteE(v); }).catch(() => undefined); return () => { vivo = false; }; }, [conAlcohol]);
  const quitarAlcohol = (ids: string[]) => { if (!cart) return; const fuera = ids.length ? ids : alcIds, n = { ...cart, lines: cart.lines.filter((l) => !fuera.includes(l.item)) }; guardarCarritoMerc(n.lines.length ? n : null); setCart(n.lines.length ? n : null); setAlcErr(null); setError(null); setConfirmaE(false); setFechaN(""); };
  const sub0 = lineas.reduce((a, x) => a + est(x), 0), impDe = (x: (typeof lineas)[number]) => impuestoDeLinea(est(x), x.p.tax), tax = lineas.reduce((a, x) => a + (impDe(x) ?? 0), 0);
  // Porción C (regla 12) · Lo que quedó sin tasa no cuenta como 0: no deja enviar hasta quitarlo.
  const sinT = lineas.filter((x) => impDe(x) === null);
  const pesoT = lineas.filter((x) => x.p.k === "peso").reduce((a, x) => a + est(x) + (impDe(x) ?? 0), 0);
  const local = enMercado || !pago;
  // BO · Cargo de servicio y pedido pequeño (solo con tarjeta; la regla la dio el servidor y aquí solo se muestra: lib/margenes-calculo.ts).
  const KC = cargosDe(o.cargos, sub0, !local);
  // MER-0b (D1) · Con DoorDash encendido, el envío de ESTE carrito lo dice el servidor (el mismo cargo venga quien venga a llevarlo), con lo que DoorDash no lleva. Mientras no se sepa, no se envía.
  const libras = Math.round(lineas.reduce((a, x) => a + (x.p.k === "peso" ? x.l.q : 0), 0) * 100) / 100, conDrive = o.drive && modo === "delivery" && !local && !!o.dir?.dentro && lineas.length > 0;
  const kDrive = `${conDrive}|${o.dir?.id ?? ""}|${sub0}|${libras}|${lineas.map((x) => x.l.item).join(",")}|${vueltaDD}`;
  useEffect(() => {
    if (!conDrive) { setDriveR(null); return; }
    let vivo = true;
    ofertaDrive(o.negocio.id, o.dir!.id, sub0, true, lineas.map((x) => x.l.item), libras).then((r) => { if (vivo) setDriveR({ k: kDrive, o: r }); }).catch(() => { if (vivo) setDriveR({ k: kDrive, o: null }); });
    return () => { vivo = false; };
  }, [kDrive]); // eslint-disable-line react-hooks/exhaustive-deps
  const OR = conDrive && driveR?.k === kDrive ? driveR.o : null, OD = OR && "clave" in OR ? OR : null, soloP = OR && "soloPickup" in OR ? nm(OR.soloPickup) : "", buscaDrive = conDrive && driveR?.k !== kDrive;
  const envio = modo === "delivery" ? (OD ? OD.cargo : o.free && sub0 >= o.free ? 0 : o.fee) : 0, extra = Math.round(pesoT * 0.1), total = sub0 + tax + envio + KC.servicio + KC.pequeno, retener = total + extra;
  const faltaMin = modo === "delivery" && o.min > sub0 ? o.min - sub0 : 0;
  const quitar = (linea: CarritoMerc["lines"][number]) => { if (!cart) return; const n = { ...cart, lines: cart.lines.filter((l) => l !== linea) }; guardarCarritoMerc(n.lines.length ? n : null); setCart(n.lines.length ? n : null); };
  const fr = (o.dias.find((d) => d.k === dia)?.[modo === "pickup" ? "pk" : "dl"] ?? []);
  // Cada falta con el paso donde se arregla (0 el pedido, 1 cuándo, 2 revisar): el diseño nuevo va paso a paso; el de siempre enseña la lista entera, en este orden.
  const faltaEn: [number, string | null][] = [[0, !lineas.length ? E2("Agrega productos", "Add products") : null], ...sinT.map((x): [number, string] => [0, sinTasa(x.p.name)[es ? "es" : "en"]]), ...malas.map((x): [number, string] => [0, E2(`Elegir las opciones de ${x.p.name.es}`, `Choose the options for ${x.p.name.en || x.p.name.es}`)]), [1, o.paro ? o.paro.t[es ? "es" : "en"] : !hora ? E2("Elige la hora", "Pick the time") : null], [0, faltaMin ? E2(`Te faltan ${money(faltaMin)} para el envío`, `Add ${money(faltaMin)} for delivery`) : null],
    [0, modo === "delivery" && (!o.dir || !o.dir.dentro) ? E2("Una dirección dentro de la zona", "An address inside the area") : null], [2, modo === "delivery" && local ? E2("El envío se paga con tarjeta", "Delivery is paid by card") : null],
    [0, soloP || null], [2, buscaDrive ? E2("Un momento: estamos viendo el costo del envío", "One moment: checking the delivery cost") : null], [2, OD && !avisosDD ? E2("Aceptar los avisos de entrega de DoorDash", "Accept DoorDash’s delivery messages") : null],
    [2, !local && !tarjeta ? E2("Tu tarjeta", "Your card") : null],
    [2, conAlcohol && local ? E2("Pagar el alcohol con tarjeta", "Pay for the alcohol by card") : null],
    [2, conAlcohol && (!confirmaE || (vigenteE !== true && estadoFecha(fechaN) !== "ok")) ? E2("Confirmar tu edad (21 o más)", "Confirm your age (21 or older)") : null]], miss = faltaEn.flatMap(([, x]) => (x ? [x] : [])), falta0 = faltaEn.find(([n, x]) => n === 0 && x)?.[1] ?? null;
  // Solo falta la tarjeta (con sesión): el botón no se apaga, abre la hoja para agregarla o elegirla.
  const soloTarjeta = yo && !!pago && !local && !tarjeta && miss.length === 1, tarjetaL2 = tarjetas.length === 0 ? E2("Agregar tarjeta", "Add card") : E2("Elegir tarjeta", "Choose card");
  const enviarO = () => (soloTarjeta ? setHoja(true) : void enviar());
  // 9k · 3-D Secure: la hoja del banco y, al confirmar, el mismo pedido otra vez con la misma clave.
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  const enviar = async () => {
    if (!yo) { router.push(`/entrar?volver=${encodeURIComponent(`/n/${o.negocio.id}/mercado`)}`); return; }
    if (miss.length || ocupado || !hora) return;
    setOcupado(true); setError(null); setAlcErr(null); setErrEdad(null);
    const monto = local ? total : retener;
    // Seguridad · S-65
    const sinLlave = await llave.lista(); if (sinLlave) { setError(llave.dice(sinLlave)); setOcupado(false); return; }
    const contenido = lineas.map((x) => x.l), previo = intento.current.total === null ? leerIntento("mercado", o.negocio.id, contenido) : null;
    if (previo) { intento.current = { clave: previo.clave, total: previo.total }; sinRespuesta.current = previo.sin; }
    let anterior: string | undefined;
    if (contestado.current && !previo && intento.current.clave !== llave.clave.current) { anterior = intento.current.clave; intento.current.clave = llave.clave.current; }
    contestado.current = false;
    if (!intento.current.clave) intento.current.clave = llave.clave.current;
    if (intento.current.total !== null && intento.current.total !== monto) { anterior = intento.current.clave; const sinOtra = await llave.otra(); if (sinOtra) { setError(llave.dice(sinOtra)); setOcupado(false); return; } intento.current = { clave: llave.clave.current, total: monto }; }
    else intento.current.total = monto;
    const clave = intento.current.clave, anteriores = sinRespuesta.current.filter((x) => x !== clave).slice(-5);
    sinRespuesta.current = [...anteriores, clave];
    guardarIntento("mercado", o.negocio.id, contenido, { clave, total: monto, sin: sinRespuesta.current });
    const r = await enviarMercado({ negocio: o.negocio.id, clave, ...(anterior ? { anterior } : {}), ...(anteriores.length ? { anteriores } : {}), visto: { envio, total, retener }, lineas: lineas.map((x) => x.l), modo, sub, nota, dia, hora, pago: local ? { tipo: "local" } : { tipo: "tarjeta", pm: tarjeta?.pm }, direccion: o.dir?.id ?? null, reglaEntrega: OD?.clave ?? null, avisosDrive: !!OD && avisosDD, ...(conAlcohol && vigenteE !== true && fechaParaEnviar(fechaN) ? { edad: fechaParaEnviar(fechaN)! } : {}), regla: o.cargos.regla })
      .then((x) => { sinRespuesta.current = []; if (x.ok || !("verificar" in x && x.verificar)) olvidarIntento("mercado", o.negocio.id); return x; })
      .catch(() => ({ ok: false as const, msg: { es: "No se pudo enviar. Revisa tu conexión.", en: "Could not send. Check your connection." } }));
    if (!(await llave.contesto(r, r.ok ? `/mercado/${r.numero}` : null))) { setOcupado(false); return; }
    contestado.current = !r.ok && !("verificar" in r && r.verificar);
    if (r.ok) { guardarCarritoMerc(null); router.push(`/mercado/${r.numero}${"bajo" in r && r.bajo ? "?bajo=1" : ""}`); return; }
    if ("entrar" in r && r.entrar) { router.push(`/entrar?volver=${encodeURIComponent(`/n/${o.negocio.id}/mercado`)}`); return; }
    setOcupado(false);
    // 9al-8 · Alcohol: «menor» saca el alcohol del pedido y deja pedir lo demás; la fecha que no se pudo leer o la espera se dicen junto a la edad; el resto de los
    // motivos de la base, con su texto y lo que se puede hacer. La fecha se olvida: nunca vuelve a la pantalla.
    if ("alcohol" in r && r.alcohol) {
      const a = r.alcohol as { motivo: string; items: string[]; dato?: unknown };
      setFechaN("");
      if (a.motivo === "edad" && !("edad" in r && r.edad)) { quitarAlcohol(a.items); setError(es ? TEXTO_MENOR.es : TEXTO_MENOR.en); return; }
      // Con pausa, un solo recuadro, con lo que se puede hacer; si no, junto a la edad.
      if (a.motivo === "edad" && a.dato && typeof a.dato === "object" && (a.dato as { pausa?: string }).pausa) { setErrEdad(null); setAlcErr({ motivo: "edad", dato: a.dato, msg: r.msg, items: a.items }); return; }
      if (a.motivo === "edad") { const t = textoAlcohol("edad", a.dato, r.msg); setErrEdad(es ? t.es : t.en); setAlcErr(null); return; }
      setAlcErr({ motivo: a.motivo, dato: a.dato ?? null, msg: r.msg, items: a.items }); return;
    }
    if ("edad" in r && r.edad) { setFechaN(""); setErrEdad(es ? r.msg.es : r.msg.en); return; }
    if (V.pide(r, () => { void enviar(); })) return;
    // P-1 · Una opción cambió o la nota no pasa: se abre esa línea para elegir otra vez, con lo de hoy.
    if ("opciones" in r && r.opciones) { refrescar(router); setEdit({ i: r.opciones.linea, msg: es ? r.msg.es : r.msg.en }); return; }
    if ("cargos" in r && r.cargos) setVueltaDD((n) => n + 1); // y se vuelve a preguntar el cargo de DoorDash
    if ("cargos" in r && r.cargos) refrescar(router); // la regla de cargos cambió: la pantalla trae la nueva y la persona ve el total antes de enviar otra vez
    setError(es ? r.msg.es : r.msg.en);
  };
  const editada = edit ? lineas[edit.i] : undefined;
  const guardarLinea = (i: number, x: Omit<CarritoMerc["lines"][number], "item">) => {
    if (!cart) return;
    const vieja = lineas[i]!.l, n = { ...cart, lines: cart.lines.map((l) => (l === vieja ? { item: l.item, ...x } : l)) };
    guardarCarritoMerc(n); setCart(n); setEdit(null); setError(null);
  };
  const filas: [string, string, boolean?][] = [[E2("Estimado de los productos", "Products estimate"), money(sub0 + tax)], ...(extra ? [[E2("Extra retenido por peso (10 %)", "Extra held for weight (10%)"), money(extra)] as [string, string]] : []), ...(modo === "delivery" ? [[E2("Envío", "Delivery"), buscaDrive ? "…" : envio ? money(envio) : E2("Gratis", "Free")] as [string, string]] : []),
    ...(KC.servicio ? [[E2("Cargo de servicio", "Service fee"), money(KC.servicio)] as [string, string]] : []), ...(KC.pequeno ? [[E2("Pedido pequeño", "Small order fee"), money(KC.pequeno)] as [string, string]] : [])];
  const cargosT = E2(`El cargo de servicio es de To’Latino (no del mercado): paga el cobro seguro con tarjeta, la app y la ayuda. Es ${o.cargos.bp / 100} % del pedido, entre ${money(o.cargos.min)} y ${money(o.cargos.max)}, solo con tarjeta.${KC.pequeno ? ` Menos de ${money(o.cargos.bajo)} lleva ${money(o.cargos.pequeno)} de pedido pequeño.` : ""} Se calcula otra vez sobre lo que de verdad recibes: si recibes menos, puede bajar; nunca sube. Si no se vende nada o te devolvemos todo, también se devuelve.`,
          `The service fee is To’Latino’s (not the market’s): it pays for secure card payments, the app and support. It is ${o.cargos.bp / 100}% of the order, between ${money(o.cargos.min)} and ${money(o.cargos.max)}, card only.${KC.pequeno ? ` Under ${money(o.cargos.bajo)} carries a ${money(o.cargos.pequeno)} small order fee.` : ""} It is worked out again on what you really get: if you get less it can go down; it never goes up. If nothing is sold or we refund it all, it is refunded too.`);
  const cobros = [[E2("Hoy, al enviar", "Today, when you send"), `${E2("Se retiene ", "")}${money(retener)}${E2("", " held")}`, extra ? E2("No se cobra todavía. Incluye un 10 % extra en lo que va por peso.", "Nothing is charged yet. Includes 10% extra for by-weight items.") : E2("No se cobra todavía.", "Nothing is charged yet.")], extra ? [E2("Al pesar", "When weighed"), E2("Peso real", "Real weight"), E2("Te mandan la foto de la balanza y se cobra lo que pesó.", "They send the scale photo and you pay what it weighed.")] : [E2("Al prepararlo", "When prepared"), E2("Lo que haya", "What is in stock"), E2("Se cobra solo lo que de verdad te preparan.", "You only pay for what they really prepare.")], [E2("Al terminar", "When done"), E2("Se libera", "Released"), E2("Lo que sobre de la retención, en 3–5 días.", "Whatever is left of the hold, in 3–5 days.")]];
  const bueno = [...(pesoT ? [o.pesaDelante && modo === "pickup" ? E2("Lo que va por peso se pesa delante de ti y se cobra el peso real.", "What goes by weight is weighed in front of you and you pay the real weight.") : E2("Lo que va por peso se cobra por su peso real, con la foto de la balanza.", "By-weight items are charged at their real weight, with the scale photo.")] : []),
          sub === "no" ? E2("Si algo no hay, se quita y no se cobra.", "If something is out, it is removed and not charged.") : E2("Si algo no hay, te preguntan antes; si no contestas en 10 minutos, se quita y no se cobra.", "If something is out, they ask first; if you do not answer in 10 minutes, it is removed and not charged."),
          ...(o.plazo ? [`${plazoFrase({ ...o.plazo, poco: false }, o.negocio.nombre, es)} ${local ? E2("Si no, el pedido se cancela solo.", "Otherwise the order cancels on its own.") : E2("Si no, se libera la retención.", "Otherwise the hold is released.")}`] : []), ...(o.ebt ? [E2("La app no cobra EBT. Este mercado lo acepta en su tienda.", "The app does not take EBT. This market accepts it in store.")] : [])];
  const dirT = !o.dir ? "" : o.dir.dentro ? `${E2("A ", "To ")}${o.dir.label} · ${o.dir.street}` : o.dir.mi == null ? E2("No encontramos tu dirección en el mapa. Revisa la calle en Mis direcciones, o elige recogerlo.", "We couldn’t find your address on the map. Check it in My addresses, or choose pickup.") : E2(`Tu dirección queda a ${o.dir.mi} mi y el mercado lleva hasta ${o.zona} mi. Elige recogerlo.`, `Your address is ${o.dir.mi} mi away; the market delivers up to ${o.zona} mi. Choose pickup.`);
  const notaT = `${E2("Se retienen ", "Holding ")}${money(retener)}. ${E2("Se cobra lo que pese.", "You pay what it weighs.")}`;
  return { o, es, yo, pago, E2, nm, router, listo, modo, setModo, sub, setSub, nota, setNota, dia, setDia, hora, setHora, tarjetas, setTarjetas, tarjeta, setTarjeta, enMercado, setEnMercado, hoja, setHoja, error, setError, ocupado, llave, fechaN, setFechaN, confirmaE, setConfirmaE, vigenteE, errEdad, setErrEdad, alcErr, setAlcErr, lineas, est, avisosDD, setAvisosDD, edit, setEdit, alcIds, conAlcohol, quitarAlcohol, local, KC, OD, soloP, buscaDrive, envio, total, retener, quitar, fr, miss, falta0, soloTarjeta, tarjetaL2, enviarO, V, editada, guardarLinea, filas, cargosT, cobros, bueno, dirT, notaT };
}

export function PedidoMercado({ limpio, ...p }: PropsPedidoMercado & { limpio?: boolean }) {
  return limpio ? <MercadoL {...p} /> : <PedidoMercadoDeSiempre {...p} />;
}
function PedidoMercadoDeSiempre(p: PropsPedidoMercado) {
  const { o, es, yo, pago, E2, nm, router, listo, modo, setModo, sub, setSub, nota, setNota, dia, setDia, hora, setHora, tarjetas, setTarjetas, tarjeta, setTarjeta, enMercado, setEnMercado, hoja, setHoja, error, setError, ocupado, llave, fechaN, setFechaN, confirmaE, setConfirmaE, vigenteE, errEdad, setErrEdad, alcErr, setAlcErr, lineas, est, avisosDD, setAvisosDD, edit, setEdit, alcIds, conAlcohol, quitarAlcohol, local, KC, OD, soloP, buscaDrive, envio, total, retener, quitar, fr, miss, soloTarjeta, tarjetaL2, enviarO, V, editada, guardarLinea, filas, cargosT, cobros, bueno, dirT, notaT } = usePedidoMercado(p);
  if (!listo) return <div className="min-h-dvh bg-paper" />;
  const radio = (on: boolean) => `box-border h-5 w-5 flex-none rounded-full ${on ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`;
  const opcion = (on: boolean, dis = false) => `flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"}${dis ? " opacity-40" : ""}`;

  const tuPedido = (
    <div data-screen-label="Pedido del mercado · tu pedido" className={caja}>
      <div className="flex items-baseline justify-between"><div className={T17}>{E2("1 · Tu pedido", "1 · Your order")}</div><button type="button" onClick={() => router.push(`/n/${o.negocio.id}?tab=svc`)} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{E2("Agregar más", "Add more")}</button></div>
      {lineas.length ? <div className="mt-2 flex flex-col">{lineas.map((x, i) => { const { E } = lineaMerc(x.p, x.l), peso = x.p.k === "peso"; return (
        <div key={`${x.l.item}-${i}`} data-linea className="flex items-start gap-3 border-b border-ink/[.06] py-3">
          <span className="h-11 w-11 flex-none rounded-xl bg-photo-bg" style={x.p.foto ? { backgroundImage: fotoFondo(x.p.foto, 44), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
          <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold">{nm(x.p.name)}</div>
            <div className="mt-0.5 font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{peso ? `${x.l.q} LB · ${E2("ESTIMADO", "ESTIMATE")}` : `× ${x.l.q}`}</div>
            {E.ok && E.ops.length > 0 && <div className="mt-1 break-words text-[12px] font-medium leading-[1.45] text-ink/70">{opcionesTexto(E.ops, es, peso)}</div>}
            {x.l.nota && <div className="mt-0.5 break-words text-[12px] font-medium leading-[1.45] text-ink/70">«{x.l.nota}»</div>}
            {!E.ok && <div role="alert" className="mt-1 text-[12px] font-semibold text-danger">{nm(E.msg)}</div>}
            <button type="button" onClick={() => setEdit({ i, msg: null })} className="inline-flex min-h-11 min-w-11 items-center text-[12px] font-bold text-action">{E.ok ? E2("Editar", "Edit") : E2("Elegir otra vez", "Choose again")}</button></div>
          <div className="text-right"><div className="text-[13.5px] font-bold">{money(est(x))}{peso ? E2(" aprox.", " approx.") : ""}</div>
            <button type="button" onClick={() => quitar(x.l)} className="inline-flex min-h-11 items-center text-[12px] font-bold text-danger">{E2("Quitar", "Remove")}</button></div>
        </div>); })}</div>
        : <div className="mt-2 text-[13px] font-medium text-ink/60">{E2("Tu pedido está vacío. Agrega productos en la página del mercado.", "Your order is empty. Add products on the market page.")}</div>}
      <div className="mt-4"><div className={K}>{E2("¿CÓMO LO RECIBES?", "HOW DO YOU GET IT?")}</div>
        <div role="radiogroup" aria-label={E2("Cómo lo recibes", "How you get it")} className="mt-2 flex flex-col gap-2">
          {o.pk && <button type="button" role="radio" aria-checked={modo === "pickup"} onClick={() => setModo("pickup")} className={opcion(modo === "pickup")}><span className={radio(modo === "pickup")} /><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Recoger en el mercado", "Pickup at the market")}</span><span className="block text-[12px] font-medium text-ink/60">{o.negocio.dir || (o.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : "")}</span></span><span className="text-[12.5px] font-bold">{E2("Gratis", "Free")}</span></button>}
          {o.env && <button type="button" role="radio" aria-checked={modo === "delivery"} onClick={() => setModo("delivery")} className={opcion(modo === "delivery")}><span className={radio(modo === "delivery")} /><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Envío a tu casa", "Delivery to your home")}</span><span className="block text-[12px] font-medium text-ink/60">{o.min ? E2(`El envío pide un mínimo de ${money(o.min)}`, `Delivery needs a ${money(o.min)} minimum`) : E2("Sin mínimo", "No minimum")}</span></span><span className="text-[12.5px] font-bold">{modo === "delivery" && buscaDrive ? "…" : (modo === "delivery" ? envio : o.fee) ? money(modo === "delivery" ? envio : o.fee) : E2("Gratis", "Free")}</span></button>}
        </div>
        {o.sinEnvio && <div data-sin-envio className="mt-2 text-[12px] font-medium text-ink/60">{E2("Este mercado todavía no hace envíos por la app.", "This market is not delivering through the app yet.")}</div>}
        {modo === "delivery" && soloP && <div role="status" data-solo-recoger className="mt-2 rounded-[13px] bg-danger/[.08] px-3.5 py-2.5 text-[12.5px] font-semibold text-danger">{soloP}</div>}
        {modo === "delivery" && (o.dir ? <div className={`mt-2 rounded-[13px] px-3.5 py-2.5 text-[12.5px] font-semibold ${o.dir.dentro ? "bg-paper text-ink/70" : "bg-danger/[.08] text-danger"}`}>{dirT}</div>
          : <button type="button" onClick={() => router.push("/cuenta/direcciones")} className="inline-flex min-h-11 items-center mt-2 text-[12.5px] font-bold text-action">{E2("Agrega tu dirección en Mis direcciones", "Add your address in My addresses")}</button>)}
      </div>
      <div className="mt-4"><div className={K}>{E2("SI ALGO NO HAY", "IF SOMETHING IS OUT")}</div>
        <div role="radiogroup" aria-label={E2("Si algo no hay", "If something is out")} className="mt-2 flex flex-col gap-2">
          {([["call", E2("Llámame", "Call me")], ["similar", E2("Uno parecido, con mi OK", "A similar one, with my OK")], ["no", E2("No sustituir", "Do not substitute")]] as const).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={sub === k} onClick={() => setSub(k)} className={opcion(sub === k)}><span className={radio(sub === k)} /><span className="text-[13.5px] font-bold">{l}</span></button>))}
        </div>
        <div className="mt-1.5 text-[12px] font-medium text-ink/60">{E2("Sin tu OK no se cambia nada.", "Nothing is swapped without your OK.")}</div>
      </div>
      <div className="mt-4"><div className={K}>{E2("NOTA · OPCIONAL", "NOTE · OPTIONAL")}</div>
        <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 200))} rows={2} aria-label={E2("Nota para el mercado", "Note for the market")} placeholder={E2("Ej.: el pernil con cuero, plátanos bien verdes…", "E.g. pork leg with skin, very green plantains…")}
          className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] bg-white px-3.5 py-3 text-[13.5px] font-medium leading-[1.5] text-ink outline-none" />
        <div className="mt-1 text-right font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / 200</div></div>
    </div>);

  const cuando = (
    <div data-screen-label="Pedido del mercado · cuándo" className={caja}>
      <div className={T17}>{E2("2 · Cuándo", "2 · When")}</div>
      {o.paro ? <div role="status" className="mt-3 text-[13px] font-semibold leading-[1.5] text-ink/70">{o.paro.t[es ? "es" : "en"]}. {o.paro.s[es ? "es" : "en"]}</div> : <>
      <div className="mt-3 flex gap-2">{o.dias.map((d) => <button key={d.k} type="button" onClick={() => { setDia(d.k); setHora(null); }} className={`rounded-full px-4 py-2 text-[13px] font-bold ${dia === d.k ? "bg-ink text-white" : "border border-ink/15"}`}>{d.k === "hoy" ? E2("Hoy", "Today") : E2("Mañana", "Tomorrow")}</button>)}</div>
      {fr.length ? <div role="radiogroup" aria-label={E2("Hora", "Time")} className="mt-3 grid grid-cols-3 gap-2 lg:grid-cols-4">{fr.map((f) => (
        <button key={f.v} type="button" role="radio" aria-checked={hora === f.v} aria-disabled={f.lleno} disabled={f.lleno} onClick={() => setHora(f.v)} className={`rounded-[12px] px-2 py-2.5 text-center text-[12.5px] font-bold ${hora === f.v ? "bg-ink text-white" : "border border-ink/12"} ${f.lleno ? "opacity-35 line-through" : ""}`}>{f.l}</button>))}</div>
        : <div className="mt-3 text-[13px] font-semibold text-ink/60">{dia === "hoy" ? E2("Ya no hay horas hoy. Elige mañana.", "No more times today. Choose tomorrow.") : E2("Mañana no abre.", "Closed tomorrow.")}</div>}</>}
    </div>);

  const revisa = (
    <div data-screen-label="Pedido del mercado · revisa" className={`${caja} flex flex-col gap-3.5`}>
      <div className={T17}>{E2("3 · Revisa y envía", "3 · Review and send")}</div>
      <div className="flex flex-col">{filas.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-ink/[.06] py-2.5 text-[13px] font-semibold"><span className="text-ink/70">{k}</span><span>{v}</span></div>)}
        <div className="flex justify-between gap-3 py-3 text-[15px] font-extrabold"><span>{local ? E2("Pagas en el mercado", "You pay at the market") : E2("Hoy se retiene", "Held today")}</span><span>{local ? money(total) : money(retener)}</span></div></div>
      {(KC.servicio > 0 || KC.pequeno > 0) && <div className="flex items-start gap-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60" data-cargos-info><span className="grid flex-none pt-0.5"><Icon name="info" size={13} color="rgba(11,14,18,.6)" /></span>
        {cargosT}</div>}
      {alcErr && <RechazoAlcohol es={es} motivo={alcErr.motivo} dato={alcErr.dato} msg={alcErr.msg} items={alcErr.items.length ? alcErr.items : alcIds} nombres={lineas.filter((x) => (alcErr.items.length ? alcErr.items : alcIds).includes(x.l.item)).map((x) => nm(x.p.name))}
        onQuitar={() => quitarAlcohol(alcErr.items)} onPickup={modo === "delivery" && o.pk ? () => { setModo("pickup"); setAlcErr(null); } : null} onTarjeta={pago ? () => { setEnMercado(false); setAlcErr(null); } : null} />}
      {conAlcohol && <EdadAlcohol es={es} vigente={vigenteE} fecha={fechaN} setFecha={(v) => { setFechaN(v); setErrEdad(null); }} confirma={confirmaE} setConfirma={(v) => { setConfirmaE(v); setError(null); setErrEdad(null); }} entrega={modo} errorEdad={errEdad} />}
      {conAlcohol && local && <AvisoAlcohol tono="info" icon="card" id="pago-tarjeta" t={es ? TEXTO_MOTIVO.pago.es : TEXTO_MOTIVO.pago.en} />}
      {pago && <div><div className={K}>{E2("CÓMO PAGAS", "HOW YOU PAY")}</div>
        <div role="radiogroup" aria-label={E2("Cómo pagas", "How you pay")} className="mt-2 flex flex-col gap-2">
          <button type="button" role="radio" aria-checked={!enMercado} onClick={() => setEnMercado(false)} className={opcion(!enMercado)}><span className={radio(!enMercado)} /><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Tarjeta", "Card")}</span><span className="block text-[12px] font-medium text-ink/60">{tarjeta ? tarjetaL(tarjeta) : E2("Agrega una tarjeta", "Add a card")}</span></span>{!enMercado && <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); setHoja(true); }} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar", "Change") : tarjetas.length === 0 ? E2("Agregar", "Add") : E2("Elegir", "Choose")}</span>}</button>
          {modo === "pickup" && <button type="button" role="radio" aria-checked={enMercado} onClick={() => setEnMercado(true)} className={opcion(enMercado)}><span className={radio(enMercado)} /><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{E2("Pagar en el mercado", "Pay at the market")}</span><span className="block text-[12px] font-medium text-ink/60">{E2("Efectivo o tarjeta al recoger", "Cash or card at pickup")}</span></span></button>}
        </div></div>}
      {OD && (
        <div className="rounded-[14px] bg-paper px-3.5 py-3" data-avisos-drive>
          <div className={K}>{E2("ENTREGA POR DOORDASH", "DOORDASH DELIVERY")}</div>
          <p className="m-0 mt-2 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/70">{E2("Si lo lleva DoorDash, recibe tu nombre, teléfono, dirección e indicaciones de entrega para llevarlo.", "If DoorDash delivers it, it receives your name, phone, address and delivery instructions to deliver it.")}</p>
          <button type="button" role="checkbox" aria-checked={avisosDD} onClick={() => { setAvisosDD(!avisosDD); setError(null); }} className="mt-3 flex w-full items-start gap-2.5 border-t border-ink/[.07] pt-3 text-left">
            <span className={`mt-px grid size-5 flex-none place-items-center rounded-md ${avisosDD ? "bg-ink" : "border-[1.5px] border-ink/20 bg-white"}`}>{avisosDD && <Icon name="check" size={12} color="var(--tl-white)" strokeWidth={2.8} />}</span>
            <span className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">{E2("Acepto recibir por mensaje de texto los avisos de DoorDash y de quien lleve mi pedido sobre esta entrega.", "I agree to receive text messages from DoorDash and whoever delivers my order about this delivery.")}</span>
          </button>
          <a href="/privacidad" target="_blank" rel="noopener" className="mt-2 inline-flex min-h-11 items-center text-[12px] font-bold text-action">{E2("Cómo usamos tus datos", "How we use your data")}</a>
        </div>)}
      {!local && <div><div className={K}>{E2("CÓMO SE COBRA", "HOW YOU ARE CHARGED")}</div>
        {cobros.map(([k, v, s]) => (
          <div key={k} className="flex items-start justify-between gap-3 border-b border-ink/[.06] py-2.5"><div><div className="text-[13px] font-bold">{k}</div><div className="text-[11.5px] font-medium text-ink/60">{s}</div></div><div className="text-[13px] font-bold">{v}</div></div>))}</div>}
      <div className="rounded-[14px] bg-paper px-3.5 py-3"><div className={K}>{E2("BUENO SABER", "GOOD TO KNOW")}</div>
        {bueno.map((t) => <div key={t} className="mt-1.5 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/75">{t}</div>)}</div>
      {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
      {miss.length > 0 && !soloTarjeta && <div className="rounded-[14px] bg-pro/[.14] px-3.5 py-3"><div className={K}>{E2("TE FALTA", "STILL NEEDED")}</div>{miss.map((m) => <div key={m} className="mt-1 text-[12.5px] font-semibold text-pro-ink">{m}</div>)}</div>}
      <div className="hidden lg:flex"><Button block icon={soloTarjeta ? "card" : "bag"} disabled={(miss.length > 0 && !soloTarjeta) || ocupado} onClick={enviarO}>{ocupado ? E2("Enviando…", "Sending…") : soloTarjeta ? tarjetaL2 : yo ? E2("Enviar pedido", "Send order") : E2("Entra para enviar", "Sign in to send")}</Button></div>
    </div>);

  return (
    <div data-pantalla="APP-NEG-MERC-PEDIDO" className="min-h-dvh bg-paper pb-[130px] lg:px-[30px] lg:pb-[60px] lg:pt-[22px]">
      <div className="mx-auto lg:max-w-[1080px]">
        <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:static lg:border-0 lg:bg-transparent lg:px-0">
          <button type="button" aria-label={E2("Volver", "Back")} onClick={() => volverA(router, `/n/${o.negocio.id}?tab=svc`)} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-paper lg:bg-white"><Icon name="chevronLeft" size={16} strokeWidth={2} /></button>
          <div className="min-w-0 flex-1"><div className="truncate font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em] lg:text-[26px]">{E2("Tu pedido del mercado", "Your market order")}</div><div className="mt-[3px] truncate font-mono text-[9px] font-semibold tracking-[0.06em] text-ink/60">{o.negocio.nombre.toUpperCase()}</div></div>
        </div>
        <div className="flex flex-col gap-3 px-4 pt-4 lg:mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-x-10 lg:px-0 lg:pt-0">
          <div className="flex min-w-0 flex-col gap-3">{tuPedido}{cuando}</div>
          <div className="flex flex-col gap-3 lg:sticky lg:top-6">{revisa}</div>
        </div>
      </div>
      <div data-screen-label="Pedido del mercado · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/95 px-5 pb-[22px] pt-3 backdrop-blur-[14px] lg:hidden">
        <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1"><div className="font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink/60">{local ? E2("PAGAS EN EL MERCADO", "YOU PAY AT THE MARKET") : E2("HOY SE RETIENE", "HELD TODAY")}</div><div className="mt-1 font-display text-[18px] font-extrabold leading-none tracking-[-0.02em]">{money(local ? total : retener)}</div></div>
        <Button icon={soloTarjeta ? "card" : "bag"} disabled={(yo && miss.length > 0 && !soloTarjeta) || ocupado} onClick={enviarO}>{ocupado ? E2("Enviando…", "Sending…") : soloTarjeta ? tarjetaL2 : yo ? E2("Enviar pedido", "Send order") : E2("Entra para enviar", "Sign in to send")}</Button>
        </div>
        {yo && miss[0] && !soloTarjeta && <div data-te-falta="" className="mt-[9px] text-center font-mono text-[9.5px] font-semibold tracking-[0.1em] text-pro-ink">{miss[0].toUpperCase()}</div>}
      </div>
      {V.hoja}
      {llave.hoja}
      {edit && editada && <HojaMerc key={`${edit.i}-${JSON.stringify(editada.p.grp)}`} es={es} p={editada.p} linea={editada.l} puede foto={editada.p.foto} avisoCaja={edit.msg} onClose={() => setEdit(null)} onOk={(x) => guardarLinea(edit.i, x)} cta={E2("Guardar cambios", "Save changes")}
        precio={<span className="font-display text-[17px] font-extrabold leading-none tracking-[-0.02em]">{`${money(editada.p.cents)}${editada.p.k === "peso" ? "/lb" : ""}`}</span>} />}
      {hoja && pago && (
        <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={null} modo={pago.modo} pk={pago.pk} nota={notaT}
          onClose={() => setHoja(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setTarjeta(t); setHoja(false); setEnMercado(false); }} />)}
    </div>
  );
}
