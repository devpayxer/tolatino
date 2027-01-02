import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { ordenBoletos } from "@/lib/boletos";
import { MomentoAvisos } from "@/app/_cascara/HojaPermiso";
import { idioma } from "@/lib/idioma";
import { Orden } from "./Orden";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { cancelaBoletos } from "@/lib/puede-cancelar";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { OrdenNueva } from "../../limpio/PuertaBoletos";
import { zonaDePersona } from "@/lib/zona-servidor";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Tu orden · To'Latino", "Your order · To'Latino", { robots: { index: false } });

/* APP-EVT-ORDEN (prototipo odVals L1399): solo quien compró la ve (se busca por su cuenta; la de otra persona no existe). */
export default async function Page({ params }: { params: Promise<{ num: string }> }) {
  const [{ num }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/eventos/orden/${num}`)}`);
  const o = await ordenBoletos(u.id, decodeURIComponent(num), lang === "es");
  if (!o) notFound();
  // 6e · Cancelado por el organizador, cambió de fecha (y la elección) y sus avisos.
  const cambio = await (await import("@/lib/evt-cambios")).cambioOrden(u.id, o.numero);
  // 8c · El primer boleto: el momento útil para ofrecer los avisos (cambios del evento, recordatorios).
  const Pinta = (await clienteLimpio()) ? OrdenNueva : Orden;
  return <><Pinta yoTz={await zonaDePersona(u.id)} franja={<FranjaSeFue persona={u.id} numero={o.numero} cancela={cancelaBoletos(o)} es={lang === "es"} />} o={o} es={lang === "es"} cambio={cambio} /><MomentoAvisos es={lang === "es"} /></>;
}
