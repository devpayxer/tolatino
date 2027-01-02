import { notFound, redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { miBoleto } from "@/lib/boletos";
import { Boleto } from "./Boleto";
import { zonaDePersona } from "@/lib/zona-servidor";
import { FranjaSeFue } from "@/app/(app)/FranjaSeFue";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { BoletoNuevo } from "../../../eventos/limpio/PuertaBoletos";

export const generateMetadata = titulo("Tu boleto · To'Latino", "Your ticket · To'Latino", { robots: { index: false } });
export const dynamic = "force-dynamic";

/* USR-BOLETO: el QR grande de un boleto. Solo el de la persona (el de otra no existe para ella). */
export default async function Page({ params, searchParams }: { params: Promise<{ codigo: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ codigo }, lang, u, sp] = await Promise.all([params, idioma(), yo(), searchParams]);
  if (!u) redirect(`/entrar?volver=${encodeURIComponent(`/cuenta/boletos/${codigo}`)}`);
  const b = await miBoleto(u.id, decodeURIComponent(codigo).toUpperCase(), lang === "es");
  if (!b) notFound();
  // 8g · Qué botones de Wallet salen: lo decide el servidor (boleto vivo, sin transferencia pendiente, interruptor y llaves).
  const wallet = await (await import("@/lib/pases/pases")).disponible(u.id, b.b.code).catch(() => ({ apple: false, google: false }));
  const Pinta = (await clienteLimpio()) ? BoletoNuevo : Boleto;
  return <Pinta franja={<FranjaSeFue persona={u.id} numero={b.numero} cancela={false} es={lang === "es"} />} x={b} es={lang === "es"} yoTz={await zonaDePersona(u.id)} wallet={wallet} walletNo={sp.wallet === "no"} />;
}
