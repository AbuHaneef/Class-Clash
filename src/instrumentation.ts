export async function register() {
  // The live duel Socket.IO server needs a long-running process, which Vercel's
  // serverless functions don't provide — only start it on a normal Node host.
  if (process.env.NEXT_RUNTIME === "nodejs" && !process.env.VERCEL) {
    const { ensureDuelServer } = await import("./lib/clash/server/duel-server");
    ensureDuelServer();
  }
}
