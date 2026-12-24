import { redirect } from "next/navigation";
import { sesionActual, yo } from "@/lib/cuenta";
import { drivePuedeLlevar } from "@/lib/drive-encendido";
import { idioma } from "@/lib/idioma";
import { aparatosSalidos, sesionesDe } from "@/lib/perfil";
import { llavesAqui } from "@/lib/llaves/config";
import { misLlaves } from "@/lib/llaves/llaves";
import { yoMarco } from "../../yo";
import { Privacidad } from "./Privacidad";
import { titulo } from "@/lib/titulo";

export const generateMetadata = titulo("Privacidad y seguridad · To'Latino", "Privacy and security · To'Latino");
export const dynamic = "force-dynamic";

/* USR-PRIVACIDAD (diseño privV): quién te ve, tus llaves de acceso (8d) y tus sesiones abiertas. */
export default async function Page() {
  const [u, lang] = await Promise.all([yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/ajustes/privacidad")}`);
  const [s, me, llaves, rp, voz, salidos, drive] = await Promise.all([sesionesDe(u.id, await sesionActual()), yoMarco(u, lang === "es"), misLlaves(u.id), llavesAqui(),
    // 9m · Buscar con la voz (L95): su interruptor.
    (async () => (await (await import("@/lib/db")).db().query<{ v: boolean | null }>(`select voice_search as v from users where id = $1`, [u.id])).rows[0]?.v ?? null)(), aparatosSalidos(u.id), drivePuedeLlevar()]);
  // 8d · Llaves de acceso: las suyas siempre (para quitarlas también desde donde no se pueden usar); agregar, solo donde se ofrecen.
  return <Privacidad s={s} es={lang === "es"} yo={me} llaves={llaves} agregar={!!rp} voz={voz} salidos={salidos} drive={drive} />;
}
