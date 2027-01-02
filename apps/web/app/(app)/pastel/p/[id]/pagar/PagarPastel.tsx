"use client";
/* C-7c (dibujo pastel-pagar) · Aprobar y pagar el pastel. La tarjeta, la verificación del banco, la dirección y la propina son las de Finalizar pedido y del Fogón (venta/[enlace]/pagar/PagarFogon.tsx).
   El servidor hace la cuenta y decide: aquí se manda lo que la persona vio, con la clave de ese precio (dos toques son un solo cobro). */
import { volverA } from "@/lib/volver-atras";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { CampoDinero } from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { conRed, esFallo } from "@/lib/con-red";
import { cajaDinero, LIM_NUM, usd } from "@/lib/dinero-comun";
import { urlFotoPrivada } from "../../../../n/[id]/encargo";
import type { MedidaVista, pagoMedida } from "@/lib/medida";
import { vibrar } from "@/lib/nativo/haptica";
import { refrescar } from "@/lib/nativo/senal";
import { MetodoPago, marcaB, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../../../pago/MetodoPago";
import { useVerificacion } from "../../../../pago/Verificacion";
import { Marco } from "../../../../venta/[enlace]/Marco";
import { Aviso, Donde, Resumen } from "../../../../venta/[enlace]/piezas";
import { cuentaPastel, pagarPastel } from "../../../acciones";
import { cargosDe } from "../../../cargos";
import { cargosF } from "../../../../pago/limpio/cuenta-fecha";
import { alergiaTexto, Button, caja, Icon, K, largo, mayus, Miniatura, tx } from "../../../piezas";

/* 30 dic (MG) · El dibujo nuevo, detrás de cliente.limpio: la misma lógica con otra vista, que solo se baja encendida. */
const PagoNuevo = dynamic(() => import("../../../../pago/limpio/Fecha").then((m) => m.PagoConFecha), { loading: () => null });

type Props = { limpio?: boolean; v: MedidaVista; pago0: Awaited<ReturnType<typeof pagoMedida>>; es: boolean; tarjeta: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null; acepta: boolean };
export function PagarPastel({ v, pago0, es, tarjeta: T, acepta, limpio }: Props) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), dl = v.modo === "delivery", ruta = `/pastel/p/${v.id}`;
  const [pago, setPago] = useState(pago0), [error, setError] = useState<string | null>(null), [aviso, setAviso] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const [tip, setTip] = useState("p18"), [tipAmt, setTipAmt] = useState("");
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(T?.tarjetas ?? []), [tarjeta, setTarjeta] = useState<Tarjeta | null>(T?.tarjetas.find((t) => t.def) ?? T?.tarjetas[0] ?? null);
  const [hoja, setHoja] = useState(false), [declinada, setDeclinada] = useState<string | null>(null);
  const V = useVerificacion(es, T?.modo, T?.pk), enCurso = useRef(false), pagado = useRef(false), n = useRef(0);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 4500); return () => clearTimeout(t); }, [aviso]);
  const P = pago.ok ? pago : null, c = P?.cuenta ?? null, p = v.precio!;
  const entrega = () => (dl && P?.pideProp ? { propina: { k: tip, ...(tip === "otro" ? { texto: tipAmt } : {}) } } : {});
  const releer = async () => {
    if (pagado.current || enCurso.current) return;
    const este = ++n.current, r = await conRed(() => cuentaPastel(v.id, entrega()));
    if (este !== n.current || pagado.current) return;
    if (esFallo(r)) return setAviso(tx(r.msg, es));
    if (r.ok && r.v.numero) { pagado.current = true; router.replace(`/pedido/${r.v.numero}`); return; }
    if (!r.ok && r.cambio) { router.replace(ruta); refrescar(router); return; }
    setPago(r);
  };
  // A domicilio, la cuenta se vuelve a pedir con la propina elegida.
  useEffect(() => { if (dl) void releer(); }, [dl, tip, tipAmt]); // eslint-disable-line react-hooks/exhaustive-deps

  const puede = !!c && !(P?.pideProp && tip !== "otro" && !c.propina);
  const pagar = async () => {
    if (!c || enCurso.current) return;
    if (!tarjeta) { setHoja(true); return; }
    enCurso.current = true; setOcupado(true); setError(null);
    const r = await conRed(() => pagarPastel({ id: v.id, clave: p.clave, pm: tarjeta.pm, regla: c.regla, visto: { envio: c.envio, propina: c.propina, total: c.total }, ...(dl && P?.dir ? { direccion: P.dir.id } : {}), ...entrega() }), { repetible: true });
    enCurso.current = false;
    if (esFallo(r)) { setError(tx(r.msg, es)); setOcupado(false); return; }
    if (r.ok) { pagado.current = true; vibrar("hecho"); router.replace(`/pedido/${r.numero}`); return; }
    setOcupado(false);
    if (r.entrar || r.perfil) return router.push(`/entrar?volver=${encodeURIComponent(`${ruta}/pagar`)}`);
    if (V.pide(r, () => void pagar())) return;
    if (r.tarjeta) setDeclinada(tarjeta.pm);
    setError(tx(r.msg, es));
    if (r.lleno || (r.cambio && !r.tarjeta)) { router.replace(ruta); refrescar(router); } else if (r.cargos || r.precio) void releer();
  };
  const ops = [v.sabor && v.relleno ? E2(`${tx(v.sabor, true)} con ${tx(v.relleno, true).toLowerCase()}.`, `${tx(v.sabor, false)} with ${tx(v.relleno, false).toLowerCase()}.`) : v.sabor || v.relleno ? `${tx(v.sabor ?? v.relleno, es)}.` : "", alergiaTexto(v, es) ? E2(`Alergia: ${alergiaTexto(v, es).toLowerCase()}.`, `Allergy: ${alergiaTexto(v, es).toLowerCase()}.`) : ""].filter(Boolean).join(" ");
  const dir = P?.dir ?? null, aqui = encodeURIComponent(`${ruta}/pagar`), nombre = tx(v.nombre, es);
  const mal = !pago.ok ? tx(pago.msg, es) : pago.falta ? tx(pago.falta, es) : null, foto = v.fotoIds[0] ? urlFotoPrivada(v.fotoIds[0]) : null;
  const cancelaT = E2(`Cancelas gratis hasta el ${largo(v.corte, true)}. Después no se devuelve, porque ya lo están haciendo.`, `Free cancellation until ${largo(v.corte, false)}. No refunds after that, because it’s already being made.`);
  const irDir = () => router.push(dir ? `/cuenta/direcciones?volver=${aqui}` : `/cuenta/direcciones/nueva?volver=${aqui}`), cargos = c ? cargosDe(c, E2, dl) : ([["Subtotal", usd(p.cents)]] as [string, string][]);
  const nota = `${E2("Para tu pedido de ", "For your order of ")}${usd(c ? c.total : p.cents)}. ${E2("Se cobra ahora.", "Charged now.")}`;
  const usar = (t: Tarjeta, nueva?: Tarjeta) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setTarjeta(t); setHoja(false); if (t.pm !== tarjeta?.pm) setError(null); };
  const tipL = ([["p15", "15%"], ["p18", "18%"], ["p20", "20%"]] as const).map(([k, l]) => ({ k, l, m: usd(Math.round((p.cents * Number(k.slice(1))) / 100)) }));
  if (limpio) return <PagoNuevo es={es} pantalla="PASTEL-PAGAR" que={E2(`${nombre}, ${v.porciones} porciones`, `${nombre}, ${v.porciones} servings`)} de={v.negocio.nombre} volver={() => volverA(router, ruta)} reloj={null} dl={dl} modo={null} cuando={null}
    fija={{ t: mayus(largo(v.para, es, dl)), d: dl ? E2("Te lo llevan", "Delivered to you") : E2("Lo recoges", "You pick it up") }}
    lugar={dl ? null : { t: P?.dirLocal ?? v.negocio.zona, d: P?.dirLocal ? v.negocio.nombre : E2("La dirección exacta te sale al pagar", "You get the exact address when you pay") }}
    dir={dl ? { t: dir ? dir.street : E2("Agrega tu dirección", "Add your address"), d: dir ? dir.apt ?? "" : E2("A dónde te lo llevan", "Where to deliver"), hay: !!dir, ir: irDir } : null}
    lineas={[{ q: 1, n: nombre, sum: [E2(`${v.porciones} porciones`, `${v.porciones} servings`), v.sabor && v.relleno ? E2(`${tx(v.sabor, true).toLowerCase()} con ${tx(v.relleno, true).toLowerCase()}`, `${tx(v.sabor, false).toLowerCase()} with ${tx(v.relleno, false).toLowerCase()}`) : v.sabor || v.relleno ? tx(v.sabor ?? v.relleno, es).toLowerCase() : "", alergiaTexto(v, es) ? E2(`alergia: ${alergiaTexto(v, es).toLowerCase()}`, `allergy: ${alergiaTexto(v, es).toLowerCase()}`) : ""].filter(Boolean).join(", "), p: usd(p.cents), foto }]} mas={null}
    propina={P?.pideProp ? { ops: tipL, k: tip, otra: tipAmt, monto: c ? usd(c.propina) : null, elegir: setTip, ponerOtra: (t) => { setTipAmt(t); setTip("otro"); } } : null}
    pago={{ tarjeta, declinada, abrir: () => setHoja(true), abierta: hoja, cerrar: () => setHoja(false), tarjetas, modo: T?.modo ?? null, pk: T?.pk ?? null, nota, usar }} avisame={null}
    cargos={c ? cargosF(c, E2, dl) : [[E2("Comida", "Food"), usd(p.cents)]]} total={c ? usd(c.total) : null} cancela={cancelaT} acepta={acepta} errores={[mal, error]} aviso={aviso} hojas={V.hoja}
    boton={{ t: ocupado ? E2("Enviando", "Sending") : E2("Pagar", "Pay"), m: c ? usd(c.total) : null, off: !puede || ocupado, onClick: () => void pagar() }} />;
  const izq = (
    <>
      <div className={`${caja} flex items-center gap-3.5`}>{v.fotoIds[0] ? <Miniatura src={urlFotoPrivada(v.fotoIds[0])} /> : null}<div className="min-w-0"><div className="text-[15px] font-bold">{nombre} · {E2(`${v.porciones} porciones`, `${v.porciones} servings`)}</div>{ops ? <div className="mt-1 break-words text-[12.5px] font-medium leading-[1.45] text-ink/65">{ops}</div> : null}</div></div>
      <div className={caja}><div className={K}>{dl ? E2("ENTREGA", "DELIVERY") : E2("RECOGES", "PICKUP")}</div><div className="mt-[11px]"><Donde t={mayus(largo(v.para, es, dl))} s={dl ? E2("A tu dirección", "To your address") : P?.dirLocal ?? E2(`Zona de ${v.negocio.zona}. La dirección se ve al pagar.`, `${v.negocio.zona} area. The address shows once you pay.`)} /></div></div>
      {dl ? (
        <div className={caja}>
          <div className={K}>{E2("DIRECCIÓN", "ADDRESS")}</div>
          <div className="mt-[11px] flex items-center gap-[11px]">
            <span className="grid size-9 flex-none place-items-center rounded-[11px] bg-action/10"><Icon name="home" size={17} color="var(--tl-action)" /></span>
            <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold">{dir ? dir.street : E2("Agrega tu dirección", "Add your address")}</div><div className="mt-0.5 text-[11.5px] font-medium text-ink/60">{dir ? dir.apt ?? "" : E2("A dónde te lo llevan", "Where to deliver")}</div></div>
            <button type="button" onClick={irDir} className="inline-flex min-h-11 flex-none items-center text-[12px] font-bold text-action">{dir ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</button>
          </div>
        </div>) : null}
      {P?.pideProp ? (
        <div className={caja}>
          <div className={K}>{E2("PROPINA AL REPARTIDOR", "DRIVER TIP")}</div>
          <div className="mt-[11px] grid grid-cols-4 gap-2">
            {([["p15", "15%"], ["p18", "18%"], ["p20", "20%"], ["otro", E2("Otro", "Other")]] as const).map(([k, l]) => { const on = tip === k; return (
              <button key={k} type="button" aria-pressed={on} onClick={() => setTip(k)} className={`flex h-12 flex-col items-center justify-center gap-[3px] rounded-xl border ${on ? "border-ink bg-ink text-white" : "border-ink/10 bg-white text-ink"}`}>
                <span className="text-[12.5px] font-bold">{l}</span>{k !== "otro" && <span className={`font-mono text-[9.5px] font-semibold ${on ? "text-white/60" : "text-ink/60"}`}>{usd(Math.round((p.cents * Number(k.slice(1))) / 100))}</span>}
              </button>); })}
          </div>
          {tip === "otro" && <div className="mt-2.5"><CampoDinero {...cajaDinero(E2, { k: E2("MONTO DE LA PROPINA", "TIP AMOUNT"), val: tipAmt, onChange: setTipAmt, ph: "5", cero: true, ...LIM_NUM.propina })} /></div>}
        </div>) : null}
      <div className={caja}><div className={K}>{E2("PAGO", "PAYMENT")}</div>
        <button type="button" data-screen-label="Checkout · tarjeta" onClick={() => setHoja(true)} className="mt-[11px] flex w-full items-center gap-3 rounded-[14px] border border-ink/[.12] px-3.5 py-3 text-left">
          {tarjeta ? <span className="grid h-[26px] w-[40px] flex-none place-items-center rounded-[6px] bg-ink font-mono text-[8.5px] font-extrabold tracking-[0.06em] text-white">{marcaB(tarjeta.marca)}</span> : <Icon name="card" size={18} />}
          <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold">{tarjeta ? tarjetaL(tarjeta) : E2("Agregar tarjeta", "Add a card")}</span>
            {declinada && tarjeta?.pm === declinada && <span className="mt-0.5 block font-mono text-[9.5px] font-bold tracking-[0.08em] text-danger">{E2("TU BANCO LA RECHAZÓ · CAMBIA DE TARJETA", "YOUR BANK DECLINED IT · CHANGE CARD")}</span>}</span>
          <span className="flex-none text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar", "Change") : ""}</span>
        </button>
        <div className="mt-3 border-t border-ink/[.07] pt-3 text-[12.5px] font-medium leading-[1.5] text-ink/70">{cancelaT}</div>
      </div>
    </>);
  const der = (
    <>
      <Resumen es={es} lineas={[{ q: 1, n: nombre, p: usd(p.cents) }]} cargos={cargos} total={c ? usd(c.total) : null} />
      {mal || error || acepta ? <div className="px-1">
        {mal ? <div role="alert" className="mb-2 text-[13px] font-semibold leading-[1.45] text-danger">{mal}</div> : null}
        {error ? <div role="alert" className="mb-2 text-[13px] font-semibold leading-[1.45] text-danger">{error}</div> : null}
        {acepta ? (
          <p data-acepta-pedido className="m-0 text-[12px] font-medium leading-normal text-ink/60">
            {E2("Al enviar el pedido aceptas los ", "By placing the order you accept To'Latino's ")}<a href="/terminos" target="_blank" rel="noopener" className="font-bold text-action">{E2("Términos", "Terms")}</a>
            {E2(" y la ", " and ")}<a href="/privacidad" target="_blank" rel="noopener" className="font-bold text-action">{E2("Privacidad", "Privacy policy")}</a>{E2(" de To'Latino.", ".")}
          </p>) : null}
      </div> : null}
    </>);
  return (
    <>
      <Marco es={es} pantalla="PASTEL-PAGAR" titulo={E2("Finalizar pedido", "Checkout")} sub={v.negocio.nombre} volver={() => volverA(router, ruta)} atras={E2("Tu precio", "Your price")} izq={izq} der={der}
        barra={<Button variant="action" block disabled={!puede || ocupado} onClick={() => void pagar()}>{ocupado ? E2("Enviando…", "Sending…") : c ? `${E2("Pagar", "Pay")} ${usd(c.total)}` : E2("Pagar", "Pay")}</Button>} />
      {V.hoja}
      {hoja && T && (
        <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={declinada} modo={T.modo} pk={T.pk}
          nota={nota}
          onClose={() => setHoja(false)}
          onUsar={usar} />
      )}
      {aviso ? <Aviso msg={aviso} /> : null}
    </>);
}
