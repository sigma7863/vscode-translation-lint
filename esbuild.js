const esbuild = require("esbuild");

const watch = process.argv.includes("--watch");

const contextOptions = {
  entryPoints: ["src/extension.ts"],
  outfile: "dist/extension.js",
  bundle: true,
  platform: "node",
  format: "cjs",
  sourcemap: true,
  external: ["vscode"],
  target: "node18",
  logLevel: "info"
};

async function run() {
  if (watch) {
    const context = await esbuild.context(contextOptions);
    await context.watch();
    return;
  }

  await esbuild.build(contextOptions);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
