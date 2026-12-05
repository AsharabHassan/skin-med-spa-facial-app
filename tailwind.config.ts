import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Christmas Glow palette, built from the clinic's blossom pink
        pink: { DEFAULT: "#A8325A", dark: "#8A2549" },   // berry: actions and accents
        blossom: "#F48FB1",                               // the clinic's brand pink, decoration only
        coral: "#F3B7A6",
        teal: { DEFAULT: "#24594F", dark: "#1B463F" },    // pine: before Christmas, booked
        pine: "#24594F",
        dark: "#2B2026",                                  // ink
        gray: { DEFAULT: "#6F6168" },                     // mist: secondary text (AA on snow)
        blush: "#FBEFF3",
        snow: "#FCF7F8",
        line: "#ECDDE3",
      },
      fontFamily: {
        heading: ["var(--font-castoro)", "Georgia", "serif"],
        body: ["var(--font-mulish)", "sans-serif"],
        mono: ["var(--font-mulish)", "sans-serif"],
      },
      animation: {
        scan: "scan 2.8s ease-in-out infinite",
        "pulse-pink": "pulsePink 2.5s ease-in-out infinite",
        shimmer: "shimmer 2s ease-in-out infinite",
      },
      keyframes: {
        scan: {
          "0%":   { transform: "translateY(-100%)", opacity: "0" },
          "10%":  { opacity: "1" },
          "90%":  { opacity: "1" },
          "100%": { transform: "translateY(900%)", opacity: "0" },
        },
        pulsePink: {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(244,143,177,0)" },
          "50%":      { boxShadow: "0 0 0 8px rgba(244,143,177,0.15)" },
        },
        shimmer: {
          "0%":   { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
