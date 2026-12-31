"use client";
/* USR-VEHICULOS · Mis vehículos (mandato D de Auto, D-2). Comparado (regla 4): el garaje de Carfax Car Care (una tarjeta por carro con su millaje y
   sus retiros, el millaje al día con un toque) y Openbay / YourMechanic (cada carro abre su historial). Compuesto con los bloques de Mi cuenta (Marco)
   y la MISMA hoja y el MISMO formulario de «Tu vehículo» de la ficha del taller (HojaVeh y FormVehiculo de n/[id]/Oficios.tsx). */
import { verAviso } from "@/lib/ver-aviso";
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import * as UI from "@tolatino/ui";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import type { Vehiculo } from "@/lib/vehiculos";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../Marco";
import { FormVehiculo, HojaVeh, SZ, campoDelError, datosDe, faltaVeh, formDe, formListo, formVacio, vehName, type ErrVeh, type FormVeh } from "../../n/[id]/Oficios";
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { useLimpio } from "../limpio/Interruptor";
import { Historial } from "./[id]/Historial";
import { vehElegir, vehGuardar, vehMillaje, vehQuitar } from "./acciones";
import { enteroDe, leerEntero, malEscrito, tecleo } from "@/lib/dinero-comun";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<"Button", ComponentType<any>>;
/* Placa y VIN enmascarados: solo los últimos 4 (regla 13). */
export const mascara = (s: string | null) => (!s ? "" : `••${s.slice(s.length > 5 ? -4 : -2)}`);
export const metaVeh = (v: Vehiculo, es: boolean) => [SZ(es)[v.size] ?? "", v.mileage != null ? `${v.mileage.toLocaleString("en-US")} mi` : "", v.tire ? `${es ? "gomas" : "tires"} ${v.tire}` : "",
  v.placa ? `${es ? "placa" : "plate"} ${mascara(v.placa)}` : "", v.vin ? `VIN ${mascara(v.vin)}` : ""].filter(Boolean).join(" · ").toUpperCase();

export function Vehiculos({ es, yo, vehs, retiros, det, dib }: { det?: Omit<ComponentProps<typeof Historial>, "es" | "yo"> | null /* dibujo nuevo: el que se está viendo, con lo suyo */; dib?: ReactNode; es: boolean; yo: Yo; vehs: Vehiculo[]; retiros: Record<string, number> }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ui = useCuentaUi(), [ocupado, start] = useTransition(), limpio = useLimpio();
  const [hoja, setHoja] = useState<null | { k: "veh"; id: string | null } | { k: "mi"; v: Vehiculo }>(null);
  const [f, setF] = useState<FormVeh>(formVacio()), [mi, setMi] = useState("");
  const [err, setErr] = useState(""), [errC, setErrC] = useState<ErrVeh>({});
  const abrirVeh = (v: Vehiculo | null) => { setF(v ? formDe(v) : formVacio()); setErr(""); setErrC({}); setHoja({ k: "veh", id: v?.id ?? null }); };
  const abrirMi = (v: Vehiculo) => { setMi(""); setErr(""); setHoja({ k: "mi", v }); };
  const cerrar = () => setHoja(null);
  const guardar = () => {
    if (hoja?.k !== "veh" || !formListo(f) || ocupado) return;
    start(async () => {
      const r = await vehGuardar(hoja.id, datosDe(f, true)).catch(() => null);
      if (r?.ok) { cerrar(); ui.toast(hoja.id ? E2("Vehículo guardado.", "Vehicle saved.") : E2("Vehículo agregado.", "Vehicle added.")); refrescar(router); return; }
      const m = r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo guardar. Revisa tu conexión.", "Could not save. Check your connection.");
      const campo = r && !r.ok ? campoDelError(r.msg.es, true) : null;
      if (campo) setErrC({ [campo]: m }); else setErr(m);
    });
  };
  const guardarMi = () => {
    if (hoja?.k !== "mi" || !leerEntero(mi).ok || ocupado) return;
    start(async () => {
      const r = await vehMillaje(hoja.v.id, enteroDe(mi)).catch(() => null);
      if (r?.ok) { cerrar(); ui.toast(E2("Millaje al día.", "Mileage updated.")); refrescar(router); } else setErr(E2("Revisa el millaje.", "Check the mileage."));
    });
  };
  const usar = (v: Vehiculo) => start(async () => { const r = await vehElegir(v.id).catch(() => null); if (r?.ok) { ui.toast(E2("Ahora es tu vehículo principal.", "Now your main vehicle.")); refrescar(router); } else ui.toast(r ? E2("No se pudo. Recarga la página.", "Could not do it. Reload the page.") : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); });
  const quitar = (v: Vehiculo) => ui.setHoja({ title: E2(`¿Quitar el ${vehName(v, true)}?`, `Remove the ${vehName(v, false)}?`),
    sub: E2("Deja de salir al reservar y se apagan sus recordatorios. Las citas que ya tuviste no cambian.", "It no longer shows when you book and its reminders turn off. Your past visits do not change."), yes: E2("Quitar", "Remove"), peligro: true,
    onYes: () => start(async () => { const r = await vehQuitar(v.id).catch(() => null); if (r?.ok) { ui.toast(E2("Vehículo quitado.", "Vehicle removed.")); refrescar(router); } else ui.toast(E2("No se pudo quitar. Recarga la página.", "Could not remove it. Reload the page.")); }) });
  const blocks: (Bloque | false)[] = [
    vehs.length ? { type: "rows", rows: vehs.map((v) => ({
      key: v.id, ic: "car", al: "flex-start" as const, t: vehName(v, es), chev: true, on: () => router.push(`/cuenta/vehiculos/${v.id}`),
      tag: v.def ? [E2("PRINCIPAL", "MAIN"), "action"] as [string, string] : null, s: metaVeh(v, es),
      x: retiros[v.id] ? E2(`${retiros[v.id]} ${retiros[v.id] === 1 ? "retiro" : "retiros"} para tu modelo y año. Toca para ver qué hacer.`, `${retiros[v.id]} ${retiros[v.id] === 1 ? "recall" : "recalls"} for your model and year. Tap to see what to do.`) : undefined,
      acts: [[E2("Millaje", "Mileage"), "secondary", () => abrirMi(v)], [E2("Editar", "Edit"), "secondary", () => abrirVeh(v)],
        ...(v.def ? [] : [[E2("Usar este", "Use this one"), "secondary", () => usar(v)] as [string, string, () => void]]), [E2("Quitar", "Remove"), "secondary", () => quitar(v)]] as [string, string, () => void][],
    })) } : { type: "empty", ic: "car", t: E2("Sin vehículos", "No vehicles"), s: E2("Agrégalo una vez y cada taller sabe qué carro es, con su millaje y su historial.", "Add it once and every shop knows which car it is, with its mileage and history."), cta: E2("Agregar vehículo", "Add vehicle"), onCta: () => abrirVeh(null) },
    { type: "note", tone: "info", ic: "lock", s: E2("Tus vehículos y su historial son tuyos: el taller solo ve el vehículo de su cita.", "Your vehicles and their history are yours: a shop only sees the vehicle on its own booking.") },
    vehs.length > 0 && { type: "acts", btns: [[E2("Agregar vehículo", "Add vehicle"), "primary", "plus", () => abrirVeh(null)]], cols: "minmax(0,260px)" },
  ];
  if (limpio) {
    const agregar = { ic: "plus", l: E2("Agregar", "Add"), aria: E2("Agregar vehículo", "Add vehicle"), on: () => abrirVeh(null) }, v = det?.v;
    const rejilla: Bloque = { type: "pieza", el: <div className="cl-autg">{vehs.map((x) => <button key={x.id} type="button" aria-pressed={x.id === v?.id} onClick={() => router.push(`/cuenta/vehiculos?v=${x.id}`, { scroll: false })}><span aria-hidden="true">{dib}</span><b>{vehName(x, es).replace(/^(\d{4}) (.+)$/, "$2 $1")}</b><small>{x.mileage != null ? `${x.mileage.toLocaleString("en-US")} ${E2("millas", "miles")}` : E2("Sin millaje", "No mileage")}</small></button>)}</div> };
    return (<>
      {det && v ? <Historial key={v.id} {...det} es={es} yo={yo} uiDe={ui} arriba={[rejilla]} act={agregar} mas={[["edit", E2("Editar", "Edit"), () => abrirVeh(v)], ...(v.def ? [] : [["check", E2("Usar primero", "Use first"), () => usar(v)] as [string, string, () => void]]), ["close", E2("Quitar vehículo", "Remove vehicle"), () => quitar(v)]]} />
        : <Marco es={es} code="USR-VEHICULOS" back="/cuenta" t={E2("Mis vehículos", "My vehicles")} s="" act={agregar} blocks={[{ type: "empty", dib, ic: "car", t: E2("Sin vehículos", "No vehicles"), s: E2("Agrégalo una vez y cada taller sabe qué carro es.", "Add it once and every shop knows which car it is."), cta: E2("Agregar vehículo", "Add vehicle"), onCta: () => abrirVeh(null) }]} yo={yo} ui={ui} />}
      {hoja?.k === "veh" ? <Hoja t={hoja.id ? E2("Editar vehículo", "Edit vehicle") : E2("Agregar vehículo", "Add vehicle")} cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar} data-screen-label="Mis vehículos · vehículo" pie={<button type="button" className="lc-gde" disabled={!formListo(f) || ocupado} onClick={guardar}>{ocupado ? E2("Guardando…", "Saving…") : E2("Guardar vehículo", "Save vehicle")}</button>}>
        {err ? <div role="alert" ref={verAviso} className="lf-aviso" data-tono="ro"><p>{err}</p></div> : null}
        <FormVehiculo es={es} f={f} setF={setF} vin errC={errC} setErrC={setErrC} />
        <p className="cl-gris">{E2("Tus vehículos y su historial son tuyos: el taller solo ve el vehículo de su cita.", "Your vehicles and their history are yours: a shop only sees the vehicle on its own booking.")}</p>
        {!formListo(f) ? <p data-te-falta="" className="cl-gris">{faltaVeh(es, f).replace(/ · /g, ", ")}</p> : null}</Hoja> : null}
    </>);
  }
  return (<>
    <Marco es={es} code="USR-VEHICULOS" back="/cuenta" t={E2("Mis vehículos", "My vehicles")} s={E2("SU MILLAJE, SU HISTORIAL Y SUS RETIROS", "MILEAGE, HISTORY AND RECALLS")}
      act={{ ic: "plus", l: E2("Agregar", "Add"), on: () => abrirVeh(null) }} blocks={blocks} yo={yo} ui={ui} />
    {hoja?.k === "veh" && <HojaVeh etiqueta="Mis vehículos · vehículo" titulo={hoja.id ? E2("Editar vehículo", "Edit vehicle") : E2("Agregar vehículo", "Add vehicle")}
      sub={E2("Los talleres lo usan para el precio, el estimado y la garantía.", "Shops use it for the price, the estimate and the warranty.")} cerrar={cerrar} cerrarL={E2("Cerrar", "Close")}
      pie={<>{!formListo(f) && <div data-te-falta="" className="mb-2 text-center text-[12px] font-bold text-pro-ink">{faltaVeh(es, f)}</div>}<div className="flex"><Button block disabled={!formListo(f) || ocupado} onClick={guardar}>{ocupado ? E2("Guardando…", "Saving…") : E2("Guardar vehículo", "Save vehicle")}</Button></div></>}>
      {err && <div role="alert" ref={verAviso} className="rounded-[12px] bg-danger/[.08] px-3 py-2.5 text-[12.5px] font-semibold text-danger">{err}</div>}
      <FormVehiculo es={es} f={f} setF={setF} vin errC={errC} setErrC={setErrC} />
    </HojaVeh>}
    {hoja?.k === "mi" && <HojaVeh etiqueta="Mis vehículos · millaje" titulo={E2("Millaje de hoy", "Today's mileage")} sub={vehName(hoja.v, es)} cerrar={cerrar} cerrarL={E2("Cerrar", "Close")}
      pie={<div className="flex"><Button block disabled={!leerEntero(mi).ok || ocupado} onClick={guardarMi}>{ocupado ? E2("Guardando…", "Saving…") : E2("Guardar millaje", "Save mileage")}</Button></div>}>
      {err && <div role="alert" ref={verAviso} className="rounded-[12px] bg-danger/[.08] px-3 py-2.5 text-[12.5px] font-semibold text-danger">{err}</div>}
      <div><label htmlFor="veh-mi" className="font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60">{E2("MILLAS EN EL TABLERO", "MILES ON THE DASH")}</label>
        <input id="veh-mi" autoFocus inputMode="numeric" value={mi} onChange={(e) => { setMi(tecleo(e.target.value)); setErr(""); }} placeholder={hoja.v.mileage != null ? String(hoja.v.mileage) : E2("Ej.: 84200", "E.g. 84200")}
          className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" />{malEscrito(E2, mi, leerEntero) ? <div role="alert" className="mt-1.5 text-[12px] font-semibold text-danger">{malEscrito(E2, mi, leerEntero)}</div> : null}</div>
      <div className="text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Con el millaje al día, tus recordatorios llegan a tiempo (lo que llegue primero: la fecha o las millas).", "With your mileage up to date, reminders arrive on time (whichever comes first: the date or the miles).")}</div>
    </HojaVeh>}
  </>);
}
