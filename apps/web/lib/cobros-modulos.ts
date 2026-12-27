/* 23 dic (decisión IV, POR-7) · Qué módulos cobran en la app, en UNA sola lista. De aquí sale si un negocio ve «Cobros con tarjeta» (panel), si se le pide
   conectar su cuenta («Lo que sigue» del alta y «Lo que falta» de Hoy) y qué se le dice que cobra. Un motor nuevo que retenga o cobre para un negocio entra
   aquí en el mismo cambio (guardián cobrosParaTodos). `cats`: las categorías donde ese módulo cobra; null = todas las que lo tengan encendido.
   Sin importaciones de servidor: también la lee la pantalla. Que la cuenta esté activa lo decide lib/cuenta-activa.ts, nunca esta lista.
   `pro`: ese motor solo cobra con Pro. `regla`: su comisión (fee_rules.kind); null = la de pedidos, que cambia por ciudad (Márgenes). */
export type ModuloCobra = { mod: string; cats: readonly string[] | null; pro?: true; regla: string | null; que: readonly [string, string] };
export const MODULOS_QUE_COBRAN: readonly ModuloCobra[] = [
  { mod: "pedidos", cats: ["NEG-FOOD", "NEG-MERC"], regla: null, que: ["los pedidos con tarjeta", "card orders"] },
  { mod: "rsv", cats: ["NEG-FOOD"], pro: true, regla: "evp", que: ["el depósito de los eventos privados", "private event deposits"] },
  { mod: "shop", cats: ["NEG-TIENDA"], regla: "apt", que: ["los apartados, encargos y envíos con tarjeta", "card holds, special orders and shipments"] },
  { mod: "citas", cats: ["NEG-BELL"], regla: "cita", que: ["el depósito de las citas", "booking deposits"] },
  { mod: "citas", cats: ["NEG-AUTO", "NEG-HOGAR"], regla: "cita", que: ["los depósitos y los trabajos aprobados", "deposits and approved jobs"] },
  { mod: "citas", cats: ["NEG-FIESTA"], regla: "fiesta", que: ["el depósito que aparta la fecha", "the deposit that holds the date"] },
  { mod: "citas", cats: ["NEG-TRANS"], pro: true, regla: "viaje", que: ["los viajes, envíos y mudanzas", "trips, shipments and moves"] },
  { mod: "svc", cats: ["NEG-HOGAR"], regla: "plan", que: ["los planes", "plans"] },
  { mod: "rsv", cats: ["NEG-NOCHE"], pro: true, regla: "noche", que: ["el depósito de las mesas", "table deposits"] },
  { mod: "svc", cats: ["NEG-EDU"], pro: true, regla: "insc", que: ["las matrículas", "registration fees"] },
  { mod: "svc", cats: ["NEG-NINOS"], pro: true, regla: "insc", que: ["las inscripciones", "signup fees"] },
  { mod: "svc", cats: ["NEG-DEPORTE"], pro: true, regla: "insc", que: ["los depósitos de la temporada", "season deposits"] },
  { mod: "renta", cats: null, regla: "renta", que: ["las rentas", "rentals"] },
  { mod: "eventos", cats: null, pro: true, regla: "bol", que: ["los boletos", "tickets"] },
];
/* Lo que este negocio puede cobrar en la app con lo que tiene encendido, tenga o no Pro (vacío = no cobra nada: «Cobros y plan» abre «Tu plan»). */
export const loQueCobra = (cat: string, mods: readonly string[]): ModuloCobra[] =>
  MODULOS_QUE_COBRAN.filter((m) => mods.includes(m.mod) && (m.cats === null || m.cats.includes(cat)));
/* Pedidos y apartados con tarjeta tienen además su interruptor (delivery_settings.pay_card). Comida lo enciende en Pedidos; estos, en Cobros. */
export const TARJETA_EN_COBROS: readonly string[] = ["NEG-MERC", "NEG-TIENDA"];
