import { NextResponse, type NextRequest } from "next/server";
import { auditar, staff } from "@/lib/admin";
import { copiaPrivadaDe, NOMBRE_PUBLICO, permisoArchivo } from "@/lib/archivo-publico";
import { yo } from "@/lib/cuenta";
import { db, tx } from "@/lib/db";
import { entregarPrivado } from "@/lib/entrega-privada";
import { fotoRetenida } from "@/lib/retencion-legal";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";

/* Seguridad · S-84 · Una foto que nadie ve en público (un negocio cerrado, un artículo escondido…), para quien sí puede verla. nginx manda aquí la dirección
   de siempre (/medios/n/<uuid>.jpg o su variante) cuando su archivo no está y el pedido trae la cookie de sesión. La ven:
   - quien la subió y el equipo del negocio que la usa, con esa parte del panel (lib/archivo-publico.ts › permisoArchivo);
   - el equipo de To'Latino con «Negocios › ver» o «Contenido › ver», en su ciudad; nunca lo de su persona ni lo de su negocio; queda en la auditoría.
   Lo retenido (S-47) y lo que la revisión rechazó u ocultó, no. Sale siempre la maestra. Nunca se guarda; para todo lo demás, el mismo 404. */
export const dynamic = "force-dynamic";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest, { params }: { params: Promise<{ clave: string }> }) {
  const id = NOMBRE_PUBLICO.exec((await params).clave)?.[1];
  if (!id) return no();
  if (await fotoRetenida(id)) return no(); // S-47 · lo retenido no se entrega a nadie por aquí
  const me = await yo();
  if (!me) return no();
  const p = await permisoArchivo(id, me.id);
  if (!p) return no();
  let ver: (() => Promise<unknown>) | undefined, ok = p.ok;
  if (!ok) {
    const s = await staff();
    if (!s || !(s.puede("neg", "ver") || s.puede("cont", "ver"))) return no();
    const ciudad = p.equipo.ciudades.find((x) => s.cities.includes(x)) ?? null;
    if (s.cities.length && !ciudad) return no();
    if (await esSuPersona(db(), s.id, ...p.equipo.subio)) return no();
    if (await esSuNegocio(db(), s.id, ...p.equipo.negocios)) return no();
    ver = () => tx((c) => auditar(c, { actor: s.id, action: "fotos.fuera.ver", targetKind: "media", targetId: id, city: ciudad ?? p.equipo.ciudades[0] ?? null }));
    ok = true;
  }
  if (!ok) return no();
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline", vary: "Cookie" };
  return entregarPrivado(req, [{ clave: copiaPrivadaDe(id), tipo: "image/jpeg" }], cab, no, ver);
}
