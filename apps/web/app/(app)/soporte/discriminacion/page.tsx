import type { Metadata } from "next";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { horario } from "@/lib/soporte";
import { horarioEquipo } from "@/lib/soporte-comun";
import { lugarReporte } from "@/lib/vivienda-reporte";
import { Discriminacion } from "./Discriminacion";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { DiscriNuevo } from "../limpio/Puerta";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Creo que me discriminaron · To'Latino", robots: { index: false } };

/* 23 dic (Br-2) · «Creo que me discriminaron», desde el pie de cada propiedad (?negocio= y ?item=). Lo que explica y cómo quejarse ante el gobierno se lee sin cuenta; para mandarlo a
   To'Latino hace falta entrar, porque el equipo contesta ahí. */
export default async function Page({ searchParams }: { searchParams: Promise<{ negocio?: string; item?: string }> }) {
  const [sp, lang, u, h] = await Promise.all([searchParams, idioma(), yo().catch(() => null), horario()]);
  const l = sp.negocio ? await lugarReporte(String(sp.negocio), sp.item ? String(sp.item) : null) : null;
  if (await clienteLimpio()) return <DiscriNuevo es={lang === "es"} conSesion={!!u} lugar={l ? { negocio: l.negocio, nombre: l.nombre, item: l.item, propiedad: l.propiedad } : null} horario={{ es: horarioEquipo(h, true), en: horarioEquipo(h, false) }} dib={<DibujoCliente k="k-persona" n={130} />} />;
  return <Discriminacion es={lang === "es"} conSesion={!!u} lugar={l ? { negocio: l.negocio, nombre: l.nombre, item: l.item, propiedad: l.propiedad } : null} horario={{ es: horarioEquipo(h, true), en: horarioEquipo(h, false) }} />;
}
