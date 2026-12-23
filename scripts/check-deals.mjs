import nextEnv from "@next/env";
import { pilotConfiguration } from "../src/features/deals/pilot-configuration.ts";

// No eval-register import here. Its dummy values would conceal missing settings.
const flags = process.argv.slice(2);
if (flags.some((value) => !["--require-ai", "--production"].includes(value))) {
  console.error("Usage: npm run check:deals -- [--production] [--require-ai]");
  process.exitCode = 2;
} else {
  const production = flags.includes("--production");
  const required = flags.includes("--require-ai");
  let loadError = false;
  nextEnv.loadEnvConfig(process.cwd(), !production, {
    info() {},
    error() {
      loadError = true;
    },
  });
  if (loadError) {
    console.error("Could not load the project environment. Check the local environment files.");
    process.exitCode = 2;
  } else {
    const { workspace, review } = pilotConfiguration(process.env);
    console.log(
      "Deals configuration · " + (production ? "production" : "development") + " · offline check",
    );
    console.log("Signed-in workspace settings " + (workspace.length ? "need attention" : "present"));
    for (const issue of workspace) console.log("  - " + issue);
    console.log("Optional AI review settings " + (review.length ? "incomplete" : "present"));
    for (const issue of review) console.log("  - " + issue);
    console.log(
      "No network requests. Sign-in, database access and provider availability remain unverified.",
    );
    if (workspace.length || (required && review.length)) process.exitCode = 1;
  }
}
