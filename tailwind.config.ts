import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // İznik Çini Mavisi & Sıcak Fildişi Krem — birleşik site paleti
        ink: {
          DEFAULT: "#0F2A4A",
          light: "#1B3F6B",
        },
        gold: {
          DEFAULT: "#E5A93C",
          light: "#F4CC76",
          dark: "#9A6B1A",
        },
        primary: {
          DEFAULT: "#1D4E89",
          dark: "#163B68",
          light: "#EAF2FA",
        },
        skyline: {
          DEFAULT: "#3B82C4",
          light: "#DCEBF8",
        },
        accent: {
          DEFAULT: "#E5A93C",
        },
        cream: {
          DEFAULT: "#F1E9DA",
          light: "#FFFDF9",
          border: "#E2D9C8",
        },
        surface: {
          DEFAULT: "#FAF6EE",
          muted: "#5B6B7C",
        },
      },
      fontFamily: {
        sans: ["Segoe UI", "Tahoma", "Geneva", "Verdana", "sans-serif"],
        arabic: ["Amiri", "Traditional Arabic", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
