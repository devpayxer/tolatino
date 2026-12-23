"use client";
/* 23 dic (ADM-6, ADM-7) · Lo que se ve cuando una pantalla se cae o no existe, en vez del «Application error» y el «404» del navegador, en inglés. Las usan los
   error.tsx y not-found.tsx de cada parte de la app (guardián accionProtegida). Piezas del sistema: PantallaApp (la de «Sin señal» y «En pausa»).
   «Intentar otra vez» vuelve a pintar la pantalla sin recargar; sin red no recarga nunca (recargar sin red deja la página en blanco). */
import { useEffect, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PantallaApp } from "./PantallaApp";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { avisarCaida } from "@/lib/nativo/errores";
import { alCambiarRed, refrescar, sinRed } from "@/lib/nativo/senal";

export type Parte = "app" | "panel" | "admin" | "repartidor" | "puerta";
const INICIO: Record<Parte, string> = { app: "/", panel: "/panel", admin: "/admin", repartidor: "/repartidor", puerta: "/puerta" };
const nada = () => () => undefined;
const enIngles = () => { try { return /(?:^|;\s*)tl_lang=en(?:;|$)/.test(document.cookie); } catch { return false; } };
const alRed = (f: () => void) => alCambiarRed(f);

export function Caida({ error, reset, parte, dentro = false }: { error: Error & { digest?: string }; reset: () => void; parte: Parte; dentro?: boolean }) {
  const es = !useSyncExternalStore(nada, enIngles, () => false), sin = useSyncExternalStore(alRed, sinRed, () => false);
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), [pend, start] = useTransition();
  useEffect(() => { avisarCaida(error); }, [error]);
  // Un pedazo de la app que ya no está en el servidor (se subió una versión nueva): solo se arregla recargando.
  const vieja = error.name === "ChunkLoadError" || /Loading (CSS )?chunk|dynamically imported module/i.test(error.message);
  const otra = () => { if (vieja && !sinRed()) { location.reload(); return; } start(() => { refrescar(router); reset(); }); };
  return <PantallaApp id="CAIDA" dentro={dentro} eye={sin ? E2("SIN CONEXIÓN", "OFFLINE") : E2("ALGO FALLÓ", "SOMETHING FAILED")} icono={sin ? "wifi" : "warning"}
    titulo={sin ? E2("Se cortó la señal", "The signal dropped") : E2("Esta pantalla no cargó", "This screen didn’t load")}
    texto={sin ? E2("Cuando vuelva la señal, toca «Intentar otra vez».", "When the signal is back, tap “Try again”.")
      : E2("No fue por algo que hiciste. Si estabas pagando o guardando algo, revisa si quedó antes de repetirlo.", "It wasn’t something you did. If you were paying or saving something, check if it went through before you repeat it.")}
    boton={{ l: pend ? E2("Intentando…", "Trying…") : E2("Intentar otra vez", "Try again"), onClick: otra }}
    boton2={sin ? undefined : { l: E2("Ir al inicio", "Go to the start"), onClick: () => { if (!sinRed()) location.assign(INICIO[parte]); } }}>
    {error.digest ? <span style={{ font: "600 11.5px 'JetBrains Mono',monospace", color: "rgba(11,14,18,.6)" }}>{E2(`CÓDIGO ${error.digest}`, `CODE ${error.digest}`)}</span> : null}
  </PantallaApp>;
}

export function NoExiste({ es, negocio = false, dentro = false }: { es: boolean; negocio?: boolean; dentro?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return <PantallaApp id="NO-EXISTE" dentro={dentro} eye={E2("NO ESTÁ AQUÍ", "NOT HERE")} icono={negocio ? "store" : "search"}
    titulo={negocio ? E2("Este negocio no está en To'Latino", "This business isn’t on To'Latino") : E2("No encontramos esta página", "We couldn’t find this page")}
    texto={negocio ? E2("Puede que haya cerrado, que ya no esté publicado o que el enlace esté mal escrito.", "It may have closed, no longer be listed, or the link may be mistyped.")
      : E2("Puede que ya no exista, que no sea de tu cuenta o que el enlace esté mal escrito.", "It may no longer exist, belong to another account, or the link may be mistyped.")}
    boton={negocio ? { l: E2("Explorar negocios", "Explore businesses"), onClick: () => router.push("/negocios") } : { l: E2("Ir al inicio", "Go to the start"), onClick: () => router.push("/") }}
    boton2={{ l: E2("Buscar", "Search"), onClick: () => router.push("/buscar") }} />;
}
