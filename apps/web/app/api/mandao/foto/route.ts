import { NextResponse, type NextRequest } from "next/server";
import { yo } from "@/lib/cuenta";
import { entregarPrivado } from "@/lib/entrega-privada";
import { fotoRecogidaClave } from "@/lib/mandao-cliente";

/* 9w-11 · La foto al recoger de un tramo de TU Mandao (seguimiento). El servidor (mandao-cliente › fotoRecogidaClave) dice la llave y solo si el Mandao es de
   quien la pide; a cualquier otra persona, o si no existe: el MISMO 404 (no se dice si existe). Nunca se guarda (private, no-store). */
export const dynamic = "force-dynamic";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest) {
  const me = await yo();
  const numero = String(req.nextUrl.searchParams.get("numero") ?? ""), seq = Number(req.nextUrl.searchParams.get("tramo") ?? "");
  if (!me || !/^MD-\d{1,12}$/.test(numero) || !Number.isInteger(seq) || seq < 1 || seq > 2) return no();
  const llave = await fotoRecogidaClave(me.id, numero, seq);
  const ok = !!llave;
  if (!ok) return no();
  const ver = undefined; // (quien pide no deja renglón de auditoría: es su propio Mandao)
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline" };
  const llaves = [{ clave: llave, tipo: "image/jpeg" }];
  return entregarPrivado(req, llaves, cab, no, ver).catch(() => no());
}
