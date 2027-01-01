"use client";
/* C-10 (dibujos semana-escoger, semana-apuntarse y semana-llena) · Escoger tamaño y platos, y apuntarse. Comparado (BU): CookUnity (platos a escoger con el corte a la vista) y HelloFresh (cuántos a la
   semana primero; qué se cobra y cuándo antes de confirmar). El precio y el permiso los pone el servidor: se manda el total que la persona vio. Lo de alergias solo vive en la memoria de la pantalla. */
import { volverA } from "@/lib/volver-atras";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { conRed } from "@/lib/con-red";
import { alergiaValida, NOTA_ALERGIA_MAX } from "@/lib/alergia-comun";
import { NOMBRES, NUEVE } from "@/lib/dieta";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { horaPared } from "@/lib/encargos-comun";
import type { HojaSemana } from "@/lib/semana";
import { AlergiaPedido, ALERGIA_VACIA, type AlergiaEscrita } from "../../n/[id]/pagar/AlergiaPedido";
import { Encabezado } from "../../pastel/piezas";
import { Marco } from "../../venta/[enlace]/Marco";
import { Aviso, Button, caja, Chip, Donde, H2, Icon, K, Resumen, tx } from "../../venta/[enlace]/piezas";
import { apuntar, avisame } from "../acciones";
import { AvisoAlergia, CajaAlergias, Escogidos, fecha, fechaL, FilaTarjeta, FOTO_SEMANA, HojaTarjeta, Lleva, momento, momentoL, nombreSemana, platosSemana, useHacer, type Pago } from "../piezas";

const Llena = dynamic(() => import("../limpio/Oferta").then((m) => m.Llena), { loading: () => null });
const Escogiendo = dynamic(() => import("../limpio/Oferta").then((m) => m.Escogiendo), { loading: () => null });
const Apuntando = dynamic(() => import("../limpio/Oferta").then((m) => m.Apuntando), { loading: () => null });

const DIAS = (es: boolean) => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")]; };
type Borrador = { semana: string; dias: number; cuantos: Record<string, number> };

export function NoSeOfrece({ msg, negocio, es, limpio }: { msg: { es: string; en: string }; negocio: string; es: boolean; limpio: boolean }) {
  const router = useRouter(), ir = () => router.push(`/n/${negocio}`);
  if (limpio) return <Llena es={es} pantalla="SEMANA-NO" nombre={nombreSemana(es)} pil={dosIdiomas(es, "No disponible", "Not available")} t={tx(msg, es)} s={dosIdiomas(es, "Puedes ver el resto de su menú.", "You can see the rest of their menu.")}
    boton={{ t: dosIdiomas(es, "Ver el negocio", "See the business"), off: false, on: ir }} volver={() => volverA(router, `/n/${negocio}`)} atras={dosIdiomas(es, "El negocio", "The business")} foto={FOTO_SEMANA} aviso={null} />;
  return <Marco es={es} pantalla="SEMANA-NO" titulo={nombreSemana(es)} sub="" volver={() => volverA(router, `/n/${negocio}`)} atras={dosIdiomas(es, "El negocio", "The business")}
    izq={<Encabezado k={dosIdiomas(es, "NO DISPONIBLE", "NOT AVAILABLE")} t={tx(msg, es)} s={dosIdiomas(es, "Puedes ver el resto de su menú.", "You can see the rest of their menu.")} />}
    der={<div className="grid"><Button variant="action" block onClick={ir}>{dosIdiomas(es, "Ver el negocio", "See the business")}</Button></div>} />;
}

export function Oferta({ h, es, sesion, pago, acepta, limpio }: { h: HojaSemana; es: boolean; sesion: boolean; pago: Pago; acepta: boolean; limpio: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), desk = useAncho() >= 1024, o = h.oferta, a = h.abierta, LL = `tl-semana:${o.negocio}`;
  const { ocupado, aviso, setAviso, hacer, entrar, router } = useHacer(es, `/semana/${o.negocio}`);
  const [paso, setPaso] = useState<"plan" | "pago">("plan");
  const [dias, setDias] = useState((o.tamanos.find((t) => t.dias === 5) ?? o.tamanos[0]!).dias);
  const [cuantos, setCuantos] = useState<Record<string, number>>({});
  const [al, setAl] = useState<AlergiaEscrita>(ALERGIA_VACIA);
  const [pm, setPm] = useState<string | null>(pago?.tarjetas[0]?.pm ?? null), [hoja, setHoja] = useState(false), [acepto, setAcepto] = useState(false);
  const [espero, setEspero] = useState(h.espero);
  // La que agregue aquí se suma a las guardadas sin esperar a recargar.
  const [nuevas, setNuevas] = useState<NonNullable<Pago>["tarjetas"]>([]);
  const tarjetas = [...nuevas, ...(pago?.tarjetas ?? []).filter((x) => !nuevas.some((y) => y.pm === x.pm))];
  const T = o.tamanos.find((t) => t.dias === dias) ?? o.tamanos[0]!, suma = Object.values(cuantos).reduce((x, n) => x + n, 0);
  // Si el total cambia, hay que volver a aceptar.
  useEffect(() => setAcepto(false), [T.total]);
  useEffect(() => { window.scrollTo(0, 0); }, [paso]);
  // Lo que escogió antes de entrar, una vez (las alergias no se guardan).
  useEffect(() => {
    if (!sesion) return;
    try {
      const b = JSON.parse(sessionStorage.getItem(LL) ?? "null") as Borrador | null; sessionStorage.removeItem(LL);
      if (!b || b.semana !== a?.id || !o.tamanos.some((t) => t.dias === b.dias)) return;
      setDias(b.dias); setCuantos(b.cuantos ?? {});
    } catch { /* sin almacenamiento: empieza vacío */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const alNegocio = () => volverA(router, `/n/${o.negocio}`);
  if (!a) {
    const pedirAviso = async () => { if (!sesion) return entrar(); if (await hacer(() => conRed(() => avisame(o.negocio), { repetible: true }))) setEspero(true); };
    if (limpio) return <Llena es={es} pantalla="SEMANA-LLENA" nombre={nombreSemana(es)} pil={h.sigue ? E2("Llena", "Full") : E2("Sin menú o sin lugar", "No menu or no room")} t={h.sigue ? E2(`Hay lugar desde el ${fechaL(h.sigue, true)}`, `There’s room from ${fechaL(h.sigue, false)}`) : E2("Las próximas semanas están llenas", "The coming weeks are full")}
      s={E2("Te avisamos cuando puedas escoger. Hasta entonces no se cobra nada.", "We’ll let you know when you can choose. Nothing is charged until then.")} boton={{ t: espero ? E2("Te avisaremos", "We’ll let you know") : E2("Avísame cuando abra", "Tell me when it opens"), off: ocupado || espero, on: () => void pedirAviso() }} volver={alNegocio} atras={o.nombre} foto={FOTO_SEMANA} aviso={aviso} />;
    const b = <Button variant="action" block disabled={ocupado || espero} onClick={() => void pedirAviso()}>{espero ? E2("Te avisaremos", "We’ll let you know") : E2("Avísame cuando abra", "Tell me when it opens")}</Button>;
    return (<>
      <Marco es={es} pantalla="SEMANA-LLENA" titulo={nombreSemana(es)} sub={o.nombre} volver={alNegocio} atras={o.nombre}
        izq={<Encabezado k={E2("SIN MENÚ O SIN LUGAR", "NO MENU OR NO ROOM")} t={h.sigue ? E2(`Hay lugar desde el ${fecha(h.sigue, true)}`, `There’s room from ${fecha(h.sigue, false)}`) : E2("Las próximas semanas están llenas", "The coming weeks are full")}
          s={E2("Te avisamos cuando puedas escoger. Hasta entonces no se cobra nada.", "We’ll let you know when you can choose. Nothing is charged until then.")} />}
        der={desk ? <div className="grid">{b}</div> : null} barra={desk ? undefined : b} />
      {aviso ? <Aviso msg={aviso} /> : null}
    </>);
  }

  const av = alergiaValida(al);
  const escogidos = a.platos.filter((p) => cuantos[p.id]).map((p) => ({ nombre: p.nombre, foto: p.foto, n: cuantos[p.id]! }));
  const elegirTam = (d: number) => { setDias(d); if (suma > d) setCuantos({}); };
  const seguir = () => {
    if (suma && suma !== dias) return setAviso(limpio ? E2(`Escoge ${dias} platos, llevas ${suma}`, `Choose ${dias} meals, you have ${suma}`) : E2(`Escoge ${dias} platos.`, `Choose ${dias} meals.`));
    if (!av.ok) return setAviso(tx(av.msg, es));
    if (!sesion) {
      try { sessionStorage.setItem(LL, JSON.stringify({ semana: a.id, dias, cuantos } satisfies Borrador)); } catch { /* sin almacenamiento: se pierde lo escogido */ }
      return entrar();
    }
    setPaso("pago");
  };
  const apuntarme = async () => {
    if (!pm) return setHoja(true);
    if (!acepto) return setAviso(E2("Marca que aceptas el cobro de cada semana.", "Check that you agree to the weekly charge."));
    const r = await hacer(() => conRed(() => apuntar({ negocio: o.negocio, semana: a.id, dias, platos: suma ? cuantos : null, alergia: h.alergias && (al.alergenos.length || al.nota.trim()) ? al : undefined, pm, total: T.total, acepto }), { repetible: true }));
    if (r) router.replace(`/semana/p/${r.id}`);
  };

  if (paso === "pago") {
    const t = tarjetas.find((x) => x.pm === pm) ?? null, dow = new Date(`${a.corte.slice(0, 10)}T12:00:00Z`).getUTCDay();
    const cargos: [string, string][] = [["Subtotal", usd(T.cents)], [E2("Impuesto", "Tax"), usd(T.tax)], ...(T.cargos.servicio ? [[E2("Cargo de servicio", "Service fee"), usd(T.cargos.servicio)] as [string, string]] : []), ...(T.cargos.pequeno ? [[E2("Pedido pequeño", "Small order fee"), usd(T.cargos.pequeno)] as [string, string]] : [])];
    const reglas = [E2(`Saltas, pausas o terminas con un toque, hasta el ${DIAS(true)[dow]} a las ${horaPared(a.corte.slice(11))}.`, `Skip, pause or end with one tap, until ${DIAS(false)[dow]} at ${horaPared(a.corte.slice(11))}.`), E2("Después de cobrar, o si no recoges, esa semana no se devuelve.", "Once charged, or if you don’t pick up, that week isn’t refunded."), E2("Si la cocina no puede, no pagas o se te devuelve todo.", "If the kitchen can’t make it, you don’t pay or you get it all back.")];
    const usar = (x: NonNullable<Pago>["tarjetas"][number]) => { if (!tarjetas.some((y) => y.pm === x.pm)) setNuevas((L) => [x, ...L]); setPm(x.pm); setHoja(false); };
    if (limpio) return <Apuntando es={es} negocio={o.nombre} volver={() => setPaso("plan")} atras={E2("Tus platos", "Your meals")}
      cuando={E2(`${usd(T.total)} el ${momentoL(a.corte, true)}`, `${usd(T.total)} on ${momentoL(a.corte, false)}`)} despues={E2(`Después, lo mismo cada ${DIAS(true)[dow]}, solo por las semanas que no saltes. Te avisamos un día antes.`, `Then the same every ${DIAS(false)[dow]}, only for the weeks you don’t skip. We remind you a day before.`)}
      cobra={E2(`Se cobra ahí cada ${DIAS(true)[dow]}`, `It’s charged there every ${DIAS(false)[dow]}`)}
      recoge={{ t: E2(`Recoges los ${DIAS(true)[o.dow]}${o.dow === 0 || o.dow === 6 ? "s" : ""}`, `Pickup on ${DIAS(false)[o.dow]}s`), d: E2(`${horaPared(o.desde)} a ${horaPared(o.hasta)}`, `${horaPared(o.desde)} to ${horaPared(o.hasta)}`) }} zona={{ t: o.zona, d: E2("La dirección te sale con el primer cobro", "The address shows with the first charge") }}
      pago={pago} tarjetas={tarjetas} t={t} pm={pm} hoja={hoja} setHoja={setHoja} total={T.total} nota={E2(`Se cobra cada semana: ${usd(T.total)}.`, `Charged every week: ${usd(T.total)}.`)} usar={usar} ocupado={ocupado} reglas={reglas}
      lleva={escogidos.length ? escogidos.map((x) => `${x.n} ${tx(x.nombre, es)}`) : [E2(`${dias} El menú de la cocina`, `${dias} The kitchen’s menu`)]} cargos={[[E2("Comida", "Food"), usd(T.cents)], ...(T.cargos.servicio ? [[E2("Servicio", "Service"), usd(T.cargos.servicio)] as [string, string]] : []), [E2("Impuesto", "Tax"), usd(T.tax)], ...(T.cargos.pequeno ? [[E2("Pedido pequeño", "Small order"), usd(T.cargos.pequeno)] as [string, string]] : [])]} totalT={usd(T.total)} acepto={acepto} alternar={() => setAcepto((x) => !x)} aceptoT={tx(T.acepto, es)} acepta={acepta} apuntarme={() => void apuntarme()} aviso={aviso} />;
    const boton = <Button variant="action" block disabled={ocupado || !pago} onClick={() => void apuntarme()}>{ocupado ? E2("Enviando…", "Sending…") : E2("Apuntarme", "Sign me up")}</Button>;
    const izq = (
      <>
        <Encabezado k={E2("HOY NO PAGAS NADA", "YOU PAY NOTHING TODAY")} t={E2(`${usd(T.total)} el ${momento(a.corte, true)}`, `${usd(T.total)} on ${momento(a.corte, false)}`)}
          s={E2(`Después, lo mismo cada ${DIAS(true)[dow]}, solo por las semanas que no saltes. Te avisamos un día antes de cada cobro.`, `Then the same every ${DIAS(false)[dow]}, only for the weeks you don’t skip. We remind you a day before each charge.`)} />
        <div className={caja}><div className={K}>{E2("RECOGES", "PICKUP")}</div><div className="mt-[11px]"><Donde t={E2(`Los ${DIAS(true)[o.dow]}${o.dow === 0 || o.dow === 6 ? "s" : ""}, ${horaPared(o.desde)} a ${horaPared(o.hasta)}`, `${DIAS(false)[o.dow]}s, ${horaPared(o.desde)} to ${horaPared(o.hasta)}`)} s={E2(`Zona de ${o.zona}. La dirección se ve con el primer cobro.`, `${o.zona} area. The address shows with the first charge.`)} /></div></div>
        <div className={caja}><div className={K}>{E2("PAGO", "PAYMENT")}</div>
          <div className="mt-[11px]">{pago ? <FilaTarjeta es={es} t={t} off={ocupado} on={() => setHoja(true)} /> : <p className="m-0 text-[13px] font-semibold text-danger">{E2("El pago con tarjeta no está disponible ahora.", "Card payment is not available right now.")}</p>}</div>
          <ul className="m-0 mt-3 flex list-none flex-col gap-2.5 border-t border-ink/[.07] p-0 pt-3.5">{reglas.map((x) => (
            <li key={x} className="flex items-start gap-2.5 text-[12.5px] font-medium leading-[1.5] text-ink/75"><span className="mt-0.5 grid flex-none"><Icon name="check" size={14} strokeWidth={2.2} /></span>{x}</li>))}</ul></div>
      </>);
    const der = (
      <>
        <Resumen es={es} lineas={[{ q: 1, n: platosSemana(dias, es), p: usd(T.cents) }]} cargos={cargos} total={usd(T.total)} />
        <button type="button" role="checkbox" aria-checked={acepto} onClick={() => setAcepto((x) => !x)} className="flex min-h-11 w-full items-start gap-2.5 px-1 text-left">
          <span className={`grid size-5 flex-none place-items-center rounded-md border-[1.5px] border-ink ${acepto ? "bg-ink" : "bg-white"}`}>{acepto ? <Icon name="check" size={13} color="var(--tl-white)" strokeWidth={2.4} /> : null}</span>
          <span className="text-[12.5px] font-semibold leading-[1.45] text-ink/75">{tx(T.acepto, es)}</span></button>
        {acepta ? (
          <p data-acepta-pedido className="m-0 px-1 text-[12px] font-medium leading-normal text-ink/60">
            {E2("Al apuntarte aceptas los ", "By signing up you accept To'Latino's ")}<a href="/terminos" target="_blank" rel="noopener" className="font-bold text-action">{E2("Términos", "Terms")}</a>
            {E2(" y la ", " and ")}<a href="/privacidad" target="_blank" rel="noopener" className="font-bold text-action">{E2("Privacidad", "Privacy policy")}</a>{E2(" de To'Latino.", ".")}
          </p>) : null}
      </>);
    return (<>
      <Marco es={es} pantalla="SEMANA-APUNTARSE" titulo={E2("Apuntarte", "Sign up")} sub={o.nombre} volver={() => setPaso("plan")} atras={E2("Tus platos", "Your meals")} izq={izq} der={der} barra={boton} />
      {hoja && pago ? <HojaTarjeta es={es} pago={{ ...pago, tarjetas }} sel={pm} total={T.total} onClose={() => setHoja(false)} onUsar={usar} /> : null}
      {aviso ? <Aviso msg={aviso} /> : null}
    </>);
  }

  if (limpio) {
    const marcas = [...al.alergenos.flatMap((k) => { const n = NOMBRES[k as keyof typeof NOMBRES]?.n; return n ? [tx(n, es)] : []; }), ...(al.nota.trim() ? [al.nota.trim()] : [])].join(", ").toLowerCase();
    return <Escogiendo es={es} nombre={nombreSemana(es)} negocio={o.nombre} corte={E2(`Escoge los tuyos, o déjalo así y te va el menú de la cocina. Cambias hasta el ${momentoL(a.corte, true)}.`, `Choose your own, or leave it and you get the kitchen’s menu. Change until ${momentoL(a.corte, false)}.`)} volver={alNegocio}
      tamanos={o.tamanos.map((p) => ({ dias: p.dias, precio: usd(p.cents) }))} dias={dias} elegirTam={elegirTam} semana={E2(`Para el ${fechaL(a.dia, true)}`, `For ${fechaL(a.dia, false)}`)} platos={a.platos} cuantos={cuantos} suma={suma} al={al} setAl={setAl} atiende={h.alergias}
      onCuantos={setCuantos} onLleno={() => setAviso(E2(`Ya tienes ${dias} platos`, `You already have ${dias} meals`))} precio={usd(T.cents)} seguir={seguir} avisoAlergia={marcas ? E2(`Marcaste una alergia: ${marcas}`, `You marked an allergy: ${marcas}`) : null} aviso={aviso} />;
  }
  const izq = (
    <>
      <div className={caja}><div className="text-[14px] font-bold">{E2("¿Cuántos platos a la semana?", "How many meals a week?")}</div>
        <div role="radiogroup" aria-label={E2("Platos por semana", "Meals per week")} className="mt-3 grid grid-cols-3 gap-2">{o.tamanos.map((p) => (
          <button key={p.dias} type="button" role="radio" aria-checked={p.dias === dias} onClick={() => elegirTam(p.dias)} className={`flex min-h-[86px] flex-col items-center justify-center rounded-[14px] border-[1.5px] px-1.5 py-3 ${p.dias === dias ? "border-ink bg-ink text-white" : "border-ink/[.12] bg-white"}`}>
            <span className="font-display text-[22px] font-extrabold leading-none tracking-[-0.03em]">{p.dias}</span><span className="mt-1.5 text-[12px] font-semibold">{E2("platos", "meals")}</span><span className="mt-1 text-[13px] font-bold">{usd(p.cents)}</span></button>))}</div></div>
      <div>
        <div className="flex items-baseline justify-between gap-3 px-1"><span className={H2}>{E2(`Semana del ${fecha(a.dia, true)}`, `Week of ${fecha(a.dia, false)}`)}</span><span className="flex-none font-mono text-[11px] font-bold tracking-[0.06em] text-ink/60">{E2(`${suma} DE ${dias}`, `${suma} OF ${dias}`)}</span></div>
        <Escogidos es={es} desk={desk} platos={a.platos} dias={dias} cuantos={cuantos} alergenos={al.alergenos} onCambio={setCuantos} onLleno={() => setAviso(E2(`Ya tienes ${dias} platos.`, `You already have ${dias} meals.`))} />
        <p className="m-0 px-1 pt-3 text-[12.5px] font-medium leading-[1.5] text-ink/70">{E2("Si una semana no escoges, va el menú de la cocina. Si ese menú lleva algo que marcaste como alergia, no se cobra hasta que escojas.", "If you don’t choose one week, you get the kitchen’s menu. If that menu has something you marked as an allergy, you aren’t charged until you choose.")}</p>
      </div>
      <CajaAlergias es={es} negocio={o.nombre} atiende={h.alergias} al={al} onCambio={setAl} />
      <AvisoAlergia es={es} alergenos={al.alergenos} nota={al.nota.trim()} />
    </>);
  return (<>
    <Marco es={es} pantalla="SEMANA-ESCOGER" titulo={nombreSemana(es)} sub={E2(`${o.nombre} · cambias hasta el ${momento(a.corte, true)}`, `${o.nombre} · change until ${momento(a.corte, false)}`)} volver={alNegocio} atras={o.nombre} izq={izq}
      der={desk ? <Lleva es={es} t={E2("Tu semana", "Your week")} platos={escogidos} /> : null} barra={<Button variant="action" block onClick={seguir}>{E2("Seguir", "Continue")} · {usd(T.cents)}</Button>} />
    {aviso ? <Aviso msg={aviso} /> : null}
  </>);
}
