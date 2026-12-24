import { NextResponse, type NextRequest } from "next/server";
import { auditar, staff } from "@/lib/admin";
import { db, tx } from "@/lib/db";
import { entregarAbiertoEnDisco, entregarPrivado } from "@/lib/entrega-privada";
import { copiaAparte } from "@/lib/medios";
import { copiaDelCaso } from "@/lib/retencion-decidir";
import { abrirCopia, abrirCopiaEnDisco } from "@/lib/retencion-legal";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";

/* Seguridad · S-47 · Lo retenido por protección de menores, por el id de su retención. Solo un Admin con sus dos pasos (staff()), nunca el de su propia
   persona (ninguna de las cuentas que la subieron). La copia está cifrada: se abre aquí y se compara con su huella antes de contestar. El renglón de auditoría va ANTES de entregar (si no se puede anotar, no sale). A cualquier otro, o si no existe: el mismo 404. Nunca se guarda.
   Guardián retenidoSeConserva. */
export const dynamic = "force-dynamic";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
const TIPO = { mp4: "video/mp4", jpg: "image/jpeg", pdf: "application/pdf" } as const;
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return no();
  const s = await staff();
  if (!s || s.role !== "admin") return no();
  const r = await copiaDelCaso(s.id, id);
  const ok = !!r;
  if (!ok) return no();
  if (await esSuPersona(db(), s.id, ...r.cuentas)) return no();
  if (await esSuNegocio(db(), s.id, ...r.negocios)) return no();
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline", "referrer-policy": "no-referrer",
    // Un PDF sale como descarga y en caja de arena, como en su ruta.
    ...(r.tipo === "pdf" ? { "content-disposition": 'attachment; filename="documento.pdf"', "content-security-policy": "sandbox; default-src 'none'" } : {}) };
  // El renglón, cuando la copia existe y antes de que salga; si no se puede anotar, no sale.
  const ver = () => tx((c) => auditar(c, { actor: s.id, action: "fotos.caso.ver", targetKind: "retencion_legal", targetId: id }));
  // Un papel que espera la decisión: su archivo privado de siempre, con el tipo que dice su clave.
  if (r.clave) return entregarPrivado(req, [{ clave: r.clave, tipo: r.tipo === "pdf" ? TIPO.pdf : TIPO.jpg }], cab, no, ver).catch(() => no());
  // Un video (o una imagen suya): por partes, abierto en el disco y comprobado entero antes de que salga nada.
  if (r.tipo !== "foto") return entregarAbiertoEnDisco({ tipo: TIPO[r.tipo], abrir: (dir) => abrirCopiaEnDisco(id, r.sha, dir) }, cab, no, ver).catch(() => no());
  return entregarPrivado(req, [{ clave: copiaAparte(id), tipo: "image/jpeg", abrir: (b) => abrirCopia(b, id, r.sha) }], cab, no, ver).catch(() => no());
}
