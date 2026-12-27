/* 27 dic · Cuánta memoria pide construir la app. El paquete 14 no construyó su imagen en el CI: el montón de Node llegó a su tope (3072 MB, infra/pruebas/Dockerfile) sin que
   nada avisara antes. next.config.ts llama a esto en cada proceso que compila (nunca en «next dev»): anota el pico de su montón en .next/pico-memoria/, que viaja en la
   imagen, para que se vea cuánto falta. Guardián imagenAvisaAntesDelTope. */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import v8 from "node:v8";

let midiendo = false;
export function medirPico(dir: string): void {
  if (midiendo) return;
  midiendo = true;
  const carpeta = join(dir, ".next", "pico-memoria");
  let pico = 0;
  const anota = () => {
    const h = v8.getHeapStatistics();
    if (h.used_heap_size <= pico) return;
    pico = h.used_heap_size;
    mkdirSync(carpeta, { recursive: true });
    writeFileSync(join(carpeta, `${process.pid}.json`), JSON.stringify({ picoMB: Math.round(pico / 1048576), topeMB: Math.round(h.heap_size_limit / 1048576) }));
  };
  anota();
  setInterval(anota, 500).unref();
}
