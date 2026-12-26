"use client";
/* Un correo del registro: qué tipo, a quién (tapado), cuándo y si salió. Lo que dice no se enseña (S-73). */
import { fechaCasa } from "@/lib/zona";
import { PanelBloques } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useE2 } from "../../../idioma-admin";
import { MAIL_TPL } from "../../../mail-tpl";
import { horaAdmin } from "@/lib/hora-admin";

type EF = (es: string, en: string) => string;

const EST = (E2: EF): Record<string, string> => ({
  pruebas: E2("En modo pruebas (no salió)", "In test mode (not sent)"), pendiente: E2("Pendiente", "Pending"), enviado: E2("Enviado", "Sent"),
  fallo: E2("Falló", "Failed"), sin_proveedor: E2("Sin proveedor", "No provider")
});
export function VerCorreo({ c }: { c: { id: string; tpl: string; to: string; status: string; at: string; uid: string | null; reservado?: boolean } }) {
  const router = useRouter(), { E2 } = useE2(), en = E2("", "x") === "x";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <PanelBloques bloques={[
        { type: "head", eye: E2("NOTIFICACIONES · CORREO", "NOTIFICATIONS · EMAIL"), t: c.reservado ? E2("Reservado", "Private") : MAIL_TPL(E2)[c.tpl] ?? c.tpl, onBack: () => router.push("/admin/notificaciones?tab=mail"), h1: 22 },
        { type: "kv", cols: 3, items: [{ k: E2("PARA", "TO"), v: c.to }, { k: E2("ESTADO", "STATUS"), v: EST(E2)[c.status] ?? c.status }, { k: E2("CUÁNDO", "WHEN"), v: horaAdmin(c.at, en, { year: "numeric" }) }] },
        { type: "note", tone: "info", icon: "lock", t: E2("Aquí se ve qué correo salió y cuándo. Lo que dice no se muestra al equipo.", "This shows which email went out and when. What it says is not shown to the team.") },
      ]} />
    </div>
  );
}
