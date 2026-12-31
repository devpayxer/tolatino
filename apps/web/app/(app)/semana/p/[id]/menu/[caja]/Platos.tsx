"use client";
/* C-10 (dibujos semana-escoger y semana-choca) · Cambiar los platos de una semana. Comparado (BU): CookUnity y HelloFresh: el mismo menú de apuntarse, con el corte a la vista y «Saltar» al lado. */
import { useState } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { conRed } from "@/lib/con-red";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { miMenu } from "@/lib/semana";
import { Encabezado } from "../../../../../pastel/piezas";
import { Marco } from "../../../../../venta/[enlace]/Marco";
import { Aviso, Button, H2 } from "../../../../../venta/[enlace]/piezas";
import { escogerPlatos, saltarSemana } from "../../../../acciones";
import type { AlergiaEscrita } from "../../../../../n/[id]/pagar/AlergiaPedido";
import { AvisoAlergia, CajaAlergias, Escogidos, fecha, Lleva, momento, Suelto, useHacer } from "../../../../piezas";

export function Platos({ m, es }: { m: NonNullable<Awaited<ReturnType<typeof miMenu>>>; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), desk = useAncho() >= 1024, ruta = `/semana/p/${m.plan}`;
  const { ocupado, aviso, setAviso, hacer, router } = useHacer(es, `${ruta}/menu/${m.id}`);
  const [cuantos, setCuantos] = useState<Record<string, number>>(() => Object.fromEntries(m.platos.filter((p) => p.mio).map((p) => [p.id, p.mio])));
  const [al, setAl] = useState<AlergiaEscrita>({ alergenos: m.alergenos as AlergiaEscrita["alergenos"], nota: m.nota ?? "" });
  const cambio = al.nota.trim() !== (m.nota ?? "") || [...al.alergenos].sort().join() !== [...m.alergenos].sort().join();
  const suma = Object.values(cuantos).reduce((a, n) => a + n, 0), volver = () => router.push(ruta);
  const titulo = E2("Tus platos", "Your meals");
  if (!m.abierta) {
    const b = <Button variant="action" block onClick={volver}>{E2("Ver mi plan", "See my plan")}</Button>;
    return <Marco es={es} pantalla="SEMANA-TARDE" titulo={titulo} sub={m.negocio.nombre} volver={volver} atras={E2("Mi plan", "My plan")}
      izq={<><Encabezado k={E2("YA NO SE PUEDE CAMBIAR", "TOO LATE TO CHANGE")} t={E2(`La semana del ${fecha(m.dia, true)} no está abierta a cambios`, `The week of ${fecha(m.dia, false)} isn’t open for changes`)} s={E2(`El corte es el ${momento(m.corte, true)}.`, `The cutoff is ${momento(m.corte, false)}.`)} />
        <Lleva es={es} t={E2("Lo que llevabas", "What you had")} platos={m.platos.filter((p) => p.mio).map((p) => ({ nombre: p.nombre, foto: p.foto, n: p.mio }))} /></>}
      der={desk ? <div className="grid">{b}</div> : null} barra={desk ? undefined : b} />;
  }
  const guardar = async () => { if (await hacer(() => conRed(() => escogerPlatos(m.id, suma ? cuantos : null, cambio ? al : undefined), { repetible: true }))) router.push(ruta); };
  const saltar = async () => { if (await hacer(() => conRed(() => saltarSemana(m.id), { repetible: true }))) router.push(ruta); };
  // Solo cambió su alergia: se guarda sin escoger, y sigue el menú de la cocina (si choca, le falta escoger).
  const falta = suma !== m.dias && !(suma === 0 && cambio);
  const b = <Button variant="action" block disabled={ocupado || falta} onClick={() => void guardar()}>{ocupado ? E2("Guardando…", "Saving…") : falta ? E2(`Escoge ${m.dias} platos`, `Choose ${m.dias} meals`) : suma ? E2("Guardar mis platos", "Save my meals") : E2("Guardar mi alergia", "Save my allergy")}</Button>;
  const salta = <Suelto off={ocupado} on={() => void saltar()}>{E2("Saltar esta semana", "Skip this week")}</Suelto>;
  const izq = (
    <>
      {m.falta ? <Encabezado k={E2("FALTAN TUS PLATOS", "YOUR MEALS ARE MISSING")} t={E2(`Escoge antes del ${momento(m.corte, true)}`, `Choose before ${momento(m.corte, false)}`)}
        s={m.falta === "alergia" ? E2("El menú de la cocina lleva algo que marcaste como alergia, así que no lo ponemos por ti. Si no escoges, esta semana se salta y no pagas nada.", "The kitchen’s menu has something you marked as an allergy, so we won’t choose it for you. If you don’t choose, this week is skipped and you pay nothing.")
          : E2("La cocina no dejó platos puestos para tu plan. Si no escoges, esta semana se salta y no pagas nada.", "The kitchen didn’t set meals for your plan. If you don’t choose, this week is skipped and you pay nothing.")} /> : null}
      <AvisoAlergia es={es} alergenos={al.alergenos} nota={al.nota.trim()} />
      <div>
        <div className="flex items-baseline justify-between gap-3 px-1"><span className={H2}>{E2(`Semana del ${fecha(m.dia, true)}`, `Week of ${fecha(m.dia, false)}`)}</span><span className="flex-none font-mono text-[11px] font-bold tracking-[0.06em] text-ink/60">{E2(`${suma} DE ${m.dias}`, `${suma} OF ${m.dias}`)}</span></div>
        <Escogidos es={es} desk={desk} platos={m.platos} dias={m.dias} cuantos={cuantos} alergenos={al.alergenos} onCambio={setCuantos} onLleno={() => setAviso(E2(`Ya tienes ${m.dias} platos.`, `You already have ${m.dias} meals.`))} />
      </div>
      <CajaAlergias es={es} negocio={m.negocio.nombre} atiende={m.alergias} al={al} onCambio={setAl} />
    </>);
  return (<>
    <Marco es={es} pantalla="SEMANA-PLATOS" titulo={titulo} sub={E2(`${m.negocio.nombre} · cambias hasta el ${momento(m.corte, true)}`, `${m.negocio.nombre} · change until ${momento(m.corte, false)}`)} volver={volver} atras={E2("Mi plan", "My plan")} izq={izq}
      der={<>{desk ? <Lleva es={es} t={E2("Tu semana", "Your week")} platos={m.platos.filter((p) => cuantos[p.id]).map((p) => ({ nombre: p.nombre, foto: p.foto, n: cuantos[p.id]! }))} /> : null}{salta}</>} barra={b} />
    {aviso ? <Aviso msg={aviso} /> : null}
  </>);
}
