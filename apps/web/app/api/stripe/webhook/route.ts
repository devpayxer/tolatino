/* La lista de los eventos que escucha y lo que hace con cada uno: lib/stripe-eventos.ts (EVENTOS QUE ESCUCHA … FIN DE LA LISTA). */
import { NextResponse, type NextRequest } from "next/server";
import { leerTexto } from "@/lib/cuerpo-con-tope";
import { llave } from "@/lib/llaves-proveedores";
import { firmaValida } from "@/lib/pagos/stripe";
import { procesarEvento, type Ev } from "@/lib/stripe-eventos";

/* Webhook de Stripe. Solo acepta eventos firmados con STRIPE_WEBHOOK_SECRET (y frescos); el resto vive en lib/stripe-eventos.ts (procesarEvento): cada
   evento se anota una vez, se reclama y se aplica al libro propio. 3 dic (0267) · Solo responde 200 cuando el evento quedó aplicado (o ya lo estaba):
   si otra entrega lo está aplicando, 409; si aplicar falló, 500. En los dos, Stripe lo reintenta y el reintento lo aplica (antes recibía 200
   «repetido» sin aplicarse nunca). Guardián webhookSeReprocesa. */
export const dynamic = "force-dynamic";
// 9w-12h1 · El cuerpo con tope POR PARTES (req.text() lo juntaba entero sin content-length). Un evento de Stripe pesa unos KB; 1 MB es de sobra.
// Guardián cuerpoConTope.
const MAX = 1024 * 1024;

export async function POST(req: NextRequest) {
  const secreto = await llave("STRIPE_WEBHOOK_SECRET"); // el entorno o el llavero (lib/llaves-proveedores.ts)
  const cuerpo = await leerTexto(req, MAX);
  if (cuerpo === null) return new NextResponse("grande", { status: 413 });
  if (!secreto || !firmaValida(cuerpo, req.headers.get("stripe-signature"), secreto)) return new NextResponse("firma", { status: 400 });
  let ev: Ev;
  try { ev = JSON.parse(cuerpo) as Ev; } catch { return new NextResponse("json", { status: 400 }); }
  if (typeof ev?.id !== "string" || typeof ev.type !== "string") return new NextResponse("evento", { status: 400 });
  const r = await procesarEvento(ev, cuerpo);
  if (r === "repetido") return NextResponse.json({ ok: true, repetido: true });
  if (r === "ocupado") return new NextResponse("ocupado", { status: 409 }); // otra entrega lo está aplicando: Stripe lo reintenta
  if (r === "error") return new NextResponse("error", { status: 500 }); // Stripe lo reintenta (y el barrido)
  return NextResponse.json({ ok: true });
}
