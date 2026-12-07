import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals.js";
import nextTs from "eslint-config-next/typescript.js";

const nextVitalsConfig = Array.isArray(nextVitals) ? nextVitals : [nextVitals];
const nextTsConfig = Array.isArray(nextTs) ? nextTs : [nextTs];

export default defineConfig([
  ...nextVitalsConfig,
  ...nextTsConfig,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
