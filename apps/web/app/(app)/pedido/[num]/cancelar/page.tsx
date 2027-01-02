import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { pedidoDe } from "@/lib/pedir";
import { Cancelar } from "./Cancelar";
import { zonasDeOperacion } from "@/lib/zona-servidor";
import Operacion from "../page";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Cancelar pedido · To'Latino", "Cancel order · To'Latino");

/* APP-NEG-PEDIDO-CANCELAR (prototipo, plantilla de Ayuda con el pedido · paso cancelar). Solo quien hizo el pedido. */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, lang, u, limpio] = await Promise.all([params, idioma(), yo(), clienteLimpio()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/pedido/${num}/cancelar`)}`);
  const p = await pedidoDe(u.id, num, lang);
  if (!p) notFound();
  // Con el dibujo nuevo es una hoja: el pedido, detrás.
  return <>{limpio ? <Operacion params={params} /> : null}<Cancelar z={await zonasDeOperacion(num, u.id)} p={p} es={lang === "es"} limpio={limpio} /></>;
}
