import type { Metadata } from "next";
import { idioma } from "@/lib/idioma";
import { conexionFallo, conexionLink, conexionPasa } from "@/lib/link-ip";
import { salaPorLlave } from "@/lib/salud-fila";
import { Sala } from "./Sala";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "To'Latino", robots: { index: false, follow: false }, referrer: "no-referrer" };

/* DO-4 · Doctores · /sala/{código}: la pantalla de la sala de espera. SIN SESIÓN: en la tele no queda la cuenta de nadie. Solo números. Un código que no
   existe (o uno cambiado) cuenta como intento fallido de esa conexión (lib/link-ip.ts), igual que los enlaces de Envíos. */
export default async function Page({ params }: { params: Promise<{ llave: string }> }) {
  const [{ llave }, lang, ip] = await Promise.all([params, idioma(), conexionLink()]);
  const lleno = (await conexionPasa(ip, false)) === "fallos", x = lleno ? null : await salaPorLlave(llave);
  if (!x && !lleno) await conexionFallo(ip);
  return <Sala es={lang === "es"} llave={llave} nombre={x?.nombre ?? null} de0={x?.sala ?? null} />;
}
