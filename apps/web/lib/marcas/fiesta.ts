import type { MarcasCat } from "./tipo";
export const FIESTA: MarcasCat = {
  cat: "NEG-FIESTA",
  nombres: {
    montaje: { es: "Montaje incluido", en: "Setup included" },
    entrega_recogida: { es: "Se lleva y se recoge", en: "Delivered and picked up" },
    adulto: { es: "Con un adulto presente", en: "An adult must be present" },
    exterior: { es: "Solo al aire libre", en: "Outdoors only" },
  },
  palabras: { entrega: "entrega_recogida" },
};
