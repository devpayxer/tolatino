"use client";
/* APP-NEG-HOGAR-EMERGENCIA (diseño neg-hogar-mas.js › emForm): tu casa, qué pasa (elige uno), con cuántos Pro pueden ir y el rango de sus
   salidas (o, si no llega ninguno, a quién llamar), cómo entrar si no estás, fotos opcionales (hasta 3), cómo funciona y la línea del 911, que nunca
   se suaviza. Una emergencia es ahora (H-1b: se quitó «en las próximas 3 horas»). Hoy no se cobra nada. Compuesto con el sistema de diseño. */
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { Casa, OficiosPublico } from "@/lib/oficios-publico";
import { HojaCasa, PreguntasServicio, useOficio } from "../n/[id]/Oficios";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import type { ParaLlamar, PideEm } from "@/lib/solicitudes";
import { pedirEmergencia } from "./acciones";
import { PrecioCambio, rangoSalida } from "./PrecioCambio";
import type { PrecioCambio as Precio } from "@/lib/urgencia-ronda";
import { BarraLlamar, LlamaDirecto } from "./LlamaDirecto";
import { uuid } from "@/lib/uuid";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { CASA_SIN_PUNTO } from "@/lib/zona-texto";
import { fotoFondo } from "@tolatino/ui";
import type { DatosUrgencia } from "./limpio/Vista";

type N = "Icon" | "Button" | "Chip";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip } = UI as unknown as Record<N, ComponentType<any>>;
// La vista del dibujo aprobado (cliente.limpio): se pide solo con el interruptor encendido.
const UrgenciaLimpia = dynamic(() => import("./limpio/Vista").then((m) => m.UrgenciaLimpia), { loading: () => null });
const PreguntasPd = dynamic(() => import("../limpio/Pedir").then((m) => m.PreguntasPd), { loading: () => null });
const HojaCasaL = dynamic(() => import("../n/[id]/limpio/ServOficios").then((m) => m.HojaCasaL), { loading: () => null });
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
export type OpcionEm = { ek: string; t: { es: string; en: string }; n: number; lo: number; hi: number; llamar: ParaLlamar[]; pide: PideEm };

export function Emergencia({ opciones, casa: casa0, es, yo, desde, ek0, linea911, op, dibujos = null, abierta = null }: { abierta?: DatosUrgencia["abierta"]; opciones: OpcionEm[]; casa: Casa | null; es: boolean; yo: boolean; desde: string | null; ek0: string | null; linea911: { es: string; en: string }; op: OficiosPublico | null; dibujos?: Record<string, ReactNode> | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  // Tu casa: con la hoja «Tu casa» del negocio de donde vienes (la misma de la ficha); al guardarla se recalculan los que llegan.
  const v = useOficio(op, es, yo), casa = v ? v.casa : casa0;
  const casaId = casa?.id ?? null, primera = useRef(casaId);
  useEffect(() => { if (casaId !== primera.current) { primera.current = casaId; refrescar(router); } }, [casaId, router]);
  const [ek, setEk] = useState<string | null>(ek0), [nota, setNota] = useState(""), [acceso, setAcceso] = useState("");
  const [fotos, setFotos] = useState<{ id: string; url: string }[]>([]), [subiendo, setSubiendo] = useState(false), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false), [tope, setTope] = useState<ParaLlamar[]>([]);
  // La salida subió desde que la vio: el rango de ahora, hasta que diga que sí o que no. Es de ese tipo y de esa casa.
  const [cambio, setCambio] = useState<Precio | null>(null);
  useEffect(() => setCambio(null), [ek, casaId]);
  const fileRef = useRef<HTMLInputElement>(null), clave = useRef(uuid());
  // Las respuestas son de ese tipo de urgencia: al cambiar de tipo no se arrastran.
  const [resps, setResps] = useState<Record<string, string[]>>({});
  const o = opciones.find((x) => x.ek === ek) ?? null, nadie = !!casa && !!o && !o.n;
  const sinNadie = casa?.zona === "sin_punto_destino" ? (es ? CASA_SIN_PUNTO.es : CASA_SIN_PUNTO.en) : E2("Ningún negocio Pro 24/7 llega ahora a tu casa para esto.", "No Pro 24/7 business can reach your home for this right now.");
  const miss = [!ek ? E2("Elige qué pasa", "Pick what is going on") : null, !casa ? E2("Agrega tu casa", "Add your home") : null,
    nadie ? sinNadie : null].filter(Boolean) as string[];
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
  const subir = async (file: File | undefined) => {
    if (!file || fotos.length >= 3) return;
    if (!yo) return entrar();
    setSubiendo(true); const r = await subirFoto(fotoDe("request", file), "privado"); setSubiendo(false);
    if (r.ok && r.id && r.url) setFotos((L) => [...L, { id: r.id!, url: r.url! }]); else setError(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto.", "Could not upload the photo."));
  };
  const enviar = async (si?: Precio) => {
    if (!yo) return entrar();
    if (miss.length || ocupado || !ek) return;
    setOcupado(true); setError(null); setTope([]);
    const r = await pedirEmergencia({ ek, nota, acceso, fotos: fotos.map((f) => f.id), resp: resps[ek] ?? [], clave: clave.current, visto: si ?? (o?.n ? { lo: o.lo, hi: o.hi } : null) }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." }, llamar: [] }));
    setOcupado(false);
    if (r.ok) router.push(`/pre/${r.numero}`); else if ("precio" in r && r.precio) setCambio(r.precio); else { setCambio(null); setError(es ? r.msg.es : r.msg.en); setTope(r.llamar ?? []); }
  };
  const como = [E2("Se manda a los negocios Pro 24/7 que llegan a tu casa.", "It goes to the Pro 24/7 businesses that reach your home."),
    E2("El primero que acepta, va. Ves su nombre, su precio de salida y cuándo llega.", "The first to accept comes. You see their name, call-out price and arrival time."),
    E2("Hoy no se cobra nada. La salida se paga al terminar; lo demás te lo cotizan antes en la app.", "Nothing is charged now. The call-out is paid when done; anything else is quoted in the app first.")];
  // El rango exacto, con sus centavos: es lo más que puede acabar pagando sin decir que sí otra vez.
  const rango = cambio ? rangoSalida(cambio) : o?.n ? rangoSalida(o) : "";
  const volver = () => volverA(router, desde ? `/n/${desde}?tab=svc` : "/"), irCasa = () => (v ? v.setSheet("casa") : router.push(`/cuenta/direcciones?volver=${encodeURIComponent("/emergencia")}`));
  const noCambio = () => { setCambio(null); refrescar(router); };
  if (dibujos) return <UrgenciaLimpia es={es} auto={false} pantalla="APP-NEG-HOGAR-EMERGENCIA" volver={volver} linea911={es ? linea911.es : linea911.en} dibujos={dibujos} tipos={opciones.map((x) => ({ ek: x.ek, t: es ? x.t.es : x.t.en }))} ek={ek} onEk={(k) => setEk(ek === k ? null : k)}
    rango={rango} n={casa && o ? o.n : 0} nadie={nadie} sinNadie={sinNadie} casa={{ t: casa ? casa.dir : E2("Agrega tu casa", "Add your home"), hay: !!casa, al: irCasa }}
    preguntas={o && (o.pide.preguntas.length > 0 || o.pide.aviso) ? <PreguntasPd es={es} pide={{ ask: {}, ...o.pide }} resp={resps[o.ek] ?? []} setResp={(r) => setResps((x) => ({ ...x, [o.ek]: r }))} seguro={null} setSeguro={() => {}} /> : null}
    nota={nota} onNota={setNota} acceso={acceso} onAcceso={setAcceso} fotos={fotos} subiendo={subiendo} subir={(f) => void subir(f)} quitar={(id) => setFotos((L) => L.filter((z) => z.id !== id))} abierta={abierta} falta={miss} error={error} llamar={nadie ? o!.llamar : []} tope={tope}
    cambio={cambio} onSi={() => void enviar(cambio ?? undefined)} onNo={noCambio} ocupado={ocupado} enviar={() => void enviar()} capas={v ? <HojaCasaL v={v} /> : null} />;
  const barra = cambio ? <PrecioCambio p={cambio} es={es} ocupado={ocupado} onSi={() => void enviar(cambio)} onNo={noCambio} /> : nadie && o?.llamar.length && !tope.length ? <BarraLlamar es={es} t={sinNadie} /> : (
      <div className="flex flex-col gap-2">
        {miss.length > 0 && <div className="text-[12px] font-semibold leading-[1.45] text-ink/60"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{E2("TE FALTA · ", "STILL NEEDED · ")}</span>{miss.join(" · ")}</div>}
        <div className="flex items-center justify-between gap-2"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-open-text">{E2("HOY NO SE COBRA NADA", "NOTHING IS CHARGED NOW")}</span></div>
        <div className="grid"><Button block variant="danger" icon="warning" disabled={miss.length > 0 || ocupado} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : E2("Pedir ayuda ahora", "Get help now")}</Button></div>
      </div>
    );
  return (
    <div data-screen-label="APP-NEG-HOGAR-EMERGENCIA" className="min-h-[100dvh] bg-paper pb-[170px] lg:pb-14">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver", "Back")} onClick={volver} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={16} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{E2("Emergencia en casa", "Home emergency")}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{E2("SE MANDA A LOS PRO 24/7 QUE LLEGAN A TU CASA", "SENT TO THE PRO 24/7 BUSINESSES THAT REACH YOUR HOME")}</div></div>
      </div>
      <div className="mx-auto flex max-w-[620px] flex-col gap-3 px-4 pt-4">
        <div role="note" data-screen-label="Emergencia · 911" className="flex items-start gap-2.5 rounded-[14px] bg-danger/[.06] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="warning" size={16} color="var(--tl-danger)" /></span><span className="text-pretty text-[13px] font-extrabold leading-[1.4] text-danger">{es ? linea911.es : linea911.en}</span></div>
        <div className={`flex flex-col gap-3 p-4 ${caja}`}>
          <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Tu casa", "Your home")}</div>
          <button type="button" onClick={irCasa} className="flex w-full items-center gap-3 rounded-[15px] bg-paper px-3.5 py-[13px] text-left">
            <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[13px] bg-ink"><Icon name="home" size={20} color="var(--tl-white)" /></span>
            <span className="min-w-0 flex-1"><span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{casa ? E2("TU CASA", "YOUR HOME") : E2("OBLIGATORIO", "REQUIRED")}</span>
              <span className="mt-1 block text-[14.5px] font-bold leading-[1.3]">{casa ? casa.dir : E2("Agrega tu casa", "Add your home")}</span></span>
            <span className="flex-none text-[12.5px] font-bold text-action">{casa ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>
          </button>
        </div>
        <div className={`flex flex-col gap-4 p-4 ${caja}`}>
          <div><div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("¿Qué pasa?", "What is going on?")}</div>
            <div className="mt-1 text-[12px] font-medium text-ink/60">{E2("Elige lo más cercano. Solo reciben tu pedido los que hacen ese trabajo.", "Pick the closest one. Only businesses that do that job get your request.")}</div></div>
          <div><div className={K}>{E2("ELIGE UNO", "PICK ONE")}</div>
            <div className="mt-2 flex flex-wrap gap-2">{opciones.map((x) => <Chip key={x.ek} variant={ek === x.ek ? "selected" : "filter"} onClick={() => setEk(ek === x.ek ? null : x.ek)}>{es ? x.t.es : x.t.en}</Chip>)}</div></div>
          {casa && o && (
            <div data-pieza="alcance" role="status" className="rounded-[14px] bg-paper px-3.5 py-3 text-[13px] font-bold leading-[1.4]">
              {o.n ? <><span className="block">{E2(o.n === 1 ? "Puede ir 1 negocio Pro 24/7" : `Pueden ir ${o.n} negocios Pro 24/7`, `${o.n} Pro 24/7 ${o.n === 1 ? "business" : "businesses"} can come`)}</span>
                <span className="mt-0.5 block text-[12px] font-medium text-ink/60">{`${E2("Salida con recargo: ", "Call-out with surcharge: ")}${rango}`}</span></>
                : <span data-pieza="sin-alcance" className="text-danger">{sinNadie}</span>}
            </div>)}
          {/* Sin ningún Pro que llegue no hay a quién contarle: la lista de «Llama directo» queda enseguida. */}
          {!nadie && <>
          {o && (o.pide.preguntas.length > 0 || o.pide.aviso) && <PreguntasServicio es={es} pide={{ ask: {}, ...o.pide }} resp={resps[o.ek] ?? []} setResp={(r) => setResps((x) => ({ ...x, [o.ek]: r }))} seguro={null} setSeguro={() => {}} />}
          <div>
            <div className="flex justify-between gap-2.5"><span className={K}>{E2("CUÉNTALES · OPCIONAL", "TELL THEM · OPTIONAL")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / 300</span></div>
            <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 300))} rows={2} aria-label={E2("Qué pasa", "What is going on")} placeholder={E2("Ej.: se reventó un tubo en el sótano, ya cerré la llave principal…", "E.g. a pipe burst in the basement, I already shut the main valve…")}
              className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" />
          </div>
          <div><div className={K}>{E2("CÓMO ENTRAR · SI NO ESTÁS", "HOW TO GET IN · IF YOU ARE NOT HOME")}</div>
            <input aria-label={E2("Cómo entrar", "How to get in")} value={acceso} onChange={(e) => setAcceso(e.target.value.slice(0, 80))} placeholder={E2("Ej.: puerta del lado, estoy en casa de la vecina", "E.g. side door, I am at the neighbor’s")}
              className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-[13px] text-[13px] font-medium outline-none" /></div>
          </>}
        </div>
        {nadie && !tope.length && <LlamaDirecto L={o!.llamar} es={es} />}
        <div className={`flex flex-col gap-3 p-4 ${caja}`}>
          <div className="flex items-baseline justify-between gap-2.5"><span className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("Fotos · opcional", "Photos · optional")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{fotos.length} / 3</span></div>
          <div className="text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Si puedes, una foto ayuda a que traigan lo que hace falta.", "If you can, a photo helps them bring what is needed.")}</div>
          <div className="flex flex-wrap gap-2.5">
            {fotos.map((f) => <span key={f.id} className="relative h-[76px] w-[76px] rounded-[13px] bg-photo-bg" style={{ backgroundImage: fotoFondo(f.url, 76), backgroundSize: "cover" }}><button type="button" aria-label={E2("Quitar foto", "Remove photo")} onClick={() => setFotos((L) => L.filter((z) => z.id !== f.id))} className="absolute -right-1.5 -top-1.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-ink"><Icon name="close" size={10} color="var(--tl-white)" strokeWidth={2.6} /></button></span>)}
            {fotos.length < 3 && <button type="button" disabled={subiendo} onClick={() => (yo ? fileRef.current?.click() : entrar())} className="box-border flex h-[76px] w-[76px] flex-col items-center justify-center gap-1 rounded-[13px] border-[1.5px] border-dashed border-ink/[.22] text-ink/60"><Icon name="image" size={18} color="rgba(11,14,18,.6)" /><span className="text-[10.5px] font-bold">{subiendo ? E2("Subiendo…", "Uploading…") : E2("Foto", "Photo")}</span></button>}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
        </div>
        <div className={`p-4 ${caja}`}>
          <div className={K}>{E2("CÓMO FUNCIONA", "HOW IT WORKS")}</div>
          <div className="mt-3 flex flex-col gap-2.5">{como.map((t, i) => <div key={i} className="flex items-start gap-2.5"><span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-full bg-ink font-mono text-[10px] font-bold text-white">{i + 1}</span><span className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{t}</span></div>)}</div>
        </div>
        {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.06] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
        <LlamaDirecto L={tope} es={es} />
        <div className="hidden lg:block">{barra}</div>
      </div>
      {v && <HojaCasa v={v} />}
      <div data-screen-label="Emergencia · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px] lg:hidden">{barra}</div>
    </div>
  );
}
