// Seguridad · S-48 (23 dic) · Guardián montoQueVio (dinero: CE, nace con su «al revés»). Toda función de lib/ que pide una retención, o que guarda un plan, una renta o la
// compra de un patrocinio, compara antes lo que la persona vio (montoVisto, lib/monto-visto.ts) y se para si no vale. Tres salidas, cada una comprobada:
//   · COMPARA: `const v = montoVisto(…); if (!v.vale)` con un return, ANTES de pedir la retención o de guardar.
//   · OTRA: compara de otra forma. Su marca (el texto que lo hace) tiene que seguir ahí y antes.
//   · PIEZA: no recibe un monto de la pantalla (la llama otra de esta lista, o repite un monto ya aceptado).
// SIN_PASAR cuenta las que todavía no caen en ninguna de las tres. Solo baja, y es exacta: quien pasa una a montoVisto (o la clasifica con su razón) pone el número nuevo;
// si al juntar ramas no cuadra, el guardián dice cuál es. Cero antes de abrir. Al revés: pruebas/alreves/alrevesMontoQueVio.cjs.
// Lo que NO ve, y mira quien revisa: que el monto comparado sea el que después se cobra, y que la comparación esté en la misma rama que cobra.
export const NOMBRE = "montoQueVio";
const L = "apps/web/lib/", M = L + "monto-visto.ts", YO = "guardianes/fragmentos/monto-que-vio.mjs";
const PIDE = /\bretener(?:Pedido|Plataforma|Mas|Falta|Tramo|OtraVez)?\(|\banotarCobro\(|\bcobrarPeriodo\(|\bcobrarYAbrir\(|\bcobrarAlRepartidor\(|\bpasarela\.cobrar(?:Fuera|Directo)\(|insert into plan_subscriptions\b|values \(\$1, 'rental'|const \w+: Cobro = \{/;
const OTRA = {
  "pedir.ts:crearPedido": /if \(!precioVistoVale\(p\.visto, precio\)\) \{/,
  "fogon.ts:pagarFogon": /if \(!reglaVistaVale\(p\.regla, K\.regla\) \|\| !precioVistoVale\(p\.visto, precio\)\) return no\(/,
  "medida.ts:pagarMedida": /if \(!reglaVistaVale\(p\.regla, K\.regla\) \|\| !precioVistoVale\(p\.visto, precio\)\) \{ await gd\.deshacer\(\); return no\(/,
  "apartados-encargo.ts:encargar": /if \(f\.visto !== cta\.total\) return no\(/,
  "mayoreo.ts:crearPedidoMayoreo": /if \(p\.total !== est\) alto\(/,
  "envios.ts:aceptarPrecio": /if \(t\.v !== Math\.round\(Number\(version\)\)\) \{/,
  "evento-privado.ts:aceptarEvp": /if \(q\.v !== Math\.round\(Number\(version\)\) \|\|/,
  "mandao-cliente.ts:reintentarMandao": /if \(p\.cents !== precioVistoCents\) return \{ ok: false/,
  "mandao-cliente.ts:programarMandao": /if \(p\.cents !== precioVistoCents\) return \{ ok: false/,
  "mandao-cliente.ts:cancelarMandao": /if \(cargo !== cargoVistoCents\) return cambio\(cargo\)/,
};
const PIEZA = new Set([
  // Las llama otra de esta lista, con el monto que ella decidió.
  "cobros.ts:retenerPedido", "estimados.ts:retenerFalta", "mercado.ts:retenerMas", "patrocinio.ts:cobrar", "cobro-fuera.ts:terminarCobro", "cobro-fuera.ts:reanotar",
  "repartidor-dinero.ts:retenerTramo", "repartidor-dinero.ts:cobrarAlRepartidor", "mandao-cliente.ts:cobrarYAbrir", "mandao-cliente.ts:seguir", "mandao-cliente.ts:trasLaDireccion", "mandao-cliente.ts:retenerOtraVez",
  // C-10 · Repite cada semana el total que la persona aceptó y quedó escrito (semana_aceptos); si sube, no se cobra (guardián semanaUnSoloCobro).
  "semana-cobro.ts:empezar",
  // Repiten o completan un monto que la persona ya aceptó y quedó escrito (una retención que se renueva, el mes de un plan, el día de una renta, un tramo, los boletos apartados).
  "mesa-garantia.ts:empezarCobro" /* C-11a · la garantía: el monto que leyó y aceptó al reservar (tarjetaParaGarantia lo compara) */, "renovar-retencion.ts:renovarRetencion", "boletos.ts:pagarBoletos", "planes.ts:unPlan", "planes.ts:cobrarPeriodo", "planes.ts:cobrarMes", "rentas.ts:terminarCobroRenta", "rentas.ts:rentaCliente", "rentas.ts:rentaNegocio",
  // S-86 · Los días tarde: el monto queda fijo al pedirlo y es el que se aceptó (o el que decidió el equipo, nunca más); lo cuida diasTardeConRespuesta.
  "rentas.ts:fijarCierre",
  "mandao-barrido.ts:retenerVuelta", "mandao-cliente.ts:cobrarSemana", "mandao-cliente.ts:terminarCancelacion",
  // El monto lo escribe la persona (la propina de después) o es el que ya aceptó (Pro: porCobrar, guardián proPrecioAceptado).
  "catering-cobro.ts:propinaCatering" /* C-8a · la propina la escribe la persona */, "mandao-cliente.ts:calificarMandao", "suscripcion.ts:cobrarPeriodo", "suscripcion.ts:terminarCobro", "suscripcion.ts:procesar",
]);
const SIN_PASAR = 5;
// S-62 · Las que cancelan y pueden quedarse con algo de la persona: comparan con cargoVisto y se paran ANTES de escribir o soltar nada. Cada motor entra aquí al engancharse, y no sale.
const CANCELA = new Set([
  "layaway.ts:cancelarPlan",
  "evento-privado.ts:cancelarEvp",
  "fiestas-reservas.ts:fiestaCliente", // S-62 · fiestas
  "inscripciones.ts:inscCliente",
  "citas-flujo.ts:citaCliente", // S-62 · citas de servicios
  "catering-cobro.ts:cerrarCatering", // C-8a
  "viajes.ts:viajeCliente", "noche-reservas.ts:nocheCliente", // S-117
]);
// S-117 · La clase entera: toda función de lib/ que deja algo cancelado por la persona (cancelled_by = 'user') está en CANCELA o aquí, con su razón. Una nueva sin clasificar falla.
const OTRO_CARGO = { "reservas.ts:rsvCliente": /const cargo = await cargoSiCancela\(c, o\.id\);\s+if \(cargo !== null && visto !== cargo\) return no\(/, // la garantía de la mesa: un monto fijo o nada
};
const SIN_CARGO = new Set([
  "catering.ts:cancelarCatering" /* solo una solicitud o una propuesta sin pagar; lo pagado va por cerrarCatering, que compara */,
  "apartados.ts:apartadoCliente" /* solo retenido o en la caja: se suelta; un plan que ya empezó va por cancelarPlan */, "encargos.ts:cancelarEncargo" /* hasta que empieza la preparación, todo vuelve; después no se cancela */,
  "envios.ts:rechazarPrecio" /* «No, gracias» a un precio: nada cobrado */, "evento-privado.ts:noGraciasEvp" /* ídem */, "fiestas-dia.ts:cancelarNoLlego" /* no llegó el negocio: todo vuelve */,
  "inscripciones.ts:confirmarBaja" /* la confirma el lugar; no cobra */, "mercado.ts:cancelarMercado" /* solo antes de que acepten */, "pedidos.ts:cancelarDelCliente" /* ídem */, "planes.ts:planCliente" /* la visita ya pagada sigue en pie; el mes por cobrar no se cobra */,
  "rentas.ts:rentaCliente" /* solo apartada, sin cobro */, "visitas-inm.ts:decidirOtraHora" /* las visitas no cobran */,
  "urgencia-otra.ts:urgenciaCliente" /* una urgencia no lleva depósito; si lo llevara y se perdiera, decide citaCliente, que compara */,
]);
// S-117 · Y lo visto llega: la hoja manda la misma cifra que dice, y la acción la pasa al motor.
const LLEGA = [
  ["viaje/[num]/ViajeEstado.tsx", 'await viajeAccion(x.numero, que, tarde ? mitad : 0)'], ["viaje/[num]/acciones.ts", 'return viajeCliente(u.id, String(numero ?? ""), que, visto);'],
  ["viaje/[num]/ViajeEstado.tsx", 'mitad = Math.min(Math.floor(x.tot / 2), base), tarde = x.salida.razon === "tarde"'],
  ["noche/[num]/NocheEstado.tsx", 'await nocheAccion(x.numero, que, visto)'], ["noche/[num]/acciones.ts", 'return nocheCliente(u.id, String(numero ?? ""), que, visto);'],
  ["noche/[num]/NocheEstado.tsx", 'const cargo = costo ?? pierdeAlCancelar({ lista, confirmada: x.status === "confirmed", ahora: x.nowN, corte: x.cut ?? x.corteBase,'],
  ["apartado/[num]/ApartadoEstado.tsx", 'await apartadoAccion(x.numero, que, que === "cancelar" && x.plan ? (vivo ? x.plan.siCancela.cargo : cobrandose ? x.plan.cargoAlCobrar : 0) : undefined)'], ["apartado/[num]/acciones.ts", 'que === "cancelar" ? { que, visto } : { que }'],
];

export function montoQueVio({ falla, sinComent, archivos }) {
  const G = NOMBRE, vistas = new Set(); let sin = 0;
  const canceladas = new Set();
  for (const f of archivos.filter((x) => /^apps\/web\/lib\/.*\.ts$/.test(x) && !x.startsWith(L + "pagos/"))) {
    const s = sinComent(f);
    const cancela = /cancelled_by = 'user'/.test(s);
    if (!cancela && !PIDE.test(s) && ![...CANCELA].some((x) => x.startsWith(f.slice(L.length) + ":"))) continue;
    const F = [...s.matchAll(/(?:^|\n)(?:export )?(?:(?:async )?function (\w+)|const (\w+) = (?:async )?(?:\([^\n]*=>|function\b))/g)];
    F.forEach((m, i) => {
      const fn = m[1] ?? m[2], t = s.slice(m.index, F[i + 1]?.index ?? s.length), nombre = `${f.slice(L.length)}:${fn}`, q = t.slice(m[1] ? m[0].length : 0).search(PIDE);
      if (/\bupdate \w+(?: \w+)? set[^`]*cancelled_by = 'user'/.test(t)) {
        canceladas.add(nombre);
        if (OTRO_CARGO[nombre]) { if (!OTRO_CARGO[nombre].test(t)) falla(G, f, 0, `${fn}: dejó de comparar lo que la persona vio que costaba cancelar`); }
        else if (!CANCELA.has(nombre) && !SIN_CARGO.has(nombre)) falla(G, f, 0, `${fn}: cancela por la persona y no está clasificada: si puede costarle algo, compara con cargoVisto y entra en CANCELA; si nunca, en SIN_CARGO con su razón`);
      }
      if (CANCELA.has(nombre)) {
        vistas.add(nombre);
        const w = t.search(/\bupdate \w+(?: \w+)? set\b|\binsert into\b|\bdelete from\b|\bsoltar\w*\(/), a = w < 0 ? t : t.slice(0, w), k = a.match(/const (\w+)(?:: \w+)? = cargoVisto\((?!\d)([\w.?]+), (?!\2\))/)?.[1];
        if (!k || !new RegExp(`if \\(!${k}\\.vale\\) (?:return\\b|\\{[^\\n]*\\breturn\\b)`).test(a)) falla(G, f, 0, `${fn}: cancela sin comparar antes lo que la persona vio que costaba (cargoVisto, y parar si no vale)`);
      }
      if (q < 0) return;
      vistas.add(nombre);
      const antes = t.slice(0, (m[1] ? m[0].length : 0) + q), v = antes.match(/const (\w+) = montoVisto\(/)?.[1];
      if ((!!v && new RegExp(`if \\(!${v}\\.vale\\) (?:return\\b|\\{[^}]*\\breturn\\b)`).test(antes)) || PIEZA.has(nombre)) return;
      if (OTRA[nombre]) { if (!OTRA[nombre].test(antes)) falla(G, f, 0, `${fn}: dejó de comparar lo que la persona vio antes de retener`); return; }
      sin++;
    });
  }
  if (sin > SIN_PASAR) falla(G, YO, 0, `hay ${sin} funciones que piden, cobran o fijan un monto sin pasar por montoVisto y el tope es ${SIN_PASAR}: la tuya compara lo que la persona vio, y se para si no vale, ANTES de retener o guardar`);
  if (sin < SIN_PASAR) falla(G, YO, 0, `ya son ${sin}: pon SIN_PASAR en ${sin} (solo baja)`);
  for (const x of [...Object.keys(OTRA), ...PIEZA, ...CANCELA]) if (!vistas.has(x)) falla(G, L + x.split(":")[0], 0, `${x}: está en la lista del guardián y no la encuentro: cambió de nombre o se fue`);
  for (const x of [...SIN_CARGO, ...Object.keys(OTRO_CARGO)]) if (!canceladas.has(x)) falla(G, L + x.split(":")[0], 0, `${x}: está en la lista de las que cancelan y no la encuentro: cambió de nombre o se fue`);
  for (const [f, t] of LLEGA) if (!sinComent(`apps/web/app/(app)/${f}`).includes(t)) falla(G, `apps/web/app/(app)/${f}`, 0, `lo que la hoja dijo que cuesta cancelar no llega al motor: falta «${t}»`);
  // S-117 · Era gratis y al soltar la retención ya estaba cobrada: se devuelve.
  if (!sinComent(L + "viajes.ts").includes('= cobra ? await cerrar(await leerP()) : { p: undefined as never, mitad: 0, d: (await saldar(llaveSalida(numero)))[0] ??')) falla(G, L + "viajes.ts", 0, "viajeCliente: gratis y ya cobrado, la devolución se pide en ese momento");
  if (!sinComent(L + "noche-reservas.ts").includes("const d = vuelve ? (await saldar(llaveSalida(numero)))[0] ?? null : null;")) falla(G, L + "noche-reservas.ts", 0, "nocheCliente: gratis y ya cobrado, la devolución se pide en ese momento");
  if (!sinComent(L + "layaway.ts").includes('const cargo = v.st === "pending" ? v.cargoAlCobrar : v.siCancela.cargo;')) falla(G, L + "layaway.ts", 0, "cancelarPlan: si cancela la persona, el cargo se compara con el que vio");
  if (!/const pl = await \(await import\("\.\/layaway"\)\)\.planTomado\(c, x\.op\);\s+if \(pl === "paid"\) return "paid";\s+if \(pl === "active" \|\| pl === "late"\) return "active";/.test(sinComent(L + "apartados.ts"))) falla(G, L + "apartados.ts", 0, "apartadoCliente: un plan que ya empezó o se pagó no se cancela como un apartado cualquiera");
  if (!/export async function planCliente\([\s\S]{0,400}if \(que !== "cancelar"\) await barrerPlanes\(\{ numero \}\);/.test(sinComent(L + "planes.ts"))) falla(G, L + "planes.ts", 0, "planCliente: cancelar no cobra antes el mes");
  if (vistas.size < 30) falla(G, L + "cobros.ts", 0, `solo encontré ${vistas.size} funciones que retienen o fijan un monto: el guardián no está mirando donde debe`);
  if (!/if \(total !== p\.totalVistoCents\) return recotizar\(\)/.test(sinComent(L + "mandao-cliente.ts"))) falla(G, L + "mandao-cliente.ts", 0, "pedirMandao: dejó de comparar lo que la persona vio antes de retener");
  // Lo que no es un monto y también decide cuánto se paga: la regla del plan que se aceptó y cuál es la cuota.
  if (!/if \(regla && \(\["pct", "n", "cada", "cargo"\] as const\)\.some\(\(k\) => vp\?\.regla\?\.\[k\] !== regla\[k\]\)\) \{ await ponerAcceso\(c, \{ usuario: userId \}\); await \(await import\("\.\/cobros"\)\)\.soltarVerificacionVieja\(c, userId, f\.clave\); return \{ cambio: true/.test(sinComent(L + "apartados.ts"))) falla(G, L + "apartados.ts", 0, "apartar: dejó de comparar la regla del plan que la persona aceptó");
  const lay = sinComent(L + "layaway.ts");
  if (!/and status in \('paid', 'waived'\)`, \[plan, cuota\]\)/.test(lay) || !/const pagada = cual \? await cuotaPagada\(c, x\.plan, cual\) : null;\s+if \(cual && pagada\) \{ await soltarVerificada\(c, x, userId, cual\); return \{ ok: true, ya: true, \.\.\.pagada \}; \}/.test(lay) || !lay.includes("montoVisto({ total: cual === s.seq ? visto!.monto : undefined }")) falla(G, L + "layaway.ts", 0, "pagarCuota: dejó de mirar que la cuota sea la que la persona vio y que no esté pagada");
  // S-70 · Las millas de un vehículo que se renta, como su precio.
  { const re = sinComent(L + "rentas.ts"), i = re.search(/const km = millasVistas\(f\.visto, it\.veh\);\s+if \(!km\.vale\) return /); if (i < 0 || i > re.indexOf("insert into rentals")) falla(G, L + "rentas.ts", 0, "apartarRenta: dejó de comparar las millas que la persona vio"); }
  if (!/if \(d\.e === "cobrada"\) \{\s+const otra = await moverDinero\(numero, \{ usuario: userId \}\)/.test(sinComent(L + "evento-privado.ts"))) falla(G, L + "evento-privado.ts", 0, "cancelarEvp: a tiempo y ya cobrado, la devolución se pide en ese momento");
  const c = sinComent(M);
  if (!/if \(!Number\.isSafeInteger\(antes\) \|\| \(antes as number\) < hoy\) para = true;/.test(c)) falla(G, M, 0, "sin el monto visto, o con uno menor que el vigente, no se cobra");
  if (/^\s*import\b/m.test(c)) falla(G, M, 0, "la cuenta común no importa nada: también la usan las pantallas");
}
