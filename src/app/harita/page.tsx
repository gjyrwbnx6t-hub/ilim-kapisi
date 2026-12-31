import type { Metadata } from "next";
import ImanFortressClient from "@/components/map/ImanFortressClient";

export const metadata: Metadata = {
  title: "İman Kalesi | Harita",
  description:
    "İmanı koruyan 4 sur (Farzlar, Vacipler, Sünnetler, Edepler) üzerinde görev kulelerini takip et ve yönet.",
};

export default function HaritaPage() {
  return <ImanFortressClient />;
}
