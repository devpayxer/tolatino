import type { ReactNode } from "react";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { ProveedorLimpio } from "./limpio/Interruptor";

export default async function Layout({ children }: { children: ReactNode }) {
  return <ProveedorLimpio on={await clienteLimpio()}>{children}</ProveedorLimpio>;
}
