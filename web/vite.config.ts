import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // Logins go through this site's own address (/neon-auth), because Safari blocks
  // cookies from other addresses. The live site needs the same forwarding rule.
  const { VITE_NEON_URL } = loadEnv(mode, process.cwd());
  const neon = VITE_NEON_URL ? new URL(VITE_NEON_URL) : null;

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: neon
        ? {
            "/neon-auth": {
              target: `https://${neon.host.replace(".", ".neonauth.")}`,
              changeOrigin: true,
              rewrite: (path) => path.replace("/neon-auth", `${neon.pathname}/auth`),
            },
          }
        : undefined,
    },
  };
});
