import type { Metadata } from "next";
import { dispositivo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { tramosParaLlamarDesdeLink } from "@/lib/llamada";
import { mirarLink, verLink } from "@/lib/reparto-envios";
import { EnvioLink } from "./EnvioLink";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "To'Latino", robots: { index: false, follow: false }, referrer: "no-referrer" };

/* 9w-11 · /envio/{token}: el link de la otra persona (plan repartidor-envios-mandao.md §5.3; diseño R-002 Envio-Link.dc.html). SIN SESIÓN: no pide cuenta ni
   lee la de nadie (guardián linkSinSesion). El token se ata al primer dispositivo que lo abre (cookie tl_dev); otro teléfono, un link vencido o uno
   revocado dan el MISMO «Este link ya no abre» (no dice por qué). Sirve para un Mandao y para el cliente de un Envío de negocio.
   9w-12c · El GET de la página NO ata el link (una vista previa de WhatsApp, iMessage o Telegram también hace GET y lo gastaría): solo se enseña si ya es de
   este dispositivo (mirarLink «suyo»); si está libre, lo abre el navegador de la persona al verse la página (EnvioLink › lkAbrir). Guardián
   linkVistaPreviaNoAta. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, lang, disp] = await Promise.all([params, idioma(), dispositivo(false)]);
  const m = await mirarLink(token, disp);
  const r = m === "suyo" && disp ? await verLink(token, disp) : null;
  // «Llamar» solo donde el servidor lo deja (el link de «Compartir» no llama): lo decide tramosParaLlamarDesdeLink, después de abrir el link (link_abrir).
  const llamarEn = r?.ok && disp ? await tramosParaLlamarDesdeLink(token, disp) : [];
  return <EnvioLink es={lang === "es"} token={token} v={r?.ok ? r.envio : null} porAbrir={m === "libre"} llamarEn={llamarEn} />;
}
