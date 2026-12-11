/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#EEF4FB",
          100: "#d7e3f0",
          500: "#1C7FD6",
          600: "#103A7A",
          700: "#0D2E63",
        },
      },
    },
  },
  plugins: [],
};
