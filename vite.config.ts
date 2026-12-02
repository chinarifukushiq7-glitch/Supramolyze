import { defineConfig } from "vite";

// Relative base so the built app also works when loaded from file://
// (required for the Electron packaged app).
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  worker: {
    // Bundle web workers as ES modules (matches our `new Worker(..., {type:"module"})`).
    format: "es",
  },
});
