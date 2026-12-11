import type { Metadata } from "next";
import { dispositivo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { tramosParaLlamarDesdeLink } from "@/lib/llamada";
import { conexionFallo, conexionLink, conexionPasa, ESPERA_CONEXION } from "@/lib/link-ip";
import { mirarLink, verLink } from "@/lib/reparto-envios";
import { segundaEtapaAbierta } from "@/lib/reparto-etapa";
import { EnvioLink } from "./EnvioLink";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "To'Latino", robots: { index: false, follow: false }, referrer: "no-referrer" };

/* 9w-11 · /envio/{token}: el link de la otra persona (plan repartidor-envios-mandao.md §5.3; diseño R-002 Envio-Link.dc.html). SIN SESIÓN: no pide cuenta ni
   lee la de nadie (guardián linkSinSesion). El token se ata al primer dispositivo que lo abre (cookie tl_dev); otro teléfono, un link vencido o uno
   revocado dan el MISMO «Este link ya no abre» (no dice por qué). Sirve para un Mandao y para el cliente de un Envío de negocio.
   9w-12c · El GET de la página NO ata el link (una vista previa de WhatsApp, iMessage o Telegram también hace GET y lo gastaría): solo se enseña si ya es de
   este dispositivo (mirarLink «suyo»); si está libre, lo abre el navegador de la persona al verse la página (EnvioLink › lkAbrir). Guardián
   linkVistaPreviaNoAta.
   9w-12j3 · Una conexión con los intentos fallidos de la hora llenos no mira el link (y lo dice: «espera»); un link que no abre suma un intento fallido a
   su conexión (lib/link-ip.ts; guardián linkTopePorConexion). Mirar no suma una acción: abrir, confirmar y llamar sí. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, lang, disp] = await Promise.all([params, idioma(), dispositivo(false)]);
  // 9dd-5 · Envíos y Mandao son de la segunda etapa: con la etapa 1 ningún link abre (sale el mismo «Este link ya no abre»), ni uno viejo de pruebas.
  if (!(await segundaEtapaAbierta())) return <EnvioLink es={lang === "es"} token={token} v={null} porAbrir={false} llamarEn={[]} espera={null} />;
  const ip = await conexionLink(), espera = (await conexionPasa(ip, false)) === "fallos";
  const m = espera ? "no" : await mirarLink(token, disp);
  if (!espera && m === "no") await conexionFallo(ip);
  const r = m === "suyo" && disp ? await verLink(token, disp) : null;
  // «Llamar» solo donde el servidor lo deja (el link de «Compartir» no llama): lo decide tramosParaLlamarDesdeLink, después de abrir el link (link_abrir).
  const llamarEn = r?.ok && disp ? await tramosParaLlamarDesdeLink(token, disp) : [];
  return <EnvioLink es={lang === "es"} token={token} v={r?.ok ? r.envio : null} porAbrir={m === "libre"} llamarEn={llamarEn} espera={espera ? ESPERA_CONEXION.fallos : null} />;
}
