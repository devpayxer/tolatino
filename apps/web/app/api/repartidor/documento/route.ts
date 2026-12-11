import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { segundaEtapaAbierta } from "@/lib/reparto-etapa";
import { mediosListos } from "@/lib/medios";
import { guardarDocumento, MAX_DOC } from "@/lib/repartidor-papeles";
import { conFotoSubida } from "@/lib/subida";

/* 9w-5 · Subir un documento del repartidor independiente (licencia, seguro, registro del vehículo): multipart con «tipo» y «vence» (AAAA-MM-DD) ANTES
   del archivo («documento»: foto o PDF, 10 MB como mucho). Solo la persona, para sí misma. El archivo va al almacén PRIVADO (lib/repartidor-papeles.ts
   › guardarDocumento: privado/docs/, la foto sin metadatos) y queda pendiente de revisión. Nunca devuelve una dirección del archivo. */
export const dynamic = "force-dynamic";
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });

export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return err(401, "Entra para subir tu documento.", "Sign in to upload your document.");
  if (!(await segundaEtapaAbierta())) return err(403, "Esto llega en la segunda etapa. Todavía no está disponible.", "This arrives in the second stage. It is not available yet."); // 9dd-5
  if (!mediosListos()) return err(503, "Los documentos no se pueden subir en este momento.", "Documents cannot be uploaded right now.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_DOC + 8192) return err(413, "El archivo pesa demasiado (máximo 10 MB).", "The file is too large (10 MB max).");
  // La subida llega al disco y se abre con turno (lib/subida.ts conFotoSubida: lugar antes de leer, turno para sharp; 503 si está lleno).
  return conFotoSubida(req, {
    tope: MAX_DOC, campo: "documento", textos: ["tipo", "vence"],
    grande: () => err(413, "El archivo pesa demasiado (máximo 10 MB).", "The file is too large (10 MB max)."),
    sinArchivo: () => err(400, "No llegó el documento.", "The document did not arrive."),
  }, async (f) => {
    const r = await guardarDocumento(me.id, { tipo: f.textos.tipo, vence: f.textos.vence, ruta: f.ruta, bytes: f.bytes });
    return r.ok ? NextResponse.json({ ok: true, id: r.id }) : NextResponse.json({ ok: false, mensaje: r.msg }, { status: 400 });
  });
}
