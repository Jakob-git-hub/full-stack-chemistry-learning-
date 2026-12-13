/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        serif: ["Georgia", "Cambria", "Times New Roman", "serif"],
      },
      colors: {
        chemvibe: {
          indigo: "#3D5A80",
          amber: "#E08E0D",
          rose: "#C0392B",
          emerald: "#1E8449",
        },
        lab: {
          indigo: "#3D5A80",
          "indigo-soft": "rgba(61, 90, 128, 0.10)",
          amber: "#E08E0D",
          "amber-soft": "rgba(224, 142, 13, 0.10)",
          rose: "#C0392B",
          "rose-soft": "rgba(192, 57, 43, 0.10)",
          emerald: "#1E8449",
          "emerald-soft": "rgba(30, 132, 73, 0.10)",
          paper: "#FAF7F0",
          ink: "#2D3436",
        },
      },
      animation: {
        "orb-float": "chemvibe-orb-float var(--orb-duration, 12s) cubic-bezier(0.23, 1, 0.32, 1) infinite alternate",
        "orb-pulse": "orbPulse 6s ease-in-out infinite",
        "preloader-char": "preloaderCharReveal 550ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards",
        "preloader-fade": "preloaderFadeIn 900ms cubic-bezier(0.23, 1, 0.32, 1) forwards",
      },
      keyframes: {
        orbFloat: {
          "0%": { transform: "translate3d(0, 0, 0) scale(1)" },
          "50%": { transform: "translate3d(28px, -44px, 0) scale(1.06)" },
          "100%": { transform: "translate3d(0, 0, 0) scale(1)" },
        },
        orbPulse: {
          "0%, 100%": { opacity: "0.5", transform: "scale(1)" },
          "50%": { opacity: "0.3", transform: "scale(1.12)" },
        },
      },
      borderRadius: {
        sm: "0.75rem",
        DEFAULT: "1.25rem",
        lg: "2rem",
      },
    },
  },
  plugins: [],
};