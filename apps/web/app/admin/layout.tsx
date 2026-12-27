import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { entrarYVolver, RUTA_ADMIN } from "@/lib/sesion-termino";
import { hayAdmin, miembroEquipo } from "@/lib/admin";
import { yo } from "@/lib/cuenta";
import { Arranque } from "./Arranque";
import { gruposNav } from "@/lib/admin-nav";
import { Shell } from "./ui";
import { casosAbiertos } from "@/lib/admin-colas";
import { db } from "@/lib/db";
import { idioma } from "@/lib/idioma";
import { anchoInicial } from "@/lib/ancho";
import { AnchoInicial } from "@/app/_ancho/Ancho";

import { Pendiente } from "@/app/Pendiente";
import { dosIdiomas } from "@/lib/dos-idiomas";

export const metadata: Metadata = { title: "Admin · To'Latino", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await yo();
  if (!u?.first_name) redirect(entrarYVolver((await headers()).get(RUTA_ADMIN)));
  const m = await miembroEquipo();
  if (!m) {
    const en = (await idioma()) === "en", E2 = (es: string, eng: string) => dosIdiomas(!en, es, eng);
    if (!(await hayAdmin())) return <Arranque nombre={u.first_name} lang={en ? "en" : "es"} />;
    return (
      <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center gap-2 px-5">
        <span className="font-mono text-[10px] font-extrabold tracking-[0.12em] text-text-muted">{E2("SIN ACCESO", "NO ACCESS")}</span>
        <h1 className="font-display text-[24px] font-extrabold tracking-[-0.04em]">{E2("Esta zona es del equipo de To’Latino", "This area is for the To’Latino team")}</h1>
        <p className="text-[13.5px] text-text-2">{E2("Si eres del equipo, pídele a un Admin que te agregue con tu teléfono.", "If you’re on the team, ask an Admin to add you with your phone number.")}</p>
      </main>
    );
  }
  // 9j · Del equipo pero sin el segundo factor de esta sesión: sin el marco (ni secciones ni colas). La única página que pinta algo es
  // /admin/dos-pasos; todas las demás llaman a requerir(), que las manda ahí (y staff() devuelve null en cada acción y ruta).
  if (m.dos.estado !== "ok") return <main className="min-h-dvh bg-paper">{children}</main>;
  const s = m.staff;
  const lang = await idioma();
  const grupos = await gruposNav((k) => s.puede(k, "ver"), lang);
  const nombre = [s.first_name, s.last_name].filter(Boolean).join(" ");
  const iniciales = ((s.first_name?.[0] ?? "") + (s.last_name?.[0] ?? "")).toUpperCase();
  // 9n-3 · Las ciudades que puede elegir en el selector: las de su rol, o todas si su rol es de todas; también las apagadas, que hay que preparar antes de abrirlas.
  const ciudades = (await db().query<{ id: string; nombre: string }>(
    `select id, name as nombre from cities where (cardinality($1::text[]) = 0 or id = any($1::text[])) order by (status = 'on') desc, sort, name`, [s.ciudadesRol])).rows;
  return (
    <AnchoInicial w={await anchoInicial()}>
    <Shell yo={{ nombre, rol: ((lang === "en" && s.roleNameEn) || s.roleName).toUpperCase(), iniciales }} grupos={grupos} casos={{ ...(await casosAbiertos(s)), tomar: s.puede("colas", "aprobar") }} ciudades={ciudades} vista={s.ciudadVista} lang={lang}>
      <Pendiente>{children}</Pendiente>
    </Shell>
    </AnchoInicial>
  );
}
