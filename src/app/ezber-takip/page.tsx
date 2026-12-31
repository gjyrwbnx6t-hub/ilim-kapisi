import type { Metadata } from "next";
import EzberTakipClient from "@/components/ezber/EzberTakipClient";

export const metadata: Metadata = {
  title: "Ezber Takip",
  description:
    "Klasik ilmî metin ezber ve tekrarları ile 604 sayfalık Medine Mushafı Kur’ân-ı Kerîm hıfz takip çizelgesi.",
};

export default function EzberTakipPage() {
  return <EzberTakipClient />;
}
