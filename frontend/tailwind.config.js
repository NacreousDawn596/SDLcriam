module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
    "./hooks/**/*.{js,ts,jsx,tsx}",
    "./lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        void: "#09090B",
        panel: "#111114",
        panelBorder: "#29252F",
        purple: {
          dim: "#211A2E",
          soft: "#6D28D9",
          mid: "#8B5CF6",
          vivid: "#A78BFA",
          glow: "#C4B5FD",
          bright: "#EDE9FE",
        },
        accent: {
          green: "#A78BFA",
          red: "#FB7185",
          orange: "#FBBF24",
          yellow: "#FDE68A",
        },
        text: {
          primary: "#FAFAFA",
          secondary: "#A1A1AA",
          muted: "#71717A",
          dim: "#52525B",
        },
      },
      fontFamily: {
        display: ["Space Grotesk", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
        body: ["DM Sans", "sans-serif"],
      },
      boxShadow: {
        "glow-purple": "0 12px 36px rgba(0,0,0,0.32), 0 0 28px rgba(139,92,246,0.12)",
      },
    },
  },
  plugins: [],
};
