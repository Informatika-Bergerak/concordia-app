import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Hanya menambahkan alias "@/" (sama dengan tsconfig) agar server action dapat diuji dengan
// vi.mock("@/lib/..."). Pengaturan lain memakai bawaan vitest.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
