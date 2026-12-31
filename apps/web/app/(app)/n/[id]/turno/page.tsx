import { clienteLimpio } from "@/lib/cliente-limpio";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { idioma } from "@/lib/idioma";
import { FOTO_NEG } from "@/lib/foto-se-ve";
import { cuposDe, daTurnos, misTurnos } from "@/lib/turnos";
import { Turno } from "./Turno";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Apartar turno · To'Latino", robots: { index: false, follow: false } };

/* Ig-6 · Apartar un turno para la ayuda de un lugar: día, hora, apodo y para cuántas personas. Nada más. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang, u] = await Promise.all([params, idioma(), yo()]);
  if (!(await daTurnos(id))) notFound();
  const [b, dias, mios] = await Promise.all([db().query<{ name: string; foto: string | null }>(`select b.name, ${FOTO_NEG("b")} as foto from businesses b where b.id = $1`, [id]), cuposDe(id), u ? misTurnos(u.id) : null]);
  const limpio = await clienteLimpio(), v = mios?.volver.find((x) => x.negocio === id), m = limpio ? mios?.turnos.find((t) => t.estado === "vivo") : null;
  return <Turno limpio={limpio} es={lang === "es"} negocio={{ id, nombre: b.rows[0]!.name }} dias={dias} yo={!!u} tengo={!!mios?.turnos.some((t) => t.estado === "vivo")} mio={m ? { ymd: m.ymd, min: m.min, nombre: m.nombre, aqui: m.negocio === id } : null} foto={limpio ? b.rows[0]!.foto : null} vuelve={v?.vuelve ?? null} primero={v?.primero ?? false} />;
}
