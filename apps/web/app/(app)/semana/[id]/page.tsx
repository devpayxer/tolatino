import { redirect } from "next/navigation";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { misTarjetas, tarjetaDe } from "@/lib/cobros";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { sinAceptarVigente } from "@/lib/legal";
import { llave } from "@/lib/llaves-proveedores";
import { hojaSemana } from "@/lib/semana";
import { titulo } from "@/lib/titulo";
import { NoSeOfrece, Oferta } from "./Oferta";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Comida por semana · To'Latino", "Weekly meals · To'Latino");

/* C-10 · La comida por semana de un negocio (id = negocio): escoger y apuntarse. Quien ya está apuntado va a su plan. Sin cuenta se mira; para apuntarse hay que entrar. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u, limpio] = await Promise.all([params, idioma(), yo(), clienteLimpio()]), es = lang === "es";
  const r = await hojaSemana(id, u?.id ?? null);
  if (!r.ok) return <NoSeOfrece limpio={limpio} msg={r.msg} negocio={id} es={es} />;
  if (r.h.mia) redirect(`/semana/p/${r.h.mia}`);
  const T = await tarjetaDe(r.h.oferta.negocio), modo = T.modo;
  const pago = u && T.on && modo !== "apagado" ? { modo, pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: await misTarjetas(u.id, modo) } : null;
  return <Oferta limpio={limpio} h={r.h} es={es} sesion={!!u?.first_name} pago={pago} acepta={u ? await sinAceptarVigente(u.id).catch(() => false) : false} />;
}
