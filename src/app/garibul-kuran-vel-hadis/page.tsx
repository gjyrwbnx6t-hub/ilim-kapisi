import type { Metadata } from "next";
import GaribulKuranHadisApp from "@/components/garibul-kuran-hadis/GaribulKuranHadisApp";
import { garibulSources } from "@/data/garibulKuranHadis";

export const metadata: Metadata = {
  title: "Garibü'l Kur'an ve'l Hadis",
  description:
    "Kur'an ve hadis metinlerindeki bilinmeyen kelimeler için kart çalışma alanı.",
};

export default function GaribulKuranHadisPage() {
  const totalCardCount = garibulSources.reduce(
    (sum, source) => sum + source.cards.length,
    0,
  );

  return (
    <GaribulKuranHadisApp
      sources={garibulSources}
      totalCardCount={totalCardCount}
    />
  );
}
