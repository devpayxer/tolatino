import { facturaDe, renglones } from "@/lib/mayoreo-factura";
import { pdfTexto } from "@/lib/pdf-simple";

export const dynamic = "force-dynamic";

/* P-3 · La factura en PDF, con el mismo permiso que la página: quien pidió, o ese mayorista (?negocio=). Sin permiso, 404. */
export async function GET(req: Request, { params }: { params: Promise<{ num: string }> }) {
  const [{ num }, u] = [await params, new URL(req.url)];
  const f = await facturaDe(num, u.searchParams.get("negocio"));
  if (!f) return new Response("404", { status: 404 });
  const r = renglones(f, u.searchParams.get("l") !== "en");
  return new Response(new Uint8Array(pdfTexto(r.titulo, r.partes.flatMap((p) => ["", p.t.toUpperCase(), ...p.L]))), {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="factura-${f.numero}.pdf"`, "cache-control": "private, no-store" },
  });
}
