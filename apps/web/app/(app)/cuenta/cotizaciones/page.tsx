import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { misSolicitudes } from "@/lib/mis-solicitudes";
import { yoMarco } from "../yo";
import { Cotizaciones } from "./Cotizaciones";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";

export const generateMetadata = titulo("Mis cotizaciones · To'Latino", "My quotes · To'Latino");
export const dynamic = "force-dynamic";

/* Mis cotizaciones: lo que pediste a los negocios (pre-estimados, cotizaciones, piezas y urgencias), lo más nuevo primero, con su estado y el
   enlace a su página (/pre/{número}). «Ver más» pide la página siguiente por cursor. */
export default async function Page() {
  const [u, lang] = await Promise.all([yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/cotizaciones")}`);
  const [d, me] = await Promise.all([misSolicitudes(u.id), yoMarco(u, lang === "es")]);
  return <Cotizaciones dib={(await clienteLimpio()) ? <DibujoCliente k="k-recibo" n={112} /> : undefined} d={d} es={lang === "es"} yo={me} />;
}
