import { notFound } from "next/navigation";
import { requerir } from "@/lib/admin";
import { correoDe } from "@/lib/admin-notif";
import { VerCorreo } from "./VerCorreo";

/* ADM-NOTIF › Correos › un correo del registro: tipo, a quién (tapado), cuándo y su estado; lo que dice no sale (S-73). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requerir("notif", "ver");
  const { id } = await params;
  const c = await correoDe(s, id);
  if (!c) notFound();
  return <VerCorreo c={c} />;
}
