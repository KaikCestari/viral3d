import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // peças copiadas do Fluid (MIT): seguem o estilo do projeto de origem
    "src/components/fluid/**",
    ".taste-skill/**",
    // build e instaladores do app desktop
    ".next-desktop/**",
    "dist-desktop/**",
    // dados locais (banco, perfil do navegador, runtime do agente): não é código do projeto
    "dados/**",
  ]),
  // CommonJS de verdade: o processo principal do Electron e o gancho do empacotador usam require()
  { files: ["**/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
]);

export default eslintConfig;
