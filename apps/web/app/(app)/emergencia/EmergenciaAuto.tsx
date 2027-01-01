"use client";
/* APP-NEG-AUTO-EMERGENCIA: la misma pantalla de emergencias de Hogar, para el carro (auxilio en carretera con despacho). Como Honk y Urgently: primero dónde
   está el carro, luego qué pasa en opciones grandes, el vehículo, el destino solo si es remolque, cuántos pueden ir y el precio de salida ANTES de pedir; como
   AAA, los tipos de auxilio (remolque, ponchadura, sin gasolina, paso de corriente, abrir el carro). La línea del 911 va siempre arriba y nunca se suaviza.
   Una urgencia de Auto es ahora (sin «para cuándo» ni «cómo entrar»). Hoy no se cobra nada. Compuesto con el sistema de diseño. */
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { DirGuardada, EntradaLugar } from "@/lib/lugar-auto";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import type { ParaLlamar } from "@/lib/solicitudes";
import { alcanceEmergencia, llamarDirecto, pedirEmergencia, type AlcanceEm } from "./acciones";
import { PrecioCambio, rangoSalida } from "./PrecioCambio";
import type { PrecioCambio as Precio } from "@/lib/urgencia-ronda";
import { BarraLlamar, LlamaDirecto } from "./LlamaDirecto";
import { LugarCarro } from "../../_dir/LugarCarro";
import { uuid } from "@/lib/uuid";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo } from "@tolatino/ui";
import type { DatosUrgencia } from "./limpio/Vista";

type N = "Icon" | "Button" | "Chip";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip } = UI as unknown as Record<N, ComponentType<any>>;
// La vista del dibujo aprobado (cliente.limpio): se pide solo con el interruptor encendido.
const UrgenciaLimpia = dynamic(() => import("./limpio/Vista").then((m) => m.UrgenciaLimpia), { loading: () => null });
const LugarL = dynamic(() => import("../n/[id]/limpio/LugarL").then((m) => m.LugarL), { loading: () => null });
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
type Bi = { es: string; en: string };

export function EmergenciaAuto({ tipos, es, yo, desde, ek0, linea911, telefono, dirs, vehiculos, dibujos = null, abierta = null }: { abierta?: DatosUrgencia["abierta"]; tipos: { ek: string; t: Bi }[]; es: boolean; yo: boolean; desde: string | null; ek0: string | null; linea911: Bi; telefono: string | null;
  dirs: DirGuardada[]; vehiculos: { id: string; t: string; def: boolean }[]; dibujos?: Record<string, ReactNode> | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [lugar, setLugar] = useState<EntradaLugar | null>(null), [ek, setEk] = useState<string | null>(ek0), [nota, setNota] = useState(""), [dest, setDest] = useState("");
  const [veh, setVeh] = useState<string | null>(vehiculos.find((x) => x.def)?.id ?? vehiculos[0]?.id ?? null);
  const [fotos, setFotos] = useState<{ id: string; url: string }[]>([]), [subiendo, setSubiendo] = useState(false), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const [alcance, setAlcance] = useState<AlcanceEm[] | null>(null), [buscando, setBuscando] = useState(false), [errLugar, setErrLugar] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null), clave = useRef(uuid()), turno = useRef(0);
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);

  // Cuántos llegan depende del punto: al elegir o cambiar el lugar (la referencia no cuenta) se pregunta al servidor, con una espera corta y descartando respuestas viejas.
  const llave = lugar ? JSON.stringify("dir" in lugar ? { d: lugar.dir } : { s: lugar.street, z: lugar.zip, p: lugar.pin ?? null }) : "";
  // La salida subió desde que la vio: el rango de ahora, hasta que diga que sí o que no. Es de ese tipo y de ese lugar; con «Ahora no» se pregunta otra vez cuántos llegan.
  const [cambio, setCambio] = useState<Precio | null>(null), [vez, setVez] = useState(0);
  useEffect(() => setCambio(null), [ek, llave]);
  const lugarRef = useRef(lugar); lugarRef.current = lugar;
  useEffect(() => {
    const mio = ++turno.current;
    setAlcance(null); setErrLugar(null);
    if (!llave || !yo) { setBuscando(false); return; }
    setBuscando(true);
    const t = setTimeout(async () => {
      const r = await alcanceEmergencia(lugarRef.current).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
      if (mio !== turno.current) return;
      setBuscando(false);
      if (r.ok) setAlcance(r.por); else setErrLugar(es ? r.msg.es : r.msg.en);
    }, 400);
    return () => clearTimeout(t);
  }, [llave, yo, es, vez]);

  const o = alcance?.find((x) => x.ek === ek) ?? null, nadie = !!o && !o.n;
  // Ningún Pro llega para lo que eligió: a quién llamar (se pregunta al servidor con el mismo lugar). `tope`: la lista que vino con el «no» al pedir.
  const [llamar, setLlamar] = useState<ParaLlamar[]>([]), [tope, setTope] = useState<ParaLlamar[]>([]);
  useEffect(() => {
    let vivo = true; setLlamar([]); setTope([]);
    if (nadie && ek) void llamarDirecto(ek, lugarRef.current).then((L) => { if (vivo) setLlamar(L); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [nadie, ek, llave]);
  const miss = [!lugar ? E2("Dinos dónde está tu carro", "Tell us where your car is") : null, !ek ? E2("Elige qué pasa", "Pick what is going on") : null,
    lugar && ek && errLugar ? errLugar : null, lugar && ek && !errLugar && buscando ? E2("Buscando quién llega…", "Finding who can reach you…") : null, lugar && ek && nadie ? E2("Ningún negocio Pro 24/7 llega ahora a donde estás.", "No Pro 24/7 business can reach you right now.") : null].filter(Boolean) as string[];
  // El rango exacto, con sus centavos: es lo más que puede acabar pagando sin decir que sí otra vez.
  const rango = cambio ? rangoSalida(cambio) : o?.n ? rangoSalida(o) : "";
  const subir = async (file: File | undefined) => {
    if (!file || fotos.length >= 3) return;
    if (!yo) return entrar();
    setSubiendo(true); const r = await subirFoto(fotoDe("request", file), "privado"); setSubiendo(false);
    if (r.ok && r.id && r.url) setFotos((L) => [...L, { id: r.id!, url: r.url! }]); else setError(r.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto.", "Could not upload the photo."));
  };
  const enviar = async (si?: Precio) => {
    if (!yo) return entrar();
    if (miss.length || ocupado || !ek || !lugar) return;
    setOcupado(true); setError(null); setTope([]);
    const r = await pedirEmergencia({ ek, nota, fotos: fotos.map((f) => f.id), clave: clave.current, lugar, veh, dest: ek === "u:grua" ? dest : null, visto: si ?? (o?.n ? { lo: o.lo, hi: o.hi } : null) }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." }, llamar: [] }));
    setOcupado(false);
    if (r.ok) router.push(`/pre/${r.numero}`); else if ("precio" in r && r.precio) setCambio(r.precio); else { setCambio(null); setError(es ? r.msg.es : r.msg.en); setTope(r.llamar ?? []); }
  };
  const como = [E2("Se manda a los negocios Pro 24/7 que llegan a donde está tu carro.", "It goes to the Pro 24/7 businesses that can reach your car."),
    E2("El primero que acepta, va. Ves su nombre, su precio de salida y cuándo llega.", "The first to accept comes. You see their name, call-out price and arrival time."),
    E2("Hoy no se cobra nada. Le pagas al negocio al terminar, al precio de salida que ves antes de pedir.", "Nothing is charged now. You pay the business when the job is done, at the call-out price you see before requesting.")];
  const volver = () => volverA(router, desde ? `/n/${desde}?tab=svc` : "/"), noCambio = () => { setCambio(null); setVez((x) => x + 1); }, sinNadie = E2("Ningún negocio Pro 24/7 llega ahora a donde estás.", "No Pro 24/7 business can reach you right now.");
  const ayudaLugar = { es: "La ayuda va a donde está tu carro. Elige una dirección tuya o escribe otra.", en: "Help comes to where your car is. Pick one of your addresses or type another." };
  if (dibujos) return <UrgenciaLimpia es={es} auto pantalla="APP-NEG-AUTO-EMERGENCIA" volver={volver} linea911={es ? linea911.es : linea911.en} dibujos={dibujos} tipos={tipos.map((x) => ({ ek: x.ek, t: es ? x.t.es : x.t.en }))} ek={ek} onEk={(k) => setEk(ek === k ? null : k)}
    rango={rango} n={o?.n ?? 0} buscando={!!lugar && !errLugar && (buscando || !o)} errLugar={lugar ? errLugar : null} nadie={nadie} sinNadie={sinNadie} llamarNegocio={llamar.length ? null : telefono}
    lugar={<LugarL es={es} dirs={dirs} valor={lugar} onValor={setLugar} onEntrar={yo ? undefined : entrar} error={errLugar ?? undefined} ayuda={ayudaLugar} titulo={{ es: "¿Dónde está el carro?", en: "Where is the car?" }} />}
    vehiculos={vehiculos} veh={veh} onVeh={setVeh} dest={dest} onDest={ek === "u:grua" ? setDest : undefined} nota={nota} onNota={setNota} fotos={fotos} subiendo={subiendo} subir={(f) => void subir(f)} quitar={(id) => setFotos((L) => L.filter((z) => z.id !== id))}
    abierta={abierta} falta={miss} error={error} llamar={nadie && !errLugar && !buscando ? llamar : []} tope={tope} cambio={cambio} onSi={() => void enviar(cambio ?? undefined)} onNo={noCambio} ocupado={ocupado} enviar={() => void enviar()} />;
  const barra = cambio ? <PrecioCambio p={cambio} es={es} ocupado={ocupado} onSi={() => void enviar(cambio)} onNo={noCambio} /> : nadie && !errLugar && !buscando && llamar.length && !tope.length ? <BarraLlamar es={es} t={E2("Ningún negocio Pro 24/7 llega ahora a donde estás.", "No Pro 24/7 business can reach you right now.")} /> : (
    <div className="flex flex-col gap-2">
      {miss.length > 0 && <div data-pieza="falta" className="text-[12px] font-semibold leading-[1.45] text-ink/60"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{E2("TE FALTA · ", "STILL NEEDED · ")}</span>{miss.join(" · ")}</div>}
      <div className="flex items-center justify-between gap-2"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-open-text">{E2("HOY NO SE COBRA NADA", "NOTHING IS CHARGED NOW")}</span></div>
      <div className="grid"><Button block variant="danger" icon="warning" disabled={miss.length > 0 || ocupado} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : E2("Pedir ayuda ahora", "Get help now")}</Button></div>
    </div>
  );
  return (
    <div data-screen-label="APP-NEG-AUTO-EMERGENCIA" className="min-h-[100dvh] bg-paper pb-[190px] lg:pb-14">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver", "Back")} onClick={volver} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={16} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><h1 className="m-0 font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{E2("Auxilio en carretera", "Roadside help")}</h1>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{E2("SE MANDA A LOS PRO 24/7 QUE LLEGAN A DONDE ESTÁS", "SENT TO THE PRO 24/7 BUSINESSES THAT CAN REACH YOU")}</div></div>
      </div>
      <div className="mx-auto flex max-w-[620px] flex-col gap-3 px-4 pt-4">
        <div role="note" data-screen-label="Emergencia · 911" className="flex items-start gap-2.5 rounded-[14px] bg-danger/[.06] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="warning" size={16} color="var(--tl-danger)" /></span><span className="text-pretty text-[13px] font-extrabold leading-[1.4] text-danger">{es ? linea911.es : linea911.en}</span></div>
        <LugarCarro es={es} dirs={dirs} valor={lugar} onValor={setLugar} onEntrar={yo ? undefined : entrar} error={errLugar ?? undefined} ayuda={ayudaLugar} />
        <div className={`flex flex-col gap-4 p-4 ${caja}`}>
          <div><div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("¿Qué pasa?", "What is going on?")}</div>
            <div className="mt-1 text-[12px] font-medium text-ink/60">{E2("Elige lo más cercano. Solo reciben tu pedido los que hacen ese trabajo.", "Pick the closest one. Only businesses that do that job get your request.")}</div></div>
          <div><div className={K}>{E2("ELIGE UNO", "PICK ONE")}</div>
            <div className="mt-2 flex flex-wrap gap-2">{tipos.map((x) => <Chip key={x.ek} variant={ek === x.ek ? "selected" : "filter"} onClick={() => setEk(ek === x.ek ? null : x.ek)}>{es ? x.t.es : x.t.en}</Chip>)}</div></div>
          {lugar && ek && (
            <div data-pieza="alcance" role="status" className="rounded-[14px] bg-paper px-3.5 py-3 text-[13px] font-bold leading-[1.4]">
              {errLugar ? <span data-pieza="error-alcance" className="text-danger">{errLugar}</span> : buscando || !o ? <span className="text-ink/60">{E2("Buscando quién llega…", "Finding who can reach you…")}</span>
                : o.n ? <><span className="block">{E2(o.n === 1 ? "Puede ir 1 negocio Pro 24/7" : `Pueden ir ${o.n} negocios Pro 24/7`, `${o.n} Pro 24/7 ${o.n === 1 ? "business" : "businesses"} can come`)}</span>
                  <span className="mt-0.5 block font-mono text-[10.5px] font-semibold tracking-[0.04em] text-ink/60">{`${E2("SALIDA ", "CALL-OUT ")}${rango}`}</span></>
                : <span data-pieza="sin-alcance" className="text-danger">{E2("Ningún negocio Pro 24/7 llega ahora a donde estás.", "No Pro 24/7 business can reach you right now.")}</span>}
              {!errLugar && o && !o.n && !llamar.length && telefono && <a href={`tel:${telefono}`} className="mt-1.5 block text-[12.5px] font-bold text-action">{E2("Llamar al negocio", "Call the business")}</a>}
            </div>)}
          {vehiculos.length > 0 && <div><div className={K}>{E2("TU VEHÍCULO", "YOUR VEHICLE")}</div>
            <div className="mt-2 flex flex-wrap gap-2">{vehiculos.map((x) => <Chip key={x.id} variant={veh === x.id ? "selected" : "filter"} onClick={() => setVeh(x.id)}>{x.t}</Chip>)}</div></div>}
          {ek === "u:grua" && <div><div className={K}>{E2("¿A DÓNDE LO LLEVAMOS? · OPCIONAL", "WHERE DO WE TAKE IT? · OPTIONAL")}</div>
            <input aria-label={E2("A dónde lo llevamos", "Where we take it")} value={dest} onChange={(e) => setDest(e.target.value.slice(0, 120))} placeholder={E2("Ej.: Taller Hermanos Peña, calle 9", "E.g. Peña Brothers Auto, 9th St")}
              className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-[13px] text-[13px] font-medium outline-none" /></div>}
          {!nadie && <div>
            <div className="flex justify-between gap-2.5"><span className={K}>{E2("CUÉNTALES · OPCIONAL", "TELL THEM · OPTIONAL")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / 300</span></div>
            <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 300))} rows={2} aria-label={E2("Qué pasa", "What is going on")} placeholder={E2("Ej.: no prende, se quedó en la esquina con las intermitentes puestas…", "E.g. it will not start, it stopped at the corner with the hazards on…")}
              className="mt-2 box-border w-full resize-none rounded-[13px] border border-ink/[.12] px-[13px] py-[11px] text-[13px] font-medium leading-[1.5] outline-none" />
          </div>}
        </div>
        {nadie && !errLugar && !buscando && !tope.length && <LlamaDirecto L={llamar} es={es} />}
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
        {error && <div role="alert" ref={verAviso} data-pieza="error-envio" className="rounded-[14px] bg-danger/[.06] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
        <LlamaDirecto L={tope} es={es} />
        <div className="hidden lg:block">{barra}</div>
      </div>
      <div data-screen-label="Emergencia · barra" className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px] lg:hidden">{barra}</div>
    </div>
  );
}
