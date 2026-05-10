import http from "http";
import app from "./app";
import { env } from "./config/env";
import { connectDB } from "./config/prisma";
import { connectRedis } from "./config/redis";
import { initSocket } from "./socket";
import { startJobs } from "./jobs";

async function bootstrap() {
  // 1. Connect infrastructure
  await connectDB();
  await connectRedis();

  // 2. Create HTTP server
  const server = http.createServer(app);

  // 3. Initialize Socket.IO
  initSocket(server);

  // 4. Start background jobs
  startJobs();

  // 5. Listen
  const PORT = Number(env.PORT);
  server.listen(PORT, () => {
    console.log(`\n🚀  ZeroWait API running on http://localhost:${PORT}`);
    console.log(`📊  Environment: ${env.NODE_ENV}`);
    console.log(`🏥  Ready to serve hospitals\n`);
  });

  // Graceful shutdown
  process.on("SIGTERM", async () => {
    console.log("SIGTERM received — shutting down gracefully");
    server.close(async () => {
      const { prisma } = await import("./config/prisma");
      await prisma.$disconnect();
      process.exit(0);
    });
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
