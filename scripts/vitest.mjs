// Runs Vitest (`npm test`, `npm run test:watch`) from a working folder whose
// Windows drive letter is upper case.
//
// A Windows shell can start in "c:\..." (VS Code's terminal, Git Bash) as well
// as "C:\...". From "c:\..." Vitest loads two copies of itself, one per
// spelling of the drive, and every test file fails with "Vitest failed to find
// the current suite" and "no tests". Changing folder inside vitest.config is
// too late (Vitest has already loaded), so this launcher does it first.
// Elsewhere (macOS, Linux, an upper-case drive) it changes nothing.

import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const upperDrive = (p) => p.replace(/^[a-z]:/, (drive) => drive.toUpperCase())

const root = upperDrive(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."))
const cli = path.join(root, "node_modules", "vitest", "vitest.mjs")

const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd: root, stdio: "inherit" })
if (result.error) throw result.error
process.exit(result.status ?? 1)
