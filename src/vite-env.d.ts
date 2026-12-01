/// <reference types="vite/client" />

declare module "*.css";

// Raw file imports (Vite's `?raw` suffix) used for inlined sample data.
declare module "*?raw" {
  const content: string;
  export default content;
}
