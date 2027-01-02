"use client";
/* C-7c (dibujo pastel-pedir) · Pedir precio: porciones, sabor, relleno, la idea, fotos de ejemplo, alergias y para cuándo. Comparado (BU): Etsy (el pedido a la medida: se cuenta la idea y llega un precio) y
   DoorDash (la hoja de un producto: opciones y un solo botón con lo que sigue). Lo de alergias y las fotos vive en la memoria de la pantalla; el resto se guarda en la pestaña solo si hay que entrar. */
import { volverA } from "@/lib/volver-atras";
import { dosIdiomas } from "@/lib/dos-idiomas";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { alergiaValida, NOTA_ALERGIA_MAX } from "@/lib/alergia-comun";
import { conRed, esFallo } from "@/lib/con-red";
import { NOMBRES, NUEVE } from "@/lib/dieta";
import { usd } from "@/lib/dinero-comun";
import { diaLargo, franjaTexto, horaPared } from "@/lib/encargos-comun";
import { urlFotoPrivada } from "../../n/[id]/encargo";
import type { HojaPastel, MedidaVista } from "@/lib/medida";
import { refrescar } from "@/lib/nativo/senal";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { AlergiaPedido, ALERGIA_VACIA, type AlergiaEscrita } from "../../n/[id]/pagar/AlergiaPedido";
import { Modos } from "../../n/[id]/MenuCliente";
import { Marco } from "../../venta/[enlace]/Marco";
import { Aviso, DateStrip, TimeSlots } from "../../venta/[enlace]/piezas";
import { cambiarFecha, pedir } from "../acciones";
import { alergiaTexto, Button, caja, Chip, Dato, Foto, Icon, mayus, Miniatura, tx } from "../piezas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { QtyStepper } = UI as unknown as Record<"QtyStepper", ComponentType<any>>;
const Campo = ({ t, r, children }: { t: string; r?: string; children: ReactNode }) => (
  <div role="group" aria-label={t} className="border-t border-ink/[.07] pt-4 first:border-t-0 first:pt-0"><div className="flex items-baseline justify-between gap-2.5"><span className="text-[14px] font-bold">{t}</span>{r ? <span className="flex-none font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{r}</span> : null}</div><div className="mt-2.5">{children}</div></div>);
const DE_FRENTE = ["leche", "huevo", "nueces", "trigo"] as const;
type Borrador = { porciones: number; sabor: number | null; relleno: number | null; idea: string; fecha: string; hora: string };

const PedirLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.PedirLimpio));

export type PastelCorto = { id: string; nombre: { es: string; en: string }; desde: number; foto: string | null };
export function Pedir({ h, v, es, sesion, limpio, lista = [], donde }: { h: HojaPastel; v: MedidaVista | null; es: boolean; sesion: boolean; limpio?: boolean; lista?: PastelCorto[]; donde?: { dir: string | null; envio: number | null } }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), desk = useAncho() >= 1024, P = h.pastel, LL = `tl-pastel:${P.id}`;
  // El precio sigue valiendo y solo se llenó el día: aquí no se cambia nada más.
  const soloFecha = v?.estado === "precio" && v.lleno;
  const busca = (L: { es: string }[], x: { es: string } | null | undefined) => { const i = x ? L.findIndex((o) => o.es === x.es) : -1; return i < 0 ? null : i; };
  const [por, setPor] = useState(v ? Math.min(P.max, Math.max(P.min, v.porciones)) : limpio ? Math.min(P.max, Math.max(P.min, 20)) : P.min);
  const [sabor, setSabor] = useState<number | null>(v ? busca(P.sabores, v.sabor) : P.sabores.length === 1 ? 0 : null), [relleno, setRelleno] = useState<number | null>(v ? busca(P.rellenos, v.relleno) : P.rellenos.length === 1 ? 0 : null);
  const [idea, setIdea] = useState(v?.idea ?? ""), [fotos, setFotos] = useState<string[]>(v?.fotoIds ?? []), [subiendo, setSubiendo] = useState(false);
  const [al, setAl] = useState<AlergiaEscrita>(v ? { alergenos: NUEVE.filter((k) => v.alergenos.includes(k)), nota: v.alergiaNota ?? "" } : ALERGIA_VACIA), [otra, setOtra] = useState(() => !!v && (!!v.alergiaNota || v.alergenos.some((k) => !(DE_FRENTE as readonly string[]).includes(k))));
  const [modo, setModo] = useState<"pickup" | "delivery">(v ? (v.modo === "delivery" && h.entrega ? "delivery" : "pickup") : h.dias.pickup.length ? "pickup" : "delivery");
  const dias = h.dias[modo], dlv = modo === "delivery";
  const vale = (f: string, hh: string) => !!h.dias[modo].find((d) => d.fecha === f && !d.lleno && d.horas.includes(hh));
  const [fecha, setFecha] = useState(v && vale(v.fecha, v.hora) ? v.fecha : ""), [hora, setHora] = useState(v && vale(v.fecha, v.hora) ? v.hora : "");
  const [aviso, setAviso] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const input = useRef<HTMLInputElement>(null), clave = useRef(h.clave), enCurso = useRef(false);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 5000); return () => clearTimeout(t); }, [aviso]);
  const [mal, setMal] = useState<"sa" | "re" | "id" | "cu" | null>(null), antes = useRef(P);
  // Escogió otro pastel del mismo negocio: se queda lo escrito; el sabor y el relleno, si también los hay; el día se vuelve a escoger.
  useEffect(() => {
    const A = antes.current; if (A.id === P.id) return;
    antes.current = P; clave.current = h.clave; setMal(null); setFecha(""); setHora("");
    setPor((n) => Math.max(P.min, Math.min(P.max, n)));
    setSabor((i) => P.sabores.length === 1 ? 0 : busca(P.sabores, i == null ? null : A.sabores[i])); setRelleno((i) => P.rellenos.length === 1 ? 0 : busca(P.rellenos, i == null ? null : A.rellenos[i]));
    if (!h.dias[modo].length) setModo(h.dias.pickup.length ? "pickup" : "delivery");
  }, [P.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lo que escribió antes de entrar, una vez.
  useEffect(() => {
    if (v || !sesion) return;
    try {
      const b = JSON.parse(sessionStorage.getItem(LL) ?? "null") as Borrador | null; sessionStorage.removeItem(LL);
      if (!b) return;
      setPor(Math.min(P.max, Math.max(P.min, Number(b.porciones) || P.min))); setSabor(b.sabor); setRelleno(b.relleno); setIdea(String(b.idea ?? "").slice(0, 300));
      if (vale(b.fecha, b.hora)) { setFecha(b.fecha); setHora(b.hora); }
    } catch { /* sin almacenamiento: empieza vacío */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const yo = `/pastel/${P.id}${v ? `?de=${v.id}` : ""}`, volver = () => volverA(router, v ? `/pastel/p/${v.id}` : `/n/${h.negocio.id}`);
  const irEntrar = () => { try { sessionStorage.setItem(LL, JSON.stringify({ porciones: por, sabor, relleno, idea, fecha, hora } satisfies Borrador)); } catch { /* sin almacenamiento: se pierde lo escrito */ } router.push(`/entrar?volver=${encodeURIComponent(yo)}`); };
  const subir = async (f: File | undefined) => {
    if (!f) return;
    setSubiendo(true);
    const r = await subirFoto(fotoDe("request", f), "privado").catch(() => null);
    setSubiendo(false);
    if (r?.ok && r.id) setFotos((L) => [...L, r.id!].slice(0, 3)); else setAviso(r?.mensaje ? tx(r.mensaje, es) : E2("No se pudo subir la foto. Prueba de nuevo.", "Could not upload the photo. Try again."));
  };
  const falta = () => soloFecha ? null : P.sabores.length && sabor == null ? E2("Elige el sabor.", "Pick the flavor.") : P.rellenos.length && relleno == null ? E2("Elige el relleno.", "Pick the filling.") : !idea.trim() ? E2("Cuenta tu idea para que te pongan precio.", "Tell them your idea so they can set a price.") : null;
  /* La app nueva dice qué falta en su sitio y lleva hasta ahí. */
  const faltaL = () => { const m = soloFecha ? null : P.sabores.length && sabor == null ? "sa" as const : P.rellenos.length && relleno == null ? "re" as const : !idea.trim() ? "id" as const : null, k = m ?? (!fecha || !hora ? "cu" as const : null); if (!k) return false;
    setMal(k); setAviso({ sa: E2("Escoge el sabor", "Pick the flavor"), re: E2("Escoge el relleno", "Pick the filling"), id: E2("Cuenta tu idea para que te pongan precio", "Tell them your idea so they can set a price"), cu: E2("Escoge el día y la hora", "Pick the day and time") }[k]);
    document.getElementById(`p-${k}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }); return true; };
  const mandar = async () => {
    if (enCurso.current || (limpio && faltaL())) return;
    const m = falta() ?? (!fecha || !hora ? E2("Elige el día y la hora.", "Pick the day and time.") : null), a = alergiaValida(al);
    if (m) return setAviso(m);
    if (!a.ok) return setAviso(tx(a.msg, es));
    if (!sesion) return irEntrar();
    enCurso.current = true; setOcupado(true);
    const r = await conRed(async (): Promise<Awaited<ReturnType<typeof pedir>>> => { if (!soloFecha) return pedir({ pastel: P.id, clave: clave.current, porciones: por, sabor, relleno, idea, fotos, alergia: al.alergenos.length || al.nota.trim() ? al : undefined, modo, fecha, hora }, v?.id ?? null);
      const x = await cambiarFecha(v!.id, fecha, hora); return x.ok ? { ok: true, id: v!.id } : x; }, { repetible: true });
    enCurso.current = false;
    if (esFallo(r)) { setOcupado(false); return setAviso(tx(r.msg, es)); }
    if (r.ok) { router.replace(`/pastel/p/${r.id}`); refrescar(router); return; }
    setOcupado(false);
    if (r.entrar || r.perfil) return irEntrar();
    setAviso(tx(r.msg, es));
    if (r.fecha) { setHora(""); if (r.lleno) setFecha(""); refrescar(router); } else if (r.cambio && v) { router.replace(`/pastel/p/${v.id}`); refrescar(router); }
  };

  const del = dias.find((d) => d.fecha === fecha), DOW = es ? ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"] : ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const horaT = (x: string) => (dlv ? franjaTexto(x) : horaPared(x));
  const opc = E2("OPCIONAL", "OPTIONAL");
  const chips = (L: { es: string; en: string }[], on: number | null, set: (i: number) => void) => <div className="flex flex-wrap gap-2">{L.map((x, i) => <Chip key={x.es} variant={i === on ? "selected" : "filter"} onClick={() => set(i)}>{tx(x, es)}</Chip>)}</div>;
  const marcar = (k: (typeof NUEVE)[number]) => setAl((a) => ({ ...a, alergenos: a.alergenos.includes(k) ? a.alergenos.filter((x) => x !== k) : NUEVE.filter((x) => x === k || a.alergenos.includes(x)) }));
  const av = alergiaValida(al);
  const cuando = (
    <div className={caja}>
      {h.entrega && h.dias.pickup.length && !soloFecha ? <div className="mb-3.5"><Modos modes={([["pickup", E2("Recoger", "Pickup"), "bag"], ["delivery", E2("A domicilio", "Delivery"), "truck"]] as const).map(([k, l, icon]) => ({ k, l, icon, on: modo === k, onClick: () => { setModo(k); setFecha(""); setHora(""); } }))} /></div> : null}
      <div className="text-[14px] font-bold">{E2("¿Para cuándo?", "For when?")}</div>
      {dias.length ? <>
        <div className="mt-2.5 grid min-w-0"><DateStrip days={dias.map((d) => ({ id: d.fecha, num: String(Number(d.fecha.slice(8))), dow: d.lleno ? E2("LLENO", "FULL") : DOW[new Date(`${d.fecha}T12:00:00Z`).getUTCDay()], off: d.lleno || !d.horas.length }))} selected={fecha} onSelect={(f: string) => { if (dias.find((d) => d.fecha === f && !d.lleno && d.horas.length)) { setFecha(f); setHora(""); } }} /></div>
        {fecha ? <div className="mt-3 text-[13.5px] font-bold">{mayus(tx(diaLargo(fecha), es))}</div> : null}
        {del ? <div className="mt-2 grid"><TimeSlots slots={del.horas.map((x) => ({ t: horaT(x), taken: false }))} selected={hora ? horaT(hora) : ""} onSelect={(t: string) => { const x = del.horas.find((y) => horaT(y) === t); if (x) setHora(x); }} /></div> : null}
      </> : <p className="m-0 mt-2 text-[13px] font-medium leading-[1.5] text-ink/65">{E2("No hay días para pedir ahora.", "There are no days to order right now.")}</p>}
    </div>);
  const izq = soloFecha ? cuando : (
    <>
      <div className={`${caja} flex flex-col gap-4`}>
        <div className="flex items-center justify-between gap-4"><div><div className="text-[14px] font-bold">{E2("Porciones", "Servings")}</div><div className="mt-0.5 text-[12px] font-medium text-ink/60">{E2(`De ${P.min} a ${P.max}`, `${P.min} to ${P.max}`)}</div></div>
          <QtyStepper value={por} onDec={() => setPor((n) => Math.max(P.min, n - 1))} onInc={() => setPor((n) => Math.min(P.max, n + 1))} decLabel={E2("Menos porciones", "Fewer servings")} incLabel={E2("Más porciones", "More servings")} /></div>
        {P.sabores.length ? <Campo t={E2("Sabor", "Flavor")}>{chips(P.sabores, sabor, setSabor)}</Campo> : null}
        {P.rellenos.length ? <Campo t={E2("Relleno", "Filling")}>{chips(P.rellenos, relleno, setRelleno)}</Campo> : null}
      </div>
      <div className={`${caja} flex flex-col gap-4`}>
        <Campo t={E2("Cuenta tu idea", "Tell us your idea")} r={`${idea.length}/300`}><textarea rows={3} value={idea} maxLength={300} onChange={(e) => setIdea(e.target.value)} aria-label={E2("Cuenta tu idea", "Tell us your idea")} className="w-full resize-none rounded-[14px] border border-ink/[.12] bg-white px-3.5 py-3 text-[13.5px] font-medium leading-[1.5] text-ink outline-none focus:border-action" /></Campo>
        <Campo t={E2("Fotos de ejemplo", "Example photos")} r={`${opc} · ${fotos.length}/3`}>
          <input ref={input} type="file" accept="image/*" className="hidden" aria-label={E2("Agregar foto", "Add photo")} onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="flex gap-3 pt-1">{fotos.map((f) => <Miniatura key={f} src={urlFotoPrivada(f)} quitar={E2("Quitar la foto", "Remove the photo")} onQuitar={() => setFotos((L) => L.filter((x) => x !== f))} />)}
            {fotos.length < 3 ? <button type="button" disabled={subiendo} onClick={() => (sesion ? input.current?.click() : irEntrar())} className="grid size-[76px] flex-none place-items-center rounded-[14px] border border-dashed border-ink/30" aria-label={subiendo ? E2("Subiendo…", "Uploading…") : E2("Agregar foto", "Add photo")}>{subiendo ? <span className="font-mono text-[11px] font-bold text-ink/60">…</span> : <Icon name="plus" size={20} />}</button> : null}</div>
        </Campo>
        {h.alergias ? <Campo t={E2("Alergias", "Allergies")} r={opc}>
          <div className="flex flex-wrap gap-2">{(otra ? NUEVE : DE_FRENTE).map((k) => <Chip key={k} variant={al.alergenos.includes(k) ? "selected" : "filter"} onClick={() => marcar(k)}>{tx(NOMBRES[k].n, es)}</Chip>)}
            {otra ? null : <Chip variant="filter" onClick={() => setOtra(true)}>{E2("Otra", "Other")}</Chip>}</div>
          {otra ? <textarea rows={2} value={al.nota} autoComplete="off" onChange={(e) => setAl({ ...al, nota: e.target.value.slice(0, NOTA_ALERGIA_MAX) })} placeholder={E2("Otra alergia o un detalle para la cocina", "Another allergy or a detail for the kitchen")} aria-label={E2("Nota de alergia para la cocina", "Allergy note for the kitchen")}
            className={`mt-2.5 block w-full resize-none rounded-[14px] border bg-white px-3.5 py-3 text-[13.5px] font-medium leading-[1.45] text-ink outline-none focus:border-action ${av.ok ? "border-ink/[.12]" : "border-danger/40"}`} /> : null}
          {otra && !av.ok ? <div role="alert" className="mt-2 text-[12.5px] font-semibold leading-[1.45] text-danger">{tx(av.msg, es)}</div> : null}
        </Campo> : null}
      </div>
      {h.alergias ? null : <AlergiaPedido es={es} negocio={h.negocio.nombre} atiende={false} valor={al} onCambio={setAl} />}
      {cuando}
    </>);
  const nombre = tx(P.nombre, es), desde = E2(`Desde ${usd(P.desde)}`, `From ${usd(P.desde)}`), at = alergiaTexto({ alergenos: al.alergenos, alergiaNota: al.nota || null }, es);
  const resumen: [string, string][] = [[E2("Porciones", "Servings"), String(por)], ...(sabor != null && P.sabores[sabor] ? [[E2("Sabor", "Flavor"), tx(P.sabores[sabor], es)] as [string, string]] : []), ...(relleno != null && P.rellenos[relleno] ? [[E2("Relleno", "Filling"), tx(P.rellenos[relleno], es)] as [string, string]] : []),
    ...(at ? [[E2("Alergias", "Allergies"), at] as [string, string]] : []), ...(fecha && hora ? [[E2("Para", "For"), `${mayus(tx(diaLargo(fecha), es))}, ${horaT(hora)}`] as [string, string]] : [])];
  const foto = P.fotos[0] ?? null;
  const der = desk ? (
    <div className={caja}>{foto ? <Foto src={foto} w={480} className="h-[190px] rounded-[14px]" /> : null}<div className={`${foto ? "mt-3.5" : ""} flex items-baseline justify-between gap-3`}><span className="font-display text-[18px] font-extrabold tracking-[-0.03em]">{nombre}</span><span className="flex-none text-[13.5px] font-bold">{soloFecha && v?.precio ? usd(v.precio.cents) : desde}</span></div>
      <div className="mt-2.5">{resumen.map(([a, b]) => <Dato key={a} a={a} b={b} />)}</div></div>) : null;
  if (limpio) return <PedirLimpio h={h} es={es} soloFecha={!!soloFecha} volver={volver} mal={mal} lista={lista.length ? lista : [{ id: P.id, nombre: P.nombre, desde: P.desde, foto: P.fotos[0] ?? null }]} escoge={(x) => { if (x !== P.id) router.replace(`?p=${x}`, { scroll: false }); }} donde={donde ?? { dir: null, envio: null }} por={por} porciones={(d) => setPor((n) => Math.min(P.max, Math.max(P.min, n + d)))}
    sabor={sabor} setSabor={setSabor} relleno={relleno} setRelleno={setRelleno} idea={idea} setIdea={setIdea} fotos={fotos} quitarFoto={(f) => setFotos((L) => L.filter((x) => x !== f))} subir={(f) => void subir(f)} agregarFoto={() => (sesion ? input.current?.click() : irEntrar())} input={input} subiendo={subiendo}
    al={al} setAl={setAl} marcar={marcar} otra={otra} ponOtra={() => setOtra(true)} frente={["mani", "nueces", "leche", "huevo"]} modo={modo} hayModos={!!(h.entrega && h.dias.pickup.length && !soloFecha)} setModo={(k) => { setModo(k); setFecha(""); setHora(""); }} dias={dias} fecha={fecha} setFecha={(f) => { setFecha(f); setHora(""); }} horas={(del?.horas ?? []).map((x) => ({ id: x, t: horaT(x) }))} hora={hora} setHora={setHora}
    ocupado={ocupado} aviso={aviso} mandar={() => void mandar()} />;
  const plazo = E2(P.lead === 1 ? "PIDE CON 1 DÍA" : `PIDE CON ${P.lead} DÍAS`, P.lead === 1 ? "ORDER 1 DAY AHEAD" : `ORDER ${P.lead} DAYS AHEAD`);
  return (
    <>
      <Marco es={es} pantalla="PASTEL-PEDIR" titulo={nombre} sub={soloFecha ? E2("ESE DÍA SE LLENÓ · TU PRECIO SIGUE IGUAL", "THAT DAY FILLED UP · YOUR PRICE STAYS THE SAME") : `${desde.toUpperCase()} · ${plazo}`} volver={volver} atras={v ? E2("Tu pedido de precio", "Your price request") : h.negocio.nombre} izq={izq} der={der}
        barra={<div className="grid gap-2"><Button variant="action" block disabled={ocupado || subiendo || !dias.length} onClick={() => void mandar()}>{ocupado ? E2("Enviando…", "Sending…") : soloFecha ? E2("Guardar la fecha", "Save the date") : E2("Pedir precio", "Ask for a price")}</Button>
          {soloFecha ? null : <div className="text-center text-[12px] font-medium text-ink/65">{E2(`Pedir es gratis. Si no responde en ${h.responderH === 1 ? "1 hora" : `${h.responderH} horas`}, se cierra solo.`, `Asking is free. If they don’t reply in ${h.responderH === 1 ? "1 hour" : `${h.responderH} hours`}, it closes on its own.`)}</div>}</div>} />
      {aviso ? <Aviso msg={aviso} /> : null}
    </>);
}
