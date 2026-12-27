import type { Metadata } from "next";
import { idioma } from "@/lib/idioma";
import { salaPorLlave } from "@/lib/salud-fila";
import { Sala } from "./Sala";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "To'Latino", robots: { index: false, follow: false }, referrer: "no-referrer" };

/* DO-4 · Doctores · /sala/{código}: la pantalla de la sala de espera. SIN SESIÓN: en la tele no queda la cuenta de nadie. Solo números. El código sale al azar
   entre 2 × 10^14; no lleva tope por conexión porque apagaría la tele buena por lo que otros prueben en el wifi de la clínica. Si la base no responde, la
   pantalla arranca «sin señal» y sigue pidiendo: nadie tiene que ir a recargar la tele. */
export default async function Page({ params }: { params: Promise<{ llave: string }> }) {
  const [{ llave }, lang] = await Promise.all([params, idioma()]);
  const x = await salaPorLlave(llave).catch(() => undefined);
  return <Sala es={lang === "es"} llave={llave} de0={x ?? null} como0={x ? "bien" : x === null ? "noabre" : "viejo"} />;
}
