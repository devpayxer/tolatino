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
  // Repiten o completan un monto que la persona ya aceptó y quedó escrito (una retención que se renueva, el mes de un plan, el día de una renta, un tramo, los boletos apartados).
  "mesa-garantia.ts:empezarCobro" /* C-11a · la garantía: el monto que leyó y aceptó al reservar (tarjetaParaGarantia lo compara) */, "renovar-retencion.ts:renovarRetencion", "boletos.ts:pagarBoletos", "planes.ts:unPlan", "planes.ts:cobrarPeriodo", "planes.ts:cobrarMes", "rentas.ts:terminarCobroRenta", "rentas.ts:rentaCliente", "rentas.ts:rentaNegocio",
  // S-86 · Los días tarde: el monto queda fijo al pedirlo y es el que se aceptó (o el que decidió el equipo, nunca más); lo cuida diasTardeConRespuesta.
  "rentas.ts:fijarCierre",
  "mandao-barrido.ts:retenerVuelta", "mandao-cliente.ts:cobrarSemana", "mandao-cliente.ts:terminarCancelacion",
  // El monto lo escribe la persona (la propina de después) o es el que ya aceptó (Pro: porCobrar, guardián proPrecioAceptado).
  "mandao-cliente.ts:calificarMandao", "suscripcion.ts:cobrarPeriodo", "suscripcion.ts:terminarCobro", "suscripcion.ts:procesar",
]);
const SIN_PASAR = 5;
// S-62 · Las que cancelan y pueden quedarse con algo de la persona: comparan con cargoVisto y se paran ANTES de escribir o soltar nada. Cada motor entra aquí al engancharse, y no sale.
const CANCELA = new Set([
  "layaway.ts:cancelarPlan",
  "evento-privado.ts:cancelarEvp",
  "fiestas-reservas.ts:fiestaCliente", // S-62 · fiestas
  "inscripciones.ts:inscCliente",
  "citas-flujo.ts:citaCliente", // S-62 · citas de servicios
  "noche-reservas.ts:nocheCliente",
]);

export function montoQueVio({ falla, sinComent, archivos }) {
  const G = NOMBRE, vistas = new Set(); let sin = 0;
  for (const f of archivos.filter((x) => /^apps\/web\/lib\/.*\.ts$/.test(x) && !x.startsWith(L + "pagos/"))) {
    const s = sinComent(f);
    if (!PIDE.test(s) && ![...CANCELA].some((x) => x.startsWith(f.slice(L.length) + ":"))) continue;
    const F = [...s.matchAll(/(?:^|\n)(?:export )?(?:(?:async )?function (\w+)|const (\w+) = (?:async )?(?:\([^\n]*=>|function\b))/g)];
    F.forEach((m, i) => {
      const fn = m[1] ?? m[2], t = s.slice(m.index, F[i + 1]?.index ?? s.length), nombre = `${f.slice(L.length)}:${fn}`, q = t.slice(m[1] ? m[0].length : 0).search(PIDE);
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
