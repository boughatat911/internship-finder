import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";
/** Tests use the invented example profile and a temporary cache, never real data. */
export default defineConfig({ test: { env: { FINDER_PROFILE: "profile/example", FINDER_CACHE: path.join(tmpdir(), "finder-test-cache") } } });
