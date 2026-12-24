// 23 dic (TAR-1) · Guardián tarjetaVivaAlCobrar (dinero): la persona quitó su tarjeta en otra pestaña y la pantalla de pago que seguía abierta cobró con ella.
// La clase: un cobro, una retención o una tarjeta guardada para cobrar después que no pasa por la puerta (lib/tarjeta-viva.ts › tarjetaParaCobrar).
//   (1) toda llamada a la pasarela que cobra o retiene va después de la puerta, en la misma función, y el «no» de la puerta la detiene;
//   (2) lo que guarda la tarjeta para cobrar después (planes, rentas, Pro, patrocinios, Mandao) también pregunta, antes de escribir;
//   (3) la puerta mira la tarjeta viva de quien paga, distingue la quitada y lo dice en los dos idiomas; y no se escribe otra igual;
//   (4) la hoja «Método de pago» saca de la lista las ya quitadas.
// Al revés: pruebas/alreves/alrevesTarjetaViva.cjs. De punta a punta: pruebas/e2e/tarjeta-quitada.cjs.
const G = "tarjetaVivaAlCobrar";
export const NOMBRE = G;
const L = "apps/web/lib/", V = `${L}tarjeta-viva.ts`, H = "apps/web/app/(app)/pago/";
const u = (t) => t.replace(/\s+/g, " ");
const PUERTA = "await tarjetaParaCobrar(", COBRA = /\.(retener|retenerPlataforma|cobrarDirecto|cobrarFuera)\(/g;
// El «no» se usa: o sale de la función («if (!tv.ok) … return/throw») o decide si se llama a la pasarela («!viva.ok ? … : await pasarela…»).
const DETIENE = /if \([^;]*?!\(?(?:await tarjetaParaCobrar\([^;]*?\)\)|\w+)\.ok\) (?:return|throw|\{ await c\.query\("rollback"\); return)|!viva\.ok \?/;
const desdeFuncion = (t, i) => { let k = 0; for (const m of t.slice(0, i).matchAll(/^(?:export )?(?:async )?function |^(?:export )?const \w+ = async/gm)) k = m.index; return k; };
const GUARDAN = [["planes.ts", "empezarPlan"], ["planes.ts", "planCliente"], ["rentas.ts", "apartarRenta"], ["rentas.ts", "rentaCliente"], ["suscripcion.ts", "seguirConPro"],
  ["patrocinio.ts", "comprarPatrocinio"], ["patrocinio-evento.ts", "comprarPatrocinioEvento"], ["mandao-cliente.ts", "pedirMandao"]];

export function tarjetaVivaAlCobrar({ existsSync, falla, sinComent, archivos }) {
  if (!existsSync(V)) return falla(G, V, 0, "falta la puerta de la tarjeta (tarjetaParaCobrar)");
  let vistas = 0;
  for (const f of archivos.filter((x) => /^(apps\/web|services)\/.*\.tsx?$/.test(x) && !x.startsWith(`${L}pagos/`) && existsSync(x))) {
    const t = sinComent(f);
    for (const m of t.matchAll(COBRA)) {
      vistas++;
      const antes = t.slice(desdeFuncion(t, m.index), m.index), i = antes.lastIndexOf(PUERTA), n = t.slice(0, m.index).split("\n").length;
      if (i < 0) falla(G, f, n, `«${m[1]}» cobra o retiene sin preguntar antes si la tarjeta sigue guardada (tarjetaParaCobrar)`);
      else if (!DETIENE.test(u(antes.slice(antes.lastIndexOf("\n", i) + 1)))) falla(G, f, n, `«${m[1]}»: pregunta por la tarjeta, pero el «no» no detiene el cobro`);
    }
  }
  if (vistas < 18) falla(G, L, 0, `solo ${vistas} llamadas que cobran o retienen: ¿cambió la forma de llamar a la pasarela?`);
  for (const [a, fn] of GUARDAN) {
    const f = L + a, t = existsSync(f) ? sinComent(f) : "", i = t.indexOf(`export async function ${fn}(`);
    if (i < 0) { falla(G, f, 0, `falta ${fn}`); continue; }
    const j = t.slice(i + 10).search(/^(?:export )?(?:async )?function /m), b = u(j < 0 ? t.slice(i) : t.slice(i, i + 10 + j)), p = b.indexOf(PUERTA);
    if (p < 0 || !/^await tarjetaParaCobrar\([^;]*\); if \(!tv\.ok\) return /.test(b.slice(p))) falla(G, f, 0, `${fn} guarda la tarjeta para cobrar después sin preguntar si sigue guardada`);
  }
  const v = u(sinComent(V));
  if (!v.includes("qAcceso<{ viva: boolean; propia: boolean; guardada: boolean }>({ usuario: userId }") || !v.includes("select tarjeta_viva($1::uuid, $2) as viva") || !v.includes("if (t.viva) return { ok: true };")) falla(G, V, 0, "la puerta no mira la tarjeta viva a nombre de quien paga");
  if (!v.includes("m.user_id = $1::uuid and m.stripe_pm_id = $2) as propia") || !v.includes('if (t.propia) return { ok: false, codigo: "tarjeta_quitada", mensaje: TARJETA_QUITADA };')) falla(G, V, 0, "la puerta no dice «quitada» de la que la persona quitó");
  if (!v.includes("from tarjeta_resumen($2)) as guardada") || !v.includes('if (t.guardada && !RECIEN_ESCRITA_SIM.test(pm)) return { ok: false, codigo: "tarjeta_ajena", mensaje: TARJETA_QUITADA };')) falla(G, V, 0, "la puerta no distingue la recién escrita de la guardada en otra cuenta");
  if (!v.includes('es: "Esa tarjeta ya no está guardada: elige otra.", en: "That card is no longer saved: choose another."')) falla(G, V, 0, "el mensaje de la tarjeta quitada, en los dos idiomas");
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && x !== V && existsSync(x))) if (/function tarjetaParaCobrar\b|const tarjetaParaCobrar\b/.test(sinComent(f))) falla(G, f, 0, "otra tarjetaParaCobrar: la puerta es una sola (lib/tarjeta-viva.ts)");
  const mp = u(sinComent(`${H}MetodoPago.tsx`)), ac = u(sinComent(`${H}acciones.ts`));
  if (!mp.includes("tarjetas = todas.filter((t) => !quitadas.includes(t.pm))") || !mp.includes("tarjetasQuitadas(pms).then(") || !ac.includes("where user_id = $1 and stripe_pm_id = any($2::text[]) and status = 'removed'")) falla(G, `${H}MetodoPago.tsx`, 0, "la hoja sigue enseñando una tarjeta que la persona ya quitó");
}
