"use client";
/* ADM-6 · La última red: se cayó el marco raíz (app/layout.tsx), así que esta página trae el suyo. */
import "./globals.css";
import { Caida } from "@/app/_cascara/Caida";

export default function ErrorGlobal(p: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="es-US"><body><Caida {...p} parte="app" /></body></html>;
}
