import { requerir } from "@/lib/admin";
import { mayoristasPorConfirmar } from "@/lib/mayoristas-admin";
import { MayoristasPorConfirmar } from "../../MayoristasPorConfirmar";

/* P-3 · Planes › Mayoristas por confirmar: los que venden por caja sin la confirmación del equipo, de las ciudades de quien mira. Se decide en su 360° › Dinero. */
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ despues?: string }> }) {
  const s = await requerir("plan", "ver"), sp = await searchParams;
  const { filas, mas } = await mayoristasPorConfirmar(s, typeof sp.despues === "string" ? sp.despues : null);
  return <MayoristasPorConfirmar filas={filas} mas={mas} />;
}
