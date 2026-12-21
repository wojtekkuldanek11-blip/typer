import type { Config } from "tailwindcss";

/*
 * Kierunek: tablica wyników na wieczornym stadionie.
 * Grafitowe tło, biel, zieleń murawy jako jedyny akcent; liczby (wyniki, kursy, saldo)
 * w wąskim kroju jak na stadionowym telebimie.
 */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ground: "#0e1114",
        panel: "#151a1f",
        panel2: "#1c2229",
        line: "#252c35",
        ink: "#edf1f5",
        mute: "#8b96a3",
        accent: { DEFAULT: "#2bd283", soft: "#2bd2831a", ink: "#04170d" },
        win: "#2bd283",
        loss: "#ff5c62",
        warn: "#f5b83d",
        live: "#ff4d5a",
      },
      fontFamily: {
        sans: ["Manrope", "system-ui", "sans-serif"],
        num: ["'Saira Semi Condensed'", "Manrope", "sans-serif"],
      },
      borderRadius: { xl: "14px" },
      keyframes: {
        pulseDot: { "50%": { opacity: "0.25" } },
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        flash: { "0%": { backgroundColor: "#2bd28355", color: "#04170d" }, "100%": { backgroundColor: "transparent" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        slideUp: { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
      },
      animation: {
        pulseDot: "pulseDot 1.2s ease-in-out infinite",
        fadeIn: "fadeIn .2s ease-out",
        flash: "flash 2s ease-out",
        slideUp: "slideUp .25s cubic-bezier(.2,.8,.2,1)",
        shimmer: "shimmer 1.4s infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
