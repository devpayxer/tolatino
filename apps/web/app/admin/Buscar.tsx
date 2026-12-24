"use client";
/* 9n-3 · Buscador global del Super Admin (⌘K): una caja y los resultados por grupo, con los bloques del sistema (search + rows). */
import { direccionDe } from "@/app/_buscar/ir";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useE2 } from "./idioma-admin";
import type { Resultados } from "@/lib/admin-buscar";

const RUTA = "/admin/buscar";
const destino = (q: string, fallo: (m: { es: string; en: string }) => void) => direccionDe(RUTA, new URLSearchParams(q.trim() ? { q } : {}), "q", fallo);

export function Buscar({ r }: { r: Resultados }) {
  const router = useRouter();
  const [q, setQ] = useState(r.q), [sinRed, setSinRed] = useState<{ es: string; en: string } | null>(null), { E2 } = useE2();
  const ir = async (x: string) => { setSinRed(null); const h = await destino(x, setSinRed); if (h) router.replace(h); };
  useEffect(() => setQ(r.q), [r.q]);
  // Con la caja quieta 300 ms busca sola; Enter busca al momento.
  useEffect(() => {
    if (q.trim() === r.q) return;
    const t = setTimeout(() => void ir(q), 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const grupo = (k: string, l: { t: string; s: string; href: string; icon: string }[]): Bloque | null =>
    l.length ? { type: "rows", k, items: l.map((x) => ({ t: x.t, s: x.s, icon: x.icon, onClick: () => router.push(x.href) })) } : null;
  const n = r.negocios.length + r.usuarios.length + r.operaciones.length + r.secciones.length;
  const bloques: (Bloque | null)[] = [
    { type: "head", eye: E2("BUSCAR EN TODO", "SEARCH EVERYTHING"), t: E2("Buscador", "Search"), s: E2("Negocio, usuario, # de operación o sección. Solo lo de tus ciudades y lo que tu rol puede ver.", "Business, user, order # or section. Only your cities and what your role can see."), h1: 24 },
    { type: "search", val: q, ph: E2("Buscar negocio, usuario, # de operación…", "Search business, user, order #…"), onChange: setQ, onClear: () => { setQ(""); void ir(""); } },
    sinRed ? { type: "note", tone: "warn", icon: "warning", t: E2(sinRed.es, sinRed.en) } : null,
    r.q.length < 2 ? { type: "empty", icon: "search", t: E2("Escribe al menos 2 letras", "Type at least 2 letters"), s: E2("Atajo: ⌘K (o Ctrl K) desde cualquier pantalla del Super Admin.", "Shortcut: ⌘K (or Ctrl K) from any Super Admin screen.") }
      : !n ? { type: "empty", icon: "search", t: E2("No encontré nada", "Nothing found"), s: E2(`Nada con «${r.q}» en tus ciudades. Prueba con otro nombre, un teléfono o el número de la operación.`, `Nothing for “${r.q}” in your cities. Try another name, a phone or the order number.`) } : null,
    grupo(E2("NEGOCIOS", "BUSINESSES"), r.negocios), grupo(E2("USUARIOS", "USERS"), r.usuarios), grupo(E2("OPERACIONES", "ORDERS"), r.operaciones), grupo(E2("SECCIONES", "SECTIONS"), r.secciones),
  ];
  return (
    <form onSubmit={(e) => { e.preventDefault(); void ir(q); }} style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 760 }}>
      <PanelBloques bloques={bloques} h1={24} />
    </form>
  );
}
