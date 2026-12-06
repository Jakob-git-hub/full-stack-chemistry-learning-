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
      },
      colors: {
        chemvibe: {
          amber: "#F59E0B",
          rose: "#F43F5E",
          indigo: "#4F46E5",
          emerald: "#10B981",
        },
      },
      animation: {
        bounce: "bounce 1s infinite",
        "orb-float": "orbFloat 14s ease-in-out infinite alternate",
        "orb-pulse": "orbPulse 6s ease-in-out infinite",
        "preloader-char": "preloaderCharReveal 550ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards",
        "preloader-fade": "preloaderFadeIn 900ms cubic-bezier(0.23, 1, 0.32, 1) forwards",
      },
      keyframes: {
        orbFloat: {
          "0%": { transform: "translate3d(0, 0, 0) scale(1)" },
          "50%": { transform: "translate3d(24px, -40px, 0) scale(1.05)" },
          "100%": { transform: "translate3d(0, 0, 0) scale(1)" },
        },
        orbPulse: {
          "0%, 100%": { opacity: "0.6", transform: "scale(1)" },
          "50%": { opacity: "0.4", transform: "scale(1.1)" },
        },
      },
      borderRadius: {
        sm: "0.75rem",
        DEFAULT: "1.5rem",
        lg: "2rem",
      },
    },
  },
  plugins: [],
};