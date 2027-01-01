"use client";
/* F-3 (dibujos fogon-pagar-hora y fogon-pagar-pago) · Los dos pasos del pago de una venta con fecha. La tarjeta, la verificación del banco, la dirección y la propina
   son las de Finalizar pedido (n/[id]/pagar/Pagar.tsx). El servidor hace la cuenta y decide: aquí se manda lo que la persona vio. */
import { volverA } from "@/lib/volver-atras";
import { CampoDinero } from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { conRed, esFallo } from "@/lib/con-red";
import { cajaDinero, LIM_NUM, usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { diaLargo, diaTexto, horaPared } from "@/lib/encargos-comun";
import type { PagoV } from "@/lib/fogon-cliente";
import { vibrar } from "@/lib/nativo/haptica";
import { Modos } from "../../../n/[id]/MenuCliente";
import { MetodoPago, marcaB, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../../pago/MetodoPago";
import { useVerificacion } from "../../../pago/Verificacion";
import { cuentaDelPago, elegirHora, pagarVenta } from "../acciones";
import { Aviso, Button, caja, Cuando, Donde, Icon, K, momentoLargo, Reloj, Resumen, StepHeader, tx } from "../piezas";
import { useReloj } from "../reloj";
import { cargosF } from "../../../pago/limpio/cuenta-fecha";

/* 30 dic (MG) · El dibujo nuevo, detrás de cliente.limpio: la misma lógica con otra vista, que solo se baja encendida. */
const PagoNuevo = dynamic(() => import("../../../pago/limpio/Fecha").then((m) => m.PagoConFecha), { loading: () => null });

type Props = { limpio?: { fotos: Record<string, string | null>; relojMin: number } | null; pago0: PagoV; paso: 1 | 2; es: boolean; tarjeta: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null; acepta: boolean };

export function PagarFogon({ pago0, paso, es, tarjeta: T, acepta, limpio }: Props) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), desk = useAncho() >= 1024;
  const enlace = pago0.venta.enlace, ruta = `/venta/${enlace}`;
  const [pago, setPago] = useState(pago0);
  const [modo, setModo] = useState(pago0.modo);
  const [sel, setSel] = useState<string | null>(pago0.elegida);
  const [dia, setDia] = useState(() => pago0.horas.find((h) => h.id === pago0.elegida)?.fecha ?? pago0.horas.find((h) => !h.llena)?.fecha ?? pago0.horas[0]?.fecha ?? "");
  const [aviso, setAviso] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const [eligiendo, setEligiendo] = useState(false), [faltaHora, setFaltaHora] = useState(false); // la app nueva: una sola página
  const [tip, setTip] = useState("p18"), [tipAmt, setTipAmt] = useState("");
  const [avisame, setAvisame] = useState(pago0.avisame);
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(T?.tarjetas ?? []), [tarjeta, setTarjeta] = useState<Tarjeta | null>(T?.tarjetas.find((t) => t.def) ?? T?.tarjetas[0] ?? null);
  const [hoja, setHoja] = useState(false), [declinada, setDeclinada] = useState<string | null>(null);
  const V = useVerificacion(es, T?.modo, T?.pk);
  const enCurso = useRef(false), pagado = useRef(false);
  const dl = pago.modo === "delivery";
  useEffect(() => { setPago(pago0); setSel(pago0.elegida); setModo(pago0.modo); }, [pago0]);
  useEffect(() => { window.scrollTo(0, 0); }, [paso]);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 4500); return () => clearTimeout(t); }, [aviso]);

  const entrega = () => (dl ? { propina: { k: tip, ...(tip === "otro" ? { texto: tipAmt } : {}) } } : {});
  const fuera = () => { pagado.current = true; router.replace(`${ruta}/pagar?v=1`); refrescar(router); }; // la página enseña lo que tenía
  const n = useRef(0);
  const releer = async () => {
    if (pagado.current || enCurso.current) return;
    const yo = ++n.current, r = await conRed(() => cuentaDelPago(enlace, entrega()));
    if (yo !== n.current || pagado.current) return;
    if (esFallo(r)) return setAviso(tx(r.msg, es));
    if (!r.ok) return setAviso(tx(r.msg, es));
    if (!r.pago) return fuera();
    setPago(r.pago);
  };
  const txtReloj = useReloj(pago, () => void releer());
  // Paso 2 a domicilio: la cuenta se vuelve a pedir con la propina elegida.
  useEffect(() => { if ((paso === 2 || limpio) && dl) void releer(); }, [paso, dl, tip, tipAmt]); // eslint-disable-line react-hooks/exhaustive-deps

  const irEntrar = () => router.push(`/entrar?volver=${encodeURIComponent(`${ruta}/pagar`)}`);
  const continuar = async () => {
    if (!sel || enCurso.current) return;
    if (sel === pago.elegida && modo === pago.modo) return router.push(`${ruta}/pagar?paso=2`); // la hora ya es la suya: no se vuelve a apartar (un pedido a mano puede pasar del tope)
    enCurso.current = true; setOcupado(true);
    const r = await conRed(() => elegirHora(enlace, { hora: sel, modo }), { repetible: true });
    enCurso.current = false; setOcupado(false);
    if (esFallo(r)) return setAviso(tx(r.msg, es));
    if (r.ok) return router.push(`${ruta}/pagar?paso=2`);
    if (r.entrar || r.perfil) return irEntrar();
    if (r.vencido) return fuera();
    setAviso(tx(r.msg, es)); setSel(null); refrescar(router);
  };

  /* La app nueva, en una página: tocar una hora la aparta con la misma acción de «Continuar al pago» y vuelve a pedir la cuenta. */
  const elegir = async (id: string, m: "pickup" | "delivery") => {
    if (enCurso.current) return;
    setSel(id); setFaltaHora(false); setError(null);
    if (id === pago.elegida && m === pago.modo) return; // ya es la suya: no se vuelve a apartar
    enCurso.current = true; setOcupado(true); setEligiendo(true);
    const r = await conRed(() => elegirHora(enlace, { hora: id, modo: m }), { repetible: true });
    enCurso.current = false;
    if (!esFallo(r) && r.ok) await releer();
    setOcupado(false); setEligiendo(false);
    if (esFallo(r)) { setSel(pago.elegida); setModo(pago.modo); return setAviso(tx(r.msg, es)); }
    if (r.ok) return;
    if (r.entrar || r.perfil) return irEntrar();
    if (r.vencido) return fuera();
    setAviso(tx(r.msg, es)); setSel(null); refrescar(router);
  };

  const K0 = pago.carrito.ok ? pago.carrito : null;
  const hora = pago.horas.find((h) => h.id === (pago.elegida ?? sel));
  const puede = !!K0 && K0.estado === "vivo" && !(pago.pidePropina && tip !== "otro" && !K0.cuenta.propina);
  const pagar = async () => {
    if (!K0 || enCurso.current) return;
    if (!tarjeta) { setHoja(true); return; }
    enCurso.current = true; setOcupado(true); setError(null);
    const c = K0.cuenta;
    const r = await conRed(() => pagarVenta(enlace, { apartado: pago.apartado, pm: tarjeta.pm, regla: c.regla, visto: { envio: c.envio, propina: c.propina, total: c.total }, avisame, ...(dl && K0.dir ? { direccion: K0.dir.id } : {}), ...entrega() }), { repetible: true });
    enCurso.current = false;
    if (esFallo(r)) { setError(tx(r.msg, es)); setOcupado(false); return; }
    if (r.ok) { pagado.current = true; vibrar("hecho"); router.replace(`/pedido/${r.numero}`); return; }
    setOcupado(false);
    if (r.entrar || r.perfil) return irEntrar();
    if (V.pide(r, () => void pagar())) return;
    if (r.vencido) return fuera();
    if (r.tarjeta) setDeclinada(tarjeta.pm);
    setError(tx(r.msg, es));
    if (r.hora) { router.replace(`${ruta}/pagar`); refrescar(router); }
    else if (r.cargos) void releer();
    else if (r.agotado || r.menu) router.push(ruta);
  };

  const zona = pago.negocio.casa || !pago.negocio.direccion ? E2(`Zona de ${pago.negocio.zona}`, `${pago.negocio.zona} area`) : pago.negocio.direccion;
  const zonaS = pago.negocio.casa || !pago.negocio.direccion ? E2("La dirección exacta al confirmarse.", "Exact address once confirmed.") : pago.negocio.nombre;
  const lineas = pago.lineas.map((l) => ({ q: l.q, n: tx(l.n, es), sum: [...l.ops.map((o) => tx(o, es)), ...l.sabores.map((s) => `${s.q}× ${tx(s.n, es)}`), l.nota ? `“${l.nota}”` : ""].filter(Boolean).join(" · "), p: usd(l.cents) }));
  const c = K0?.cuenta;
  const cargos: [string, string][] = c ? ([["Subtotal", usd(c.sub)], ...(dl ? [[E2("Envío", "Delivery"), c.envio ? usd(c.envio) : E2("Gratis", "Free")]] : []), ...(c.propina ? [[E2("Propina", "Tip"), usd(c.propina)]] : []),
    [E2("Impuesto", "Tax"), usd(c.tax)], ...(c.cargos.servicio ? [[E2("Cargo de servicio", "Service fee"), usd(c.cargos.servicio)]] : []), ...(c.cargos.pequeno ? [[E2("Pedido pequeño", "Small order fee"), usd(c.cargos.pequeno)]] : [])] as [string, string][]) : [["Subtotal", usd(pago.sub)]];
  // Paso 1 a domicilio: el envío y la propina dependen de la dirección, que va en el paso 2. Se dice, y no se pinta un total que después sube.
  const faltaEnvio = paso === 1 && modo === "delivery";
  const cargosSinEnvio: [string, string][] = [["Subtotal", usd(pago.sub)], [E2("Envío, impuesto y cargos", "Delivery, tax and fees"), E2("En el siguiente paso", "Next step")]];
  const resumen = <Resumen es={es} lineas={lineas} cargos={faltaEnvio ? cargosSinEnvio : cargos} total={faltaEnvio ? null : usd(c ? c.total : pago.sub)} />;

  const cancela = K0?.a.cancela;
  const cancelaT = !cancela ? null : new Date(cancela).getTime() > Date.now()
    ? E2(`Cancelas gratis hasta el ${momentoLargo(cancela, pago.venta.tz, true)}. Después, y si no ${dl ? "lo recibes" : "recoges"}, no se devuelve.`, `Free cancellation until ${momentoLargo(cancela, pago.venta.tz, false)}. After that, or if you don’t ${dl ? "receive it" : "pick up"}, there is no refund.`)
    : E2(`Ya no se puede cancelar sin costo. Si no ${dl ? "lo recibes" : "recoges"}, no se devuelve.`, `It can no longer be cancelled for free. If you don’t ${dl ? "receive it" : "pick up"}, there is no refund.`);
  const horaL = hora ? `${tx(diaTexto(hora.fecha), es).replace(/^./, (x) => x.toUpperCase()).split(",")[0]} ${tx(diaLargo(hora.fecha), es).split(" ").slice(1).join(" ")}, ${horaPared(hora.hora)}` : "";
  const irDir = () => { const aqui = encodeURIComponent(`${ruta}/pagar${limpio ? "" : "?paso=2"}`); router.push(K0?.dir ? `/cuenta/direcciones?volver=${aqui}` : `/cuenta/direcciones/nueva?volver=${aqui}`); };
  const nota = `${E2("Para tu pedido de ", "For your order of ")}${usd(c ? c.total : pago.sub)}. ${E2("Se cobra ahora.", "Charged now.")}`;
  const usar = (t: Tarjeta, nueva?: Tarjeta) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setTarjeta(t); setHoja(false); if (t.pm !== tarjeta?.pm) setError(null); };
  const titulo = paso === 1 ? E2("Hora", "Time") : E2("Pago", "Payment");
  const volver = () => (paso === 2 ? volverA(router, `${ruta}/pagar`) : volverA(router, ruta));
  const tipL = ([["p15", "15%"], ["p18", "18%"], ["p20", "20%"]] as const).map(([k, l]) => ({ k, l, m: usd(Math.round((pago.sub * Number(k.slice(1))) / 100)) }));
  if (limpio) {
    // Una sola página: la hora se aparta al tocarla (la misma acción de «Continuar») y el botón de pagar dice lo que falta.
    const lista = !!sel && sel === pago.elegida && modo === pago.modo, sinCuenta = modo !== pago.modo, dom = modo === "delivery";
    const paga = () => { if (sel) return void pagar(); setFaltaHora(true); document.querySelector("[data-cuando]")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }); };
    return <PagoNuevo es={es} pantalla="FOGON-PAGAR" que={tx(pago.venta.titulo, es)} de={pago.negocio.nombre} volver={() => volverA(router, ruta)} reloj={{ txt: txtReloj, total: limpio.relojMin * 60 }} dl={dom}
      modo={pago.venta.recoge && pago.venta.lleva ? { k: modo, envio: dl && c ? (c.envio ? usd(c.envio) : E2("Gratis", "Free")) : null, elegir: (k) => { if (enCurso.current || k === modo) return; setModo(k); if (sel) void elegir(sel, k); } } : null}
      cuando={{ horas: pago.horas, dia, sel, onDia: (f) => { if (f === dia) return; setDia(f); setSel(null); }, onSel: (id) => void elegir(id, modo), falta: faltaHora && !sel }} fija={null}
      lugar={dom ? null : { t: pago.negocio.casa || !pago.negocio.direccion ? pago.negocio.zona : pago.negocio.direccion, d: pago.negocio.casa || !pago.negocio.direccion ? E2("La dirección exacta te sale al pagar", "You get the exact address when you pay") : pago.negocio.nombre }}
      dir={!dom ? null : sinCuenta ? { t: E2("A tu dirección", "To your address"), d: E2("La confirmas al escoger la hora", "You confirm it when you pick the time"), hay: false, ir: null } : { t: K0?.dir ? K0.dir.street : E2("Agrega tu dirección", "Add your address"), d: K0?.dir ? K0.dir.apt ?? "" : E2("A dónde te lo llevan", "Where to deliver"), hay: !!K0?.dir, ir: irDir }}
      lineas={lineas.map((l, i) => ({ ...l, sum: l.sum.replaceAll("× ", " ").replaceAll(" · ", ", ").replaceAll("“", "«").replaceAll("”", "»"), foto: limpio.fotos[pago.lineas[i]!.p] ?? null }))} mas={() => router.push(ruta)}
      propina={dom && !sinCuenta && pago.pidePropina ? { ops: tipL, k: tip, otra: tipAmt, monto: c ? usd(c.propina) : null, elegir: setTip, ponerOtra: (t) => { setTipAmt(t); setTip("otro"); } } : null}
      pago={{ tarjeta, declinada, abrir: () => setHoja(true), abierta: hoja, cerrar: () => setHoja(false), tarjetas, modo: T?.modo ?? null, pk: T?.pk ?? null, nota, usar }}
      avisame={{ on: avisame, cambia: () => setAvisame(!avisame) }} cargos={sinCuenta || !c ? [[E2("Comida", "Food"), usd(pago.sub)], [dom ? E2("Delivery, servicio e impuesto", "Delivery, service and tax") : E2("Servicio e impuesto", "Service and tax"), sinCuenta || !dom ? E2("Al escoger la hora", "When you pick the time") : E2("Según la dirección", "Based on address")]] : cargosF(c, E2, dl)} total={sinCuenta || !c ? null : usd(c.total)}
      cancela={lista ? cancelaT : null} acepta={acepta} errores={[sel && !sinCuenta && !pago.carrito.ok ? tx(pago.carrito.msg, es) : null, error]} aviso={aviso} hojas={V.hoja}
      boton={{ t: ocupado && !eligiendo ? E2("Enviando", "Sending") : E2("Pagar", "Pay"), m: c && !sinCuenta ? usd(c.total) : null, off: ocupado || (!!sel && (!lista || !puede)), onClick: paga }} />;
  }

  const izq1 = (
    <>
      <div className={caja}>
        {pago.venta.recoge && pago.venta.lleva ? <div className="mb-3.5"><Modos modes={([["pickup", E2("Recoger", "Pickup"), "bag"], ["delivery", E2("Entrega", "Delivery"), "truck"]] as const).map(([k, l, icon]) => ({ k, l, icon, on: modo === k, onClick: () => setModo(k) }))} /></div> : null}
        <div className={K}>{modo === "delivery" ? E2("ENTREGA", "DELIVERY") : E2("RECOGER", "PICKUP")}</div>
        <div className="mt-[11px]">{modo === "delivery" ? <Donde t={E2("A tu dirección", "To your address")} s={E2("La confirmas en el siguiente paso, con el envío y el total.", "You confirm it in the next step, with delivery and the total.")} /> : <Donde t={zona} s={zonaS} />}</div>
      </div>
      <div className={caja}>
        <div className={K}>{E2("¿PARA CUÁNDO?", "FOR WHEN?")}</div>
        <Cuando es={es} horas={pago.horas} dia={dia} sel={sel} onDia={(f) => { setDia(f); setSel(null); }} onSel={setSel} />
      </div>
    </>);

  const K2 = dl && K0?.dir;
  const izq2 = (
    <>
      <div className={caja}>
        <div className={K}>{dl ? E2("ENTREGA", "DELIVERY") : E2("RECOGES", "PICKUP")}</div>
        <div className="mt-[11px]"><Donde t={horaL} s={dl ? E2("A tu dirección", "To your address") : zona} boton={E2("Cambiar", "Change")} onBoton={() => router.push(`${ruta}/pagar`)} /></div>
      </div>
      {dl ? (
        <div className={caja}>
          <div className={K}>{E2("DIRECCIÓN", "ADDRESS")}</div>
          <div className="mt-[11px] flex items-center gap-[11px]">
            <span className="grid size-9 flex-none place-items-center rounded-[11px] bg-action/10"><Icon name="home" size={17} color="var(--tl-action)" /></span>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-bold">{K2 ? K2.street : E2("Agrega tu dirección", "Add your address")}</div>
              <div className="mt-0.5 text-[11.5px] font-medium text-ink/60">{K2 ? K2.apt ?? "" : E2("A dónde te lo llevan", "Where to deliver")}</div>
            </div>
            <button type="button" onClick={irDir} className="inline-flex min-h-11 flex-none items-center text-[12px] font-bold text-action">{K2 ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</button>
          </div>
        </div>) : null}
      {pago.pidePropina ? (
        <div className={caja}>
          <div className={K}>{E2("PROPINA AL REPARTIDOR", "DRIVER TIP")}</div>
          <div className="mt-[11px] grid grid-cols-4 gap-2">
            {([["p15", "15%"], ["p18", "18%"], ["p20", "20%"], ["otro", E2("Otro", "Other")]] as const).map(([k, l]) => {
              const on = tip === k;
              return (
                <button key={k} type="button" aria-pressed={on} onClick={() => setTip(k)} className={`flex h-12 flex-col items-center justify-center gap-[3px] rounded-xl border ${on ? "border-ink bg-ink text-white" : "border-ink/10 bg-white text-ink"}`}>
                  <span className="text-[12.5px] font-bold">{l}</span>
                  {k !== "otro" && <span className={`font-mono text-[9.5px] font-semibold ${on ? "text-white/60" : "text-ink/60"}`}>{usd(Math.round((pago.sub * Number(k.slice(1))) / 100))}</span>}
                </button>);
            })}
          </div>
          {tip === "otro" && <div className="mt-2.5"><CampoDinero {...cajaDinero(E2, { k: E2("MONTO DE LA PROPINA", "TIP AMOUNT"), val: tipAmt, onChange: setTipAmt, ph: "5", cero: true, ...LIM_NUM.propina })} /></div>}
        </div>) : null}
      <div className={caja}>
        <div className={K}>{E2("PAGO", "PAYMENT")}</div>
        <button type="button" data-screen-label="Checkout · tarjeta" onClick={() => setHoja(true)} className="mt-[11px] flex w-full items-center gap-3 rounded-[14px] border border-ink/[.12] px-3.5 py-3 text-left">
          {tarjeta ? <span className="grid h-[26px] w-[40px] flex-none place-items-center rounded-[6px] bg-ink font-mono text-[8.5px] font-extrabold tracking-[0.06em] text-white">{marcaB(tarjeta.marca)}</span> : <Icon name="card" size={18} />}
          <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold">{tarjeta ? tarjetaL(tarjeta) : E2("Agregar tarjeta", "Add a card")}</span>
            {declinada && tarjeta?.pm === declinada && <span className="mt-0.5 block font-mono text-[9.5px] font-bold tracking-[0.08em] text-danger">{E2("TU BANCO LA RECHAZÓ · CAMBIA DE TARJETA", "YOUR BANK DECLINED IT · CHANGE CARD")}</span>}</span>
          <span className="flex-none text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar", "Change") : ""}</span>
        </button>
      </div>
    </>);

  const der2 = (
    <>
      {resumen}
      <div className="px-1">
        {!pago.carrito.ok ? <div role="alert" className="mb-2 text-[13px] font-semibold leading-[1.45] text-danger">{tx(pago.carrito.msg, es)}</div> : null}
        {error ? <div role="alert" className="mb-2 text-[13px] font-semibold leading-[1.45] text-danger">{error}</div> : null}
        <div className="text-[13.5px] font-bold">{E2("Se cobra ahora", "You’re charged now")}</div>
        {cancela ? <div className="mt-1 text-pretty text-[12px] font-medium leading-[1.5] text-ink/70">{cancelaT}</div> : null}
        <button type="button" role="checkbox" aria-checked={avisame} onClick={() => setAvisame(!avisame)} className="mt-2 flex min-h-11 w-full items-center gap-2.5 text-left">
          <span className={`grid size-5 flex-none place-items-center rounded-md ${avisame ? "bg-ink" : "border-[1.5px] border-ink/20 bg-white"}`}>{avisame && <Icon name="check" size={12} color="var(--tl-white)" strokeWidth={2.8} />}</span>
          <span className="text-[12.5px] font-semibold text-ink/75">{E2("Avísame de los próximos Fogones", "Tell me about the next Fogones")}</span>
        </button>
        {acepta ? (
          <p data-acepta-pedido className="m-0 text-[12px] font-medium leading-normal text-ink/60">
            {E2("Al enviar el pedido aceptas los ", "By placing the order you accept To'Latino's ")}<a href="/terminos" target="_blank" rel="noopener" className="font-bold text-action">{E2("Términos", "Terms")}</a>
            {E2(" y la ", " and ")}<a href="/privacidad" target="_blank" rel="noopener" className="font-bold text-action">{E2("Privacidad", "Privacy policy")}</a>{E2(" de To'Latino.", ".")}
          </p>) : null}
      </div>
    </>);

  const boton = paso === 1
    ? <Button variant="action" block disabled={!sel || ocupado} onClick={continuar}>{E2("Continuar al pago", "Continue to payment")}</Button>
    : <Button variant="action" block disabled={!puede || ocupado} onClick={pagar}>{ocupado ? E2("Enviando…", "Sending…") : c ? `${E2("Pagar", "Pay")} ${usd(c.total)}` : E2("Pagar", "Pay")}</Button>;
  const izq = paso === 1 ? izq1 : izq2, der = paso === 1 ? (desk ? resumen : null) : der2;
  return (
    <>
      {desk ? (
        <div data-pantalla="FOGON-PAGAR" className="min-h-dvh bg-paper px-[30px] pb-[60px] pt-[22px]">
          <div className="mx-auto max-w-[1180px]">
            <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} />{pago.negocio.nombre}</button>
            <div className="mt-2 flex items-center justify-between gap-6"><h1 className="m-0 font-display text-[32px] font-extrabold leading-none tracking-[-0.045em]">{titulo}</h1><Reloj es={es} txt={txtReloj} className="w-[372px] rounded-[14px]" /></div>
            <div className="mt-[9px] font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/60">{E2(`Paso ${paso} de 2 · `, `Step ${paso} of 2 · `)}{tx(pago.venta.titulo, es)}</div>
            <div className="mt-6 grid grid-cols-[minmax(0,1fr)_372px] items-start gap-x-12">
              <div className="flex min-w-0 flex-col gap-3.5">{izq}</div>
              <aside className="flex flex-col gap-3">{der}<div className="grid">{boton}</div></aside>
            </div>
          </div>
        </div>
      ) : (
        <div data-pantalla="FOGON-PAGAR" className="min-h-dvh bg-paper pb-[120px]">
          <div className="sticky top-[57px] z-20 grid"><StepHeader title={titulo} step={paso} total={2} backLabel={E2("Volver", "Back")} onBack={volver} /><Reloj es={es} txt={txtReloj} className="border-b border-ink/[.07] !bg-white" /></div>
          <div className="flex flex-col gap-3 px-4 pt-4">{izq}{der}</div>
          <div className="fixed inset-x-0 bottom-0 z-30 grid border-t border-ink/[.08] bg-white px-4 pb-5 pt-3">{boton}</div>
        </div>
      )}
      {V.hoja}
      {hoja && T && (
        <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={declinada} modo={T.modo} pk={T.pk}
          nota={nota}
          onClose={() => setHoja(false)}
          onUsar={usar} />
      )}
      {aviso ? <Aviso msg={aviso} /> : null}
    </>
  );
}
