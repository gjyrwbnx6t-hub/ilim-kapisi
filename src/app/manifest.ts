import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "İlim Kapısı",
    short_name: "İlim Kapısı",
    description:
      "Üniversite derslerini düzenli takip etmek, kaynakları tek bir yerde toplamak ve Arapça pratiğini geliştirmek için ortak çalışma alanı.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF6EE",
    theme_color: "#0F2A4A",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
