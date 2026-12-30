import { notFound } from "next/navigation";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { cocinasDeSemana } from "@/lib/otro-dia";
import { titulo } from "@/lib/titulo";
import { ubicacion } from "@/lib/ubicacion";
import { Cocinas } from "./limpio/Cocinas";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Comida por semana · To'Latino", "Weekly meals · To'Latino");

/* 30 dic (MC, MG) · Las cocinas de la ciudad con comida por semana: a donde lleva el acceso de la lista de Comida cuando hay más de una. Solo con cliente.limpio. */
export default async function Page() {
  if (!(await clienteLimpio())) notFound();
  const [lang, loc] = await Promise.all([idioma(), yo().then(ubicacion)]), L = await cocinasDeSemana(loc.c.id);
  return <Cocinas L={L} es={lang === "es"} dib={L.length ? null : <DibujoCliente k="k-pedidos" n={112} />} />;
}
