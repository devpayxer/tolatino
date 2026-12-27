import { redirect } from "next/navigation";
import { antesDeBorrar } from "@/lib/borrar-resumen";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { borradoDe } from "@/lib/perfil";
import { hayLlaveParaConfirmar } from "@/lib/llaves/llaves";
import { titulo } from "@/lib/titulo";
import { estadoTraspaso } from "@/lib/traspaso";
import { yoMarco } from "../../yo";
import { Borrar } from "./Borrar";

export const generateMetadata = titulo("Borrar mi cuenta · To'Latino", "Delete my account · To'Latino");
export const dynamic = "force-dynamic";

/* USR-BORRAR (diseño delV): por qué te vas, qué pasa, y el código para confirmar (9t: o tu llave de acceso). 30 días para arrepentirte.
   CTA-2 · Lo que se va con la cuenta (tus negocios, lo que tienes en curso, lo que escribiste) se calcula aquí, con la persona de la sesión. */
export default async function Page() {
  const [u, lang] = await Promise.all([yo(), idioma()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/cuenta/ajustes/borrar")}`);
  const [d, me, llave, r] = await Promise.all([borradoDe(u.id), yoMarco(u, lang === "es"), hayLlaveParaConfirmar(u.id), antesDeBorrar(u.id)]);
  // Un traspaso vivo cambia lo que se dice de ese negocio (y el botón lleva a verlo, no a pedir otro).
  const negocios = await Promise.all(r.negocios.map(async (n) => {
    const e = await estadoTraspaso(u.id, n.id).catch(() => null), t = e?.ok && e.t?.puedeCancelar ? e.t : null;
    return { ...n, traspaso: t ? (t.estado === "accepted" ? "accepted" as const : "offered" as const) : null };
  }));
  return <Borrar d={d} tel={u.phone} es={lang === "es"} yo={me} pruebas={process.env.TOLATINO_SMS_MODO === "pruebas"} llave={llave} r={{ ...r, negocios }} />;
}
