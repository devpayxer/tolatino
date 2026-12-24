import { requerir } from "@/lib/admin";
import { idioma } from "@/lib/idioma";
import { flagsAdmin } from "@/lib/sistema/flags";
import { formasAdmin } from "@/lib/formas-lugar-admin";
import { FormasLugar } from "../../FormasLugar";
import { SistemaFlags } from "../../SistemaFlags";

/* 9j · Super Admin › Sistema › Flags: ver sys:ver · cambiar sys:editar (lo revisa cada acción). */
export const dynamic = "force-dynamic";
export default async function Page() {
  const s = await requerir("sys", "ver");
  const [d, l, formas] = await Promise.all([flagsAdmin(), idioma(), formasAdmin(s)]), editar = s.puede("sys", "editar");
  return (
    <div className="flex flex-col gap-6">
      <SistemaFlags flags={d.flags} ciudades={d.ciudades} l={l} editar={editar} />
      <FormasLugar formas={formas} l={l} editar={editar} todas={!s.ciudadesRol.length} />
    </div>);
}
