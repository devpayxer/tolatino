"use client";
import { PanelBloques } from "@tolatino/ui";
import { useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { confirmar } from "../acciones";

export function Confirmar({ t, es }: { t: string; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [r, setR] = useState<{ ok: boolean; m: string } | null>(null), [busy, setBusy] = useState(false);
  const ir = async () => {
    if (busy) return;
    setBusy(true);
    const x = await confirmar(t).catch(() => null);
    setBusy(false);
    setR(!x ? { ok: false, m: E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.") } : x.ok ? { ok: true, m: E2(`Tu aviso ${x.numero} sigue en revisión. Te escribimos a este correo.`, `Your notice ${x.numero} is still under review. We will write to you at this email.`) } : { ok: false, m: E2(x.msg.es, x.msg.en) });
  };
  return (
    <div data-pantalla="WEB-DMCA-CONFIRMAR" className="mx-auto w-full max-w-[560px] px-4 py-10" aria-live="polite">
      <PanelBloques bloques={r?.ok ? [{ type: "empty", icon: "check", t: E2("Correo confirmado", "Email confirmed"), s: r.m }]
        : [{ type: "head", t: E2("Confirma tu correo", "Confirm your email"), s: E2("Es el correo de tu aviso de derechos de autor.", "It is the email on your copyright notice.") }, ...(r ? [{ type: "note" as const, tone: "danger" as const, icon: "warning", t: r.m }] : []),
          { type: "acts", items: [{ l: busy ? E2("Confirmando…", "Confirming…") : E2("Confirmar mi correo", "Confirm my email"), v: "action", icon: "check", off: busy, onClick: () => void ir() }] }]} />
    </div>);
}
