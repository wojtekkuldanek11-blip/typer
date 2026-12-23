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
        ground: "#0a0d10",
        panel: "#12171c",
        panel2: "#1b2129",
        line: "#232b34",
        ink: "#edf1f5",
        mute: "#8b96a3",
        accent: { DEFAULT: "#76e11f", soft: "#76e11f1a", ink: "#0c1a04" },
        win: "#76e11f",
        loss: "#ff5c62",
        warn: "#f5b83d",
        live: "#ff4d5a",
      },
      fontFamily: {
        sans: ["Manrope", "system-ui", "sans-serif"],
        num: ["'Saira Semi Condensed'", "Manrope", "sans-serif"],
        display: ["Saira", "Manrope", "sans-serif"],
      },
      borderRadius: { xl: "16px", "2xl": "22px" },
      keyframes: {
        pulseDot: { "50%": { opacity: "0.25" } },
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        flash: { "0%": { backgroundColor: "#76e11f55", color: "#0c1a04" }, "100%": { backgroundColor: "transparent" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        slideUp: { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
        rise: { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "none" } },
        pop: { "0%": { transform: "scale(.85)" }, "60%": { transform: "scale(1.06)" }, "100%": { transform: "scale(1)" } },
        oddsUp: { "0%,40%": { backgroundColor: "#76e11f33", boxShadow: "inset 0 0 0 1px #76e11f99" }, "100%": { backgroundColor: "transparent", boxShadow: "inset 0 0 0 1px transparent" } },
        oddsDown: { "0%,40%": { backgroundColor: "#ff5c6233", boxShadow: "inset 0 0 0 1px #ff5c6299" }, "100%": { backgroundColor: "transparent", boxShadow: "inset 0 0 0 1px transparent" } },
        toastIn: { from: { opacity: "0", transform: "translateY(12px) scale(.96)" }, to: { opacity: "1", transform: "none" } },
        drift: { "0%,100%": { transform: "translate3d(0,0,0) scale(1)" }, "50%": { transform: "translate3d(4%,-6%,0) scale(1.08)" } },
        ping: { "75%,100%": { transform: "scale(2.4)", opacity: "0" } },
        goal: { "0%": { transform: "scale(.4) rotate(-8deg)", opacity: "0" }, "25%": { transform: "scale(1.15) rotate(2deg)", opacity: "1" }, "40%,85%": { transform: "scale(1)", opacity: "1" }, "100%": { opacity: "0" } },
        sheen: { "0%": { transform: "translateX(-120%) skewX(-20deg)" }, "100%": { transform: "translateX(220%) skewX(-20deg)" } },
        grow: { from: { transform: "scaleY(0)" }, to: { transform: "scaleY(1)" } },
      },
      animation: {
        pulseDot: "pulseDot 1.2s ease-in-out infinite",
        fadeIn: "fadeIn .2s ease-out",
        flash: "flash 2s ease-out",
        slideUp: "slideUp .25s cubic-bezier(.2,.8,.2,1)",
        shimmer: "shimmer 1.4s infinite",
        rise: "rise .45s cubic-bezier(.2,.8,.2,1) both",
        pop: "pop .35s cubic-bezier(.2,.8,.2,1)",
        oddsUp: "oddsUp 3s ease-out",
        oddsDown: "oddsDown 3s ease-out",
        toastIn: "toastIn .3s cubic-bezier(.2,.8,.2,1)",
        drift: "drift 18s ease-in-out infinite",
        ping: "ping 1.6s cubic-bezier(0,0,.2,1) infinite",
        goal: "goal 6s ease-out forwards",
        sheen: "sheen .9s ease-out",
        grow: "grow .7s cubic-bezier(.2,.8,.2,1) both",
      },
      boxShadow: {
        glow: "0 0 0 1px #76e11f40, 0 8px 30px -8px #76e11f55",
        lift: "0 12px 32px -14px rgba(0,0,0,.7)",
      },
    },
  },
  plugins: [],
} satisfies Config;
