/* Alta · Dónde va cada respuesta del paso 2 de «Publica tu negocio» (las preguntas viven en docs/diseno/pantallas/datos/onb-neg-flow.js).
   Regla: todo lo que se pregunta se guarda donde lo leen la página y el panel, o no se pregunta. Ninguna pregunta trae respuesta de fábrica.
   Una pregunta nueva sin su fila aquí no pasa (guardián altaConDestino, guardianes/fragmentos/alta-con-destino.mjs).
   guarda: tabla.columna de la base (o «filtros», «características», «módulos»: columnas de businesses) · aplica: «archivo#función» que la escribe
   · pagina, panel, buscador y admin: dónde se ve; «—» = no se ve ahí, a propósito. */
export type Destino = { guarda: string; aplica: string; pagina: string; panel: string; buscador: string; admin: string };
const R = "lib/onb/alta-respuestas.ts#", P = "app/(app)/publica/acciones.ts#publicar", F = "lib/onb/datos.ts#map";
const d = (guarda: string, aplica: string, pagina: string, panel: string, buscador = "—", admin = "Negocio 360 › Operación"): Destino => ({ guarda, aplica, pagina, panel, buscador, admin });
const HERR = "Tu herramienta", CAR = "Horario › Lo que tiene", EDITA = "Tu página › Características";

export const DESTINOS: Record<string, Record<string, Destino>> = {
  "NEG-AUTO": {
    work: d("businesses.operation", P, "Dirección o zona", "Tu página › Dirección", "Zona"),
    bays: d("trade_settings.bays", R + "autoTaller", "—", HERR),
    has: d("businesses.amenities", P, CAR, EDITA, "Filtros"),
  },
  "NEG-BELL": {
    team: d("businesses.svc_model", P, "Equipo", "Equipo"),
    walk: d("businesses.filter_values", F, CAR, EDITA, "Filtro Sin cita o Con cita"),
  },
  "NEG-FOOD": {
    how: d("delivery_settings.pickup", R + "comida", "Hoy: cómo te compran", "Entrega y pickup", "Filtros Pickup, Delivery y Catering"),
    rsv: d("businesses.modules_on", F, "Reservar mesa", "Reservaciones", "Filtro Reservas"),
    fee: d("delivery_settings.fee_cents", R + "comida", "Hoy: costo del delivery", "Entrega y pickup"),
    efe: d("delivery_settings.pay_cash_delivery", R + "comida", "Al ordenar: efectivo al entregar", "Entrega y pickup"),
  },
  "NEG-HOGAR": {
    zone: d("businesses.service_radius_mi", P, "Zona que cubre", HERR, "Distancia"),
    h24: d("trade_settings.h24", R + "hogar", "Emergencias 24 horas", HERR, "Filtro 24 horas"),
    gar: d("work_warranties.months", "lib/confianza.ts#confianzaDelAlta", "Confianza: garantía", "Confianza", "Filtro Con garantía"),
    has: d("businesses.amenities", P, CAR, EDITA),
  },
  "NEG-NOCHE": {
    cover: d("noche_settings.cover_cents", R + "noche", "Cover", "Esta noche", "Filtros Con cover o Sin cover"),
    edad: d("noche_settings.min_age", R + "noche", "Edad", "Esta noche", "Filtros 18+ y 21+"),
    lista: d("noche_settings.list_on", R + "noche", "Lista de invitados", "Esta noche", "Filtro Lista"),
    mesas: d("businesses.modules_on", F, "Reservar mesa", "Reservaciones"),
    has: d("businesses.amenities", P, CAR, EDITA),
  },
  "NEG-MERC": {
    how: d("delivery_settings.pickup", R + "mercado", "Hoy: pickup y entrega", HERR, "Filtros Pickup y Envío"),
    fee: d("delivery_settings.fee_cents", R + "mercado", "Hoy: envío", HERR),
    efe: d("delivery_settings.pay_cash_delivery", R + "mercado", "Al ordenar: efectivo al entregar", "Entrega y pickup"),
    min: d("delivery_settings.min_order_cents", R + "mercado", "Al ordenar: pedido mínimo", HERR),
    ebt: d("retail_settings.ebt", R + "mercado", "Hoy: pago", HERR, "Filtro EBT"),
    lb: d("retail_settings.weighs_front", R + "mercado", "¿Lo pesan delante de ti?", HERR, "Tarjeta del negocio"),
  },
  "NEG-FIESTA": {
    kind: d("businesses.category_attrs", P, "Lo que vende: renta, salón o servicio", "Lo que vendes"),
    dep: d("fiesta_settings.deposit_cents", R + "fiesta", "Depósito para apartar", HERR),
    zone: d("businesses.service_radius_mi", P, "Zona que cubre", "Tu página › Dirección", "Distancia"),
    mont: d("businesses.amenities", F, CAR, EDITA),
  },
  "NEG-SALUD": {
    ins: d("health_settings.insurers", "lib/salud-pro.ts#nacerSalud", "Seguros que acepta", HERR, "Filtro por seguro"),
    cash: d("health_settings.cash_cents", "lib/salud-pro.ts#nacerSalud", "Consulta sin seguro", HERR),
    tele: d("health_settings.tele", "lib/salud-pro.ts#nacerSalud", "Por video", HERR, "Filtro Telemedicina"),
    langs: d("health_settings.langs", "lib/salud-pro.ts#nacerSalud", "Idiomas en la consulta", HERR),
    kids: d("businesses.amenities", F, CAR, EDITA),
  },
  "NEG-PRO": {
    lic: d("licenses.status", P, "¿Puede hacerlo por ley?", "Licencias", "Sello, solo ya verificada", "Colas › Licencias"),
    free1: d("businesses.amenities", F, CAR, EDITA),
    video: d("businesses.amenities", F, CAR, EDITA),
  },
  "NEG-TIENDA": {
    hold: d("businesses.modules_on", F, "Apartar", HERR, "Filtro Apartado"),
    env: d("delivery_settings.ship", R + "tienda", "Envío", HERR, "Filtro Envío"),
    efee: d("delivery_settings.ship_fee_cents", R + "tienda", "Costo del envío", HERR),
    dev: d("retail_settings.returns_days", R + "tienda", "Cambios y devoluciones", HERR),
  },
  "NEG-TRANS": {
    kind: d("businesses.category_attrs", P, "Lo que ofrece", "Lo que vendes"),
    h24: d("businesses.filter_values", F, CAR, EDITA, "Filtro 24 horas"),
    silla: d("trans_settings.child_seat", R + "transporte", "Asiento de niño", HERR, "Filtro Asiento de niño"),
  },
  "NEG-EDU": { how: d("insc_settings.how_presencial", R + "cursos", "Cómo", HERR, "Filtros Presencial, En línea e Híbrido") },
  "NEG-NINOS": {
    lic: d("licenses.status", R + "ninos", "¿Tiene licencia?", "Cupos y licencia", "—", "Colas › Licencias"),
    ages: d("insc_settings.age_min", R + "ninos", "Edades", HERR),
    ccis: d("insc_settings.ccis", R + "ninos", "Subsidio", HERR, "Filtro Subsidio"),
    com: d("insc_settings.meals", R + "ninos", "Comidas", HERR, "Filtro Comidas"),
  },
  "NEG-DEPORTE": {
    con: d("insc_settings.contract_m", R + "deporte", "¿Hay contrato?", HERR, "Filtro Sin contrato"),
    salir: d("insc_settings.cancel_fee_cents", R + "deporte", "¿Hay contrato?", HERR),
    mes: d("items.price_cents", "lib/onb/datos.ts#list", "Precio al mes", "Lo que vendes"),
    day: d("items.price_cents", "lib/onb/datos.ts#list", "Pase de un día", "Lo que vendes"),
    g1: d("items.svc_attrs", "lib/onb/alta-lista.ts#filasDeLista", "Primera clase gratis", HERR, "Filtro Primera gratis"),
    guard: d("insc_settings.childcare", R + "deporte", "Cuidan a los niños", HERR, "Filtro Guardería"),
  },
  "NEG-FE": {
    cul: d("worship_times.start_min", R + "iglesia", "Próxima misa o culto", "Horarios", "Hoy en el barrio"),
    ay: d("fe_settings.help", R + "iglesia", "Ayuda gratis", HERR, "Filtros de ayuda"),
    idi: d("fe_settings.bil", R + "iglesia", "Idioma", HERR, "Filtros Bilingüe y En español"),
  },
  "NEG-INMUEBLE": {
    acc: d("inm_settings.itin", R + "inmuebles", "Requisitos", HERR, "Filtros ITIN, Section 8 y Mascotas"),
    lic: d("licenses.status", R + "inmuebles", "Licencia, ya verificada", "Licencias", "Sello, solo ya verificada", "Colas › Licencias"),
  },
  "NEG-DEALER": {
    fin: d("dealer_settings.fin", R + "autos", "Con ITIN y financiamiento", HERR, "Filtro ITIN"),
    trade: d("dealer_settings.trade", R + "autos", "Trade-in", HERR, "Filtro Trade-in"),
    gar: d("dealer_settings.warranty_default", R + "autos", "Garantía", HERR),
    fee: d("dealer_settings.doc_fee_cents", R + "autos", "¿Cuánto pago en total?", HERR),
  },
};
