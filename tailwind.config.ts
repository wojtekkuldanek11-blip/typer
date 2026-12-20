import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "#0b0c0e",
        panel: "#131518",
        panel2: "#1a1d21",
        line: "#24282e",
        ink: "#e9ebee",
        mute: "#8a919b",
        accent: { DEFAULT: "#3ecf8e", soft: "#3ecf8e1f", ink: "#06140d" },
        win: "#3ecf8e",
        loss: "#f2555a",
        warn: "#f0b429",
        live: "#ff4d57",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        num: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      keyframes: {
        pulseDot: { "50%": { opacity: "0.25" } },
        fadeIn: { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "none" } },
        flash: { "0%": { backgroundColor: "#3ecf8e40" }, "100%": { backgroundColor: "transparent" } },
      },
      animation: {
        pulseDot: "pulseDot 1.2s ease-in-out infinite",
        fadeIn: "fadeIn .25s ease-out",
        flash: "flash 1.5s ease-out",
      },
    },
  },
  plugins: [],
} satisfies Config;
