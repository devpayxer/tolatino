import { NextResponse, type NextRequest } from "next/server";
import { recibirEventoVoz } from "@/lib/llamada";

/* 9w-6 · El webhook de la voz de Telnyx (lib/voz-proveedor.ts y lib/llamada.ts). Solo entra un evento con la firma Ed25519 de Telnyx sobre
   «telnyx-timestamp|cuerpo», verificada ANTES de leer el JSON y con la hora dentro de la ventana. Cada evento se aplica una vez (masked_call_events): el
   repetido contesta 200 sin volver a aplicarse; el firmado que no es de una llamada, 200 (ignorado y anotado una vez). Del cuerpo no se guarda nada: el número de quien llama solo se vuelve su huella. */
export const dynamic = "force-dynamic";
const MAX = 64 * 1024;

export async function POST(req: NextRequest) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return new NextResponse("grande", { status: 413 });
  const cuerpo = Buffer.from(await req.arrayBuffer());
  if (cuerpo.length > MAX) return new NextResponse("grande", { status: 413 });
  let r;
  try { r = await recibirEventoVoz(cuerpo, req.headers.get("telnyx-signature-ed25519"), req.headers.get("telnyx-timestamp")); } catch { return new NextResponse("error", { status: 500 }); }
  if (r === "firma") return new NextResponse("firma", { status: 400 });
  // Firmado pero no es de una llamada: 200 (ignorado y anotado), para que Telnyx no lo reintente.
  return NextResponse.json({ ok: true, ...(r === "repetido" ? { repetido: true } : r === "ignorado" ? { ignorado: true } : {}) });
}
