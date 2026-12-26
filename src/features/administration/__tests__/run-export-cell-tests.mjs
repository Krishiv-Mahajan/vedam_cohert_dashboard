import { createJiti } from "jiti";

// Follow the existing feature-test runners and use the locked toolchain.
const jiti = createJiti(import.meta.url);
await jiti.import("./export-cell-safety.test.ts");
