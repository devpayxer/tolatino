import { NextResponse, type NextRequest } from "next/server";
import { leerTexto } from "@/lib/cuerpo-con-tope";
import { recibirEvento } from "@/lib/repartidor-papeles";

/* 9w-5 · Webhook del proveedor de antecedentes (lib/antecedentes-proveedor.ts). Solo acepta eventos con la firma del proveedor (X-Checkr-Signature,
   HMAC-SHA256 del cuerpo crudo), verificada ANTES de leer el JSON. Cada evento se aplica una vez (driver_background_events, único por proveedor e id):
   el repetido contesta 200 sin volver a aplicarse. Si aplicar falla, 500 y el proveedor reintenta (nada quedó anotado). Del cuerpo no se guarda nada
   más que el id, el tipo y el id del objeto. */
export const dynamic = "force-dynamic";
const MAX = 256 * 1024;

export async function POST(req: NextRequest) {
  // 5 dic (9w-12d) · Con tope POR PARTES (sin content-length, req.text() lo leía entero). Guardián cuerpoConTope.
  const cuerpo = await leerTexto(req, MAX);
  if (cuerpo === null) return new NextResponse("grande", { status: 413 });
  let r;
  try { r = await recibirEvento(cuerpo, req.headers.get("x-checkr-signature")); } catch { return new NextResponse("error", { status: 500 }); }
  if (r === "firma") return new NextResponse("firma", { status: 400 });
  if (r === "json") return new NextResponse("evento", { status: 400 });
  return NextResponse.json({ ok: true, ...(r === "repetido" ? { repetido: true } : {}) });
}
