import { FlatCompat } from "@eslint/eslintrc";
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });
const config = [
  { ignores: [".next/**", "public/ocr/**", "next-env.d.ts", "out/**"] },
  ...compat.extends("next/core-web-vitals"),
];
export default config;
