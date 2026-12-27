import { redirect } from "next/navigation";
import { AnchoInicial } from "@/app/_ancho/Ancho";
import { anchoInicial } from "@/lib/ancho";
import { avisoDe } from "@/lib/apelaciones";
import { dineroEnCurso, yoSuspendido } from "@/lib/cuenta-suspendida";
import { misArchivos } from "@/lib/datos/exportar";
import { idioma } from "@/lib/idioma";
import { borradoDe } from "@/lib/perfil";
import { titulo } from "@/lib/titulo";
import { Suspendida } from "./Suspendida";

export const generateMetadata = titulo("Tu cuenta suspendida · To'Latino", "Your suspended account · To'Latino");
export const dynamic = "force-dynamic";

/* 24 dic (S-92) · Lo que una persona suspendida puede ver y hacer (como Instagram y Airbnb: el motivo, pedir la revisión, llevarse sus datos y borrar la cuenta). Se entra
   desde «Entrar», con el código recién probado; sin esa ficha, a entrar. */
export default async function Page() {
  const [u, lang] = await Promise.all([yoSuspendido(), idioma()]);
  if (!u) redirect("/entrar");
  const [aviso, dinero, archivos, borrado, w] = await Promise.all([u.sancion ? avisoDe(u.id, "sanction", u.sancion) : null, dineroEnCurso(u.id), misArchivos(u.id, null), borradoDe(u.id), anchoInicial()]);
  return (
    <AnchoInicial w={w}>
      <Suspendida es={lang === "es"} tz={u.tz} tel={u.phone} hasta={u.hasta} baneada={u.baneada} motivo={aviso?.motivo ?? null} puedeApelar={!!aviso?.puedeApelar} vence={aviso?.vence ?? null}
        apelacion={aviso?.apelacion ? { numero: aviso.apelacion.numero, estado: aviso.apelacion.estado, decision: aviso.apelacion.decision } : null}
        dinero={dinero} archivos={archivos} borrado={borrado} pruebas={process.env.TOLATINO_SMS_MODO === "pruebas"} />
    </AnchoInicial>);
}
