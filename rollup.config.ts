import commonjs from "@rollup/plugin-commonjs";
import typescript from "@rollup/plugin-typescript";
import json from "@rollup/plugin-json";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import { defineConfig } from "rollup";

export default defineConfig({
  input: "src/index.ts",
  output: {
    esModule: true,
    file: "dist/index.js",
    format: "es",
    sourcemap: true,
    // Provide a `require` function for CJS dependencies bundled into this ESM
    // output. Some dependencies (e.g. minimatch v3) use `require('path')` with
    // a try/catch fallback to `{ sep: '/' }`. Without a real `require`, the
    // fallback causes `path.sep` to be '/' on Windows, breaking path matching
    // in @actions/glob (actions/toolkit#2085).
    // https://github.com/carlosperate/arm-none-eabi-gcc-action/issues/94
    banner: `import { createRequire as __bundleRequire } from 'module';`,
    intro: `const require = __bundleRequire(import.meta.url);`,
  },
  plugins: [typescript({ tsconfig: "./tsconfig.json" }), commonjs(), json(), nodeResolve({ preferBuiltins: true })],
});
