/* La lista de los eventos que escucha y lo que hace con cada uno: lib/stripe-eventos.ts (EVENTOS QUE ESCUCHA … FIN DE LA LISTA). */
import { NextResponse, type NextRequest } from "next/server";
import { leerTexto } from "@/lib/cuerpo-con-tope";
import { llave } from "@/lib/llaves-proveedores";
import { firmaValida } from "@/lib/pagos/stripe";
import { anotarRechazo, DE_CONNECT, DE_PLATAFORMA, procesarEvento, type Ev, type Firma } from "@/lib/stripe-eventos";

/* Webhook de Stripe. Solo acepta eventos firmados (y frescos: 5 min, firmaValida) con uno de sus DOS secretos (whconn; guardián webhookConnectConSuSecreto):
   - STRIPE_WEBHOOK_SECRET, el del endpoint de la cuenta de la plataforma: sus eventos NUNCA traen `account`;
   - STRIPE_WEBHOOK_SECRET_CONNECT, el del endpoint «Connected accounts» (las cuentas Connect Express): sus eventos SIEMPRE traen `account` (acct_…).
   Una firma buena con la forma de la otra → 400 y queda anotado (anotarRechazo, una vez por evento); nada se aplica. Revisión de whconn:
   - cada secreto autoriza SOLO sus tipos: con la firma de Connect solo se aplican los de DE_CONNECT, con la de la plataforma solo los de DE_PLATAFORMA
     (un secreto filtrado no aplica eventos del otro endpoint); cualquier otro tipo → 400 y anotado;
   - si las dos firmas valen (el mismo secreto en los dos sitios; guardar lo impide, pero el entorno podría traerlo) decide la forma: con `account`
     es de Connect, sin `account` es de la plataforma; y luego el tipo, igual que arriba. Sin el secreto de Connect, sus eventos no pasan la firma (400) y Sistema › Salud lo dice. Lo demás, igual para los dos; el resto vive en lib/stripe-eventos.ts (procesarEvento): cada
   evento se anota una vez, se reclama y se aplica al libro propio. 3 dic (0267) · Solo responde 200 cuando el evento quedó aplicado (o ya lo estaba):
   si otra entrega lo está aplicando, 409; si aplicar falló, 500. En los dos, Stripe lo reintenta y el reintento lo aplica (antes recibía 200
   «repetido» sin aplicarse nunca). Guardián webhookSeReprocesa. */
export const dynamic = "force-dynamic";
// 9w-12h1 · El cuerpo con tope POR PARTES (req.text() lo juntaba entero sin content-length). Un evento de Stripe pesa unos KB; 1 MB es de sobra.
// Guardián cuerpoConTope.
const MAX = 1024 * 1024;

export async function POST(req: NextRequest) {
  // Los dos del entorno o del llavero (lib/llaves-proveedores.ts; en memoria: no esperan a la base). Uno por línea: el guardián llaveProveedorSinFuga
  // sigue a cada variable.
  const plataforma = await llave("STRIPE_WEBHOOK_SECRET");
  const connect = await llave("STRIPE_WEBHOOK_SECRET_CONNECT");
  const cuerpo = await leerTexto(req, MAX);
  if (cuerpo === null) return new NextResponse("grande", { status: 413 });
  const cabecera = req.headers.get("stripe-signature");
  const conPlataforma = !!plataforma && firmaValida(cuerpo, cabecera, plataforma), conConnect = !!connect && firmaValida(cuerpo, cabecera, connect);
  if (!conPlataforma && !conConnect) return new NextResponse("firma", { status: 400 });
  let ev: Ev;
  try { ev = JSON.parse(cuerpo) as Ev; } catch { return new NextResponse("json", { status: 400 }); }
  if (typeof ev?.id !== "string" || typeof ev.type !== "string") return new NextResponse("evento", { status: 400 });
  // La forma de cada firma. Las dos a la vez (el mismo secreto en los dos sitios): decide la forma del aviso.
  const firma: Firma = conPlataforma && conConnect ? (ev.account !== undefined && ev.account !== null ? "connect" : "plataforma") : conPlataforma ? "plataforma" : "connect";
  const malo = firma === "plataforma" && ev.account !== undefined && ev.account !== null ? "firmado con el secreto de la plataforma y trae una cuenta conectada (account)"
    : firma === "connect" && !(typeof ev.account === "string" && /^acct_[A-Za-z0-9]{1,200}$/.test(ev.account)) ? "firmado con el secreto de Connect y no trae su cuenta conectada (account)"
    : !(firma === "connect" ? DE_CONNECT : DE_PLATAFORMA).has(ev.type) ? `el tipo ${ev.type.slice(0, 80)} no es de los avisos ${firma === "connect" ? "de Connect" : "de la plataforma"}`
    : null;
  if (malo) {
    await anotarRechazo(ev, firma, malo).catch(() => undefined); // sin base, igual 400: Stripe lo reintenta y se anota entonces
    return new NextResponse("cuenta", { status: 400 });
  }
  const r = await procesarEvento(ev, cuerpo);
  if (r === "repetido") return NextResponse.json({ ok: true, repetido: true });
  if (r === "ocupado") return new NextResponse("ocupado", { status: 409 }); // otra entrega lo está aplicando: Stripe lo reintenta
  if (r === "error") return new NextResponse("error", { status: 500 }); // Stripe lo reintenta (y el barrido)
  return NextResponse.json({ ok: true });
}
