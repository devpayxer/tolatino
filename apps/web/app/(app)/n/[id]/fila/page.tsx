import { notFound } from "next/navigation";
import { MomentoAvisos } from "@/app/_cascara/HojaPermiso";
import { yo } from "@/lib/cuenta";
import { filaPublica } from "@/lib/fila-hoy";
import { idioma } from "@/lib/idioma";
import { titulo } from "@/lib/titulo";
import { Fila } from "./Fila";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Fila de hoy · To'Latino", "Today's list · To'Latino");

/* C-11a · La fila de hoy de un restaurante. Ver no pide cuenta; anotarse sí. El servidor decide si recibe, el lugar y la espera (lib/fila-hoy.ts). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u] = await Promise.all([params, idioma(), yo()]);
  const f = await filaPublica(id, u?.id ?? null);
  if (!f) notFound();
  const es = lang === "es";
  return <><Fila f={f} id={id} es={es} />{f.mia ? <MomentoAvisos es={es} /> : null}</>;
}
