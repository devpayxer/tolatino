import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { conversacionCliente } from "@/lib/mensajes";
import { yoMarco } from "../../yo";
import { Chat } from "./Chat";
import { titulo } from "@/lib/titulo";

export const generateMetadata = titulo("Mensajes · To'Latino", "Messages · To'Latino");
export const dynamic = "force-dynamic";

/* USR-CHAT-NEG (diseño chatV): la conversación con un negocio. ?op= el pedido o la reservación de donde vienes; ?srv= el servicio; ?de=msj, la que ya tenía (su lista o un aviso).
   Sin nada, «Escribir»: no dice de qué servicio (compa_hilo_puerta, 1261). */
export default async function Page({ params, searchParams }: { params: Promise<{ negocio: string }>; searchParams: Promise<{ op?: string; srv?: string; de?: string }> }) {
  const [u, lang, { negocio }, sp] = await Promise.all([yo(), idioma(), params, searchParams]);
  const srv = typeof sp.srv === "string" ? sp.srv : null, seguir = sp.de === "msj";
  const volver = `/cuenta/mensajes/${negocio}${sp.op ? `?op=${encodeURIComponent(sp.op)}` : srv ? `?srv=${encodeURIComponent(srv)}` : seguir ? "?de=msj" : ""}`;
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(volver)}`);
  const [c, me] = await Promise.all([conversacionCliente(u.id, negocio, sp.op ?? null, srv, seguir), yoMarco(u, lang === "es")]);
  if (!c) notFound();
  return <Chat c={c} op={sp.op ?? null} srv={srv} seguir={seguir} es={lang === "es"} yo={me} />;
}
