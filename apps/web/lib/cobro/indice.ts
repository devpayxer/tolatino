/* La única línea compartida del contrato de formas de cobro (tipo.ts): las 14 categorías con servicios. Ya están todas: agregar una forma no toca este archivo. */
import type { CobroCat } from "./tipo";
import { AUTO } from "./auto";
import { HOGAR } from "./hogar";
import { BELL } from "./bell";
import { SALUD } from "./salud";
import { PRO } from "./pro";
import { FIESTA } from "./fiesta";
import { TRANS } from "./trans";
import { NOCHE } from "./noche";
import { EDU } from "./edu";
import { NINOS } from "./ninos";
import { DEPORTE } from "./deporte";
import { FE } from "./fe";
import { DEALER } from "./dealer";
import { INMUEBLE } from "./inmueble";

export const COBROS: readonly CobroCat[] = [AUTO, HOGAR, BELL, SALUD, PRO, FIESTA, TRANS, NOCHE, EDU, NINOS, DEPORTE, FE, DEALER, INMUEBLE];
