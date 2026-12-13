import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// בפיתוח מקומי מריצים `npm run dev` (netlify dev), שמריץ יחד את Vite ואת ה-Functions.
export default defineConfig({
  plugins: [react()],
});
