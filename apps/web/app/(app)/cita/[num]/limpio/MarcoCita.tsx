"use client";
/* El marco de «Tu cita» y de la mesa reservada: el mismo de Mi cuenta (en la computadora, su menú a la izquierda con «Citas y reservas»). La foto del negocio va al lado del estado. */
import { SinFoto } from "@tolatino/ui/limpio-cliente";
import { Foto } from "@tolatino/ui";
import { useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Hoja, Yo } from "../../../cuenta/Marco";
import { MarcoLimpio } from "../../../cuenta/limpio/MarcoLimpio";
import { useSalir } from "../../../cuenta/useSalir";
import "./cita.css";

export function MarcoCita({ es, yo, aviso, titulo, children }: { es: boolean; yo: Yo; aviso: string | null; titulo?: string /* «Tu reserva», «Tu visita»; sin él, «Tu cita» */; children: ReactNode }) {
  const [hoja, setHoja] = useState<Hoja>(null), [dicho, setDicho] = useState<string | null>(null);
  const salir = useSalir(es, { setHoja, toast: (m) => { setDicho(m); setTimeout(() => setDicho(null), 3200); } });
  return <MarcoLimpio es={es} code="USR-CITAS" t={titulo ?? dosIdiomas(es, "Tu cita", "Your booking")} s="" back="/cuenta/citas" yo={yo} ui={{ hoja, setHoja, aviso: aviso ?? dicho }} salir={() => void salir()} blocks={[{ type: "pieza", el: children }]} />;
}
export function CabezaCita({ foto, t, d }: { foto: string | null; t: string; d: string }) {
  return <div className="ci-citc"><span className="ci-foto"><SinFoto s={34} />{foto ? <Foto src={foto} alt="" ancho={84} /> : null}</span><div><h2>{t}</h2>{d ? <p>{d}</p> : null}</div></div>;
}
