"use client";
/* ADM-6 · Si una pantalla de aquí se cae, sale esto (app/_cascara/Caida.tsx) y no el «Application error» del navegador. */
import { Caida } from "@/app/_cascara/Caida";

export default function ErrorDePantalla(p: { error: Error & { digest?: string }; reset: () => void }) { return <Caida {...p} parte="admin" dentro />; }
