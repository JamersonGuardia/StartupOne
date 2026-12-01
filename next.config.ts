import type { NextConfig } from "next";

import { montarCabecalhosSeguranca } from "./lib/securityHeaders";

// Headers de segurança (CSP estática, HSTS, Permissions-Policy). A origem do
// Supabase entra no connect-src a partir do ambiente no build. Ver SECURITY.md.
const securityHeaders = montarCabecalhosSeguranca({
  producao: process.env.NODE_ENV === "production",
  supabaseUrl: process.env.SUPABASE_URL,
});

const nextConfig: NextConfig = {
  // tesseract.js carrega o worker e o wasm por caminho de arquivo em tempo
  // de execução; empacotá-lo quebra a resolução (vira "C:\ROOT\node_modules").
  serverExternalPackages: ["tesseract.js"],
  // Garante que o modelo de idioma do OCR viaje junto no deploy.
  outputFileTracingIncludes: {
    "/oficina/registrar": ["./tessdata/**"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
