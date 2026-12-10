"use client";
/* To'Latino Puerta · la cámara (CHK-SCAN; fase6-eventos.md §3: BarcodeDetector donde exista; jsQR (Apache-2.0, dentro del repo) en un
   Worker donde no, p. ej. iOS). Escaneo continuo, cámara trasera, linterna si el teléfono la tiene. Solo entrega el texto del QR: la
   firma, la versión y si entra lo decide el servidor. El mismo QR seguido no se manda dos veces (3.5 s). Nada se guarda ni se sube aparte. */
import { useEffect, useRef, useState } from "react";
import { Visor, type VisorProps } from "@tolatino/ui";
import { usePermiso } from "@/app/_cascara/HojaPermiso";
import { esApp, plataforma } from "@/lib/nativo/puente";
import { linternaNativa, mantenerEncendida } from "@/lib/nativo/pantalla";
import { abrirAjustes } from "@/lib/nativo/permisos";
import { dosIdiomas } from "@/lib/dos-idiomas";
type Det = { detect: (v: HTMLVideoElement) => Promise<{ rawValue?: string }[]> };

/* La cámara de la puerta es la pieza «Visor» de @tolatino/ui (retícula, pastilla, estado sin permiso) con el video real detrás. «fill»: ocupa el
   alto que le dé quien la usa (la pantalla de escanear); sin «fill», el 3:4 de siempre (el modo puerta del panel y el escáner de cupones). */
export function Escaner({ activo, onCodigo, linterna, es, onLinterna, onPocaLuz, onBuscar, pastilla, ayuda, fill }: {
  activo: boolean; onCodigo: (t: string) => void; linterna: boolean; es: boolean; onLinterna?: (puede: boolean) => void; onPocaLuz?: (poca: boolean) => void;
  onBuscar?: () => void; pastilla?: VisorProps["pastilla"]; ayuda?: string; fill?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null), act = useRef(activo), cb = useRef(onCodigo), pista = useRef<MediaStreamTrack | null>(null), luzNativa = useRef(false);
  const [estado, setEstado] = useState<"pidiendo" | "listo" | "sin_permiso" | "sin_camara">("pidiendo"), [intento, setIntento] = useState(0);
  const [pocaLuz, setPocaLuz] = useState(false), [puedeLuz, setPuedeLuz] = useState(false), cbLuz = useRef(onPocaLuz);
  cbLuz.current = onPocaLuz;
  act.current = activo; cb.current = onCodigo;
  // 8a · En la app To'Latino Puerta: la hoja previa antes de que el sistema pida la cámara, y la pantalla encendida mientras escanea.
  const { hoja, conPermiso } = usePermiso(es), permiso = useRef(conPermiso);
  permiso.current = conPermiso;
  useEffect(() => {
    let parado = false, stream: MediaStream | null = null, worker: Worker | null = null, timer: ReturnType<typeof setInterval> | null = null, ocupado = false, n = 0;
    let luzTimer: ReturnType<typeof setInterval> | null = null;
    let ultimo = { t: "", at: 0 };
    const emitir = (t: string | null | undefined) => {
      if (!t || parado || !act.current) return;
      const ahora = Date.now();
      if (t === ultimo.t && ahora - ultimo.at < 3500) return;
      ultimo = { t, at: ahora };
      cb.current(t);
    };
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setEstado("sin_camara"); return; }
      if (!(await new Promise<boolean>((ok) => { void permiso.current("camara", () => ok(true), () => ok(false)); }))) { if (!parado) setEstado("sin_permiso"); return; }
      if (parado) return;
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
      catch (e) { setEstado((e as { name?: string }).name === "NotAllowedError" ? "sin_permiso" : "sin_camara"); return; }
      if (parado) { stream.getTracks().forEach((x) => x.stop()); return; }
      const v = video.current!;
      v.srcObject = stream; v.muted = true; v.setAttribute("playsinline", "");
      await v.play().catch(() => undefined);
      pista.current = stream.getVideoTracks()[0] ?? null;
      const caps = (pista.current?.getCapabilities?.() ?? {}) as { torch?: boolean };
      // 8e · En la app de iPhone la cámara del WebView no trae «torch»: la luz la prende el nativo (TLPantalla.linterna). Android y la web: «torch».
      luzNativa.current = !caps.torch && esApp() && plataforma() === "ios" ? await linternaNativa(false) : false;
      onLinterna?.(!!caps.torch || luzNativa.current);
      setPuedeLuz(!!caps.torch || luzNativa.current);
      setEstado("listo");
      // Poca luz: la luminosidad media de un cuadro de 24×24, una vez por segundo. Dos oscuros seguidos la avisan; uno claro la quita.
      const mini = document.createElement("canvas"); mini.width = 24; mini.height = 24;
      const mc = mini.getContext("2d", { willReadFrequently: true });
      let oscuras = 0, aviso = false;
      luzTimer = setInterval(() => {
        if (!mc || v.readyState < 2 || !v.videoWidth) return;
        try {
          mc.drawImage(v, 0, 0, 24, 24);
          const d = mc.getImageData(0, 0, 24, 24).data;
          let suma = 0;
          for (let i = 0; i < d.length; i += 4) suma += 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
          const media = suma / 576;
          if (media < 35) oscuras = Math.min(3, oscuras + 1); else if (media > 55) oscuras = 0;
          const poca = oscuras >= 2;
          if (poca !== aviso) { aviso = poca; setPocaLuz(poca); cbLuz.current?.(poca); }
        } catch { /* sin muestra no hay aviso */ }
      }, 1000);
      void mantenerEncendida(true);
      let det: Det | null = null;
      const BD = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Det; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
      if (BD) { try { const f = (await BD.getSupportedFormats?.()) ?? []; if (f.includes("qr_code")) det = new BD({ formats: ["qr_code"] }); } catch { det = null; } }
      const lienzo = document.createElement("canvas"), ctx = lienzo.getContext("2d", { willReadFrequently: true });
      if (!det) { worker = new Worker("/puerta/lector.js"); worker.onmessage = (m: MessageEvent<{ texto: string | null }>) => { ocupado = false; emitir(m.data?.texto); }; }
      timer = setInterval(() => {
        if (ocupado || !act.current || v.readyState < 2 || !v.videoWidth) return;
        ocupado = true;
        if (det) { det.detect(v).then((r) => emitir(r[0]?.rawValue)).catch(() => undefined).finally(() => { ocupado = false; }); return; }
        // Un cuadro reducido (el QR del boleto se lee bien a 640 px) al Worker; el Worker contesta y suelta «ocupado».
        const w = Math.min(640, v.videoWidth), h = Math.round((v.videoHeight * w) / v.videoWidth);
        lienzo.width = w; lienzo.height = h;
        if (!ctx) { ocupado = false; return; }
        ctx.drawImage(v, 0, 0, w, h);
        const px = ctx.getImageData(0, 0, w, h).data;
        worker!.postMessage({ px, w, h, n: ++n }, [px.buffer]);
      }, 160);
    })();
    return () => { parado = true; if (timer) clearInterval(timer); if (luzTimer) clearInterval(luzTimer); worker?.terminate(); stream?.getTracks().forEach((x) => x.stop()); pista.current = null; void mantenerEncendida(false); if (luzNativa.current) void linternaNativa(false); };
  }, [intento]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = pista.current;
    if (!t) return;
    if (luzNativa.current) { void linternaNativa(linterna); return; }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    void t.applyConstraints({ advanced: [{ torch: linterna } as any] }).catch(() => undefined);
  }, [linterna, estado]);
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [app, setApp] = useState(false);
  useEffect(() => setApp(esApp()), []);
  // De vuelta de los Ajustes del teléfono (la app): si la cámara estaba bloqueada, se vuelve a pedir sola.
  useEffect(() => {
    const volvio = () => { if (document.visibilityState === "visible" && estado === "sin_permiso") { setEstado("pidiendo"); setIntento((x) => x + 1); } };
    document.addEventListener("visibilitychange", volvio);
    return () => document.removeEventListener("visibilitychange", volvio);
  }, [estado]);
  const sinCam = estado === "sin_permiso" || estado === "sin_camara";
  const reintentar = () => { setEstado("pidiendo"); setIntento((x) => x + 1); };
  const sinLuz = pocaLuz && !linterna;
  const verPastilla: VisorProps["pastilla"] = sinLuz ? { l: puedeLuz ? E2("Poca luz · enciende la linterna", "Low light · turn the flashlight on") : E2("Poca luz · acércate a una luz", "Low light · move closer to a light"), tono: "pro", icon: "bolt" } : pastilla;
  const dice = estado === "pidiendo" ? E2("Abriendo la cámara…", "Opening the camera…") : sinLuz ? E2("O pídele que suba el brillo de su pantalla.", "Or ask them to turn their screen brightness up.") : ayuda ?? E2("Apunta al QR del boleto. Se lee solo.", "Point at the ticket QR. It reads by itself.");
  return (
    <div style={{ position: "relative", width: "100%", display: "flex", ...(fill ? { flex: 1, minHeight: 0 } : { aspectRatio: "3 / 4", maxHeight: "62dvh" }) }}>
      <Visor estado={sinCam ? "sin_permiso" : sinLuz ? "poca_luz" : "listo"} ayuda={dice} pastilla={verPastilla}
        t={estado === "sin_permiso" ? E2("La cámara está bloqueada", "The camera is blocked") : E2("No se pudo abrir la cámara", "Could not open the camera")}
        s={app ? E2("Permite la cámara para To’Latino Puerta en los Ajustes del teléfono. Mientras, busca a cada persona por nombre o código.", "Allow the camera for To’Latino Puerta in your phone Settings. Meanwhile, search each person by name or code.")
          : E2("Permite la cámara para To’Latino en los ajustes del navegador. Mientras, busca a cada persona por nombre o código.", "Allow the camera for To’Latino in your browser settings. Meanwhile, search each person by name or code.")}
        cta={app && estado === "sin_permiso" ? E2("Abrir Ajustes", "Open Settings") : E2("Probar otra vez", "Try again")}
        onCta={app && estado === "sin_permiso" ? () => { void abrirAjustes(); } : reintentar}
        cta2={onBuscar ? E2("Buscar por nombre", "Search by name") : undefined} onCta2={onBuscar}
        fondo={<video ref={video} aria-label={E2("Cámara para escanear el QR", "Camera to scan the QR")} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", opacity: estado === "listo" ? 1 : 0 }} />} />
      {hoja}
    </div>
  );
}
