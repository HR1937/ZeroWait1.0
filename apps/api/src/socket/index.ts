import { Server as HttpServer } from "http";
import { Server as SocketServer, Socket } from "socket.io";
import { env } from "../config/env";
import { verifyAccessToken } from "../utils/jwt";
import { getPublisher, getSubscriber } from "../config/redis";
import { getQueueWithTokens, getPublicQueueView } from "../modules/queue/queue.service";
import { calculateBulkEWT } from "../modules/token/ewt.service";

let io: SocketServer;

export function initSocket(server: HttpServer): SocketServer {
  io = new SocketServer(server, {
    cors: { origin: env.FRONTEND_URL, credentials: true },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Auth middleware for socket connections
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(" ")[1];
    if (token) {
      try {
        socket.data.user = verifyAccessToken(token);
      } catch {
        // Allow unauthenticated (public queue views)
      }
    }
    next();
  });

  io.on("connection", (socket: Socket) => {
    console.log(`[Socket] Connected: ${socket.id} (user: ${socket.data.user?.userId ?? "anon"})`);

    // Join queue room (patients + staff)
    socket.on("join:queue", async (queueId: string) => {
      await socket.join(`queue:${queueId}`);
      // Send current state immediately
      try {
        const [tokens, ewtMap] = await Promise.all([
          getPublicQueueView(queueId),
          calculateBulkEWT(queueId),
        ]);
        socket.emit("queue:snapshot", {
          queueId,
          tokens,
          ewtMap: Object.fromEntries(ewtMap),
        });
      } catch (err) {
        socket.emit("error", { message: "Failed to load queue" });
      }
    });

    // Staff join — hospital room for receptionist dashboard
    socket.on("join:hospital", (hospitalId: string) => {
      if (!socket.data.user) return;
      socket.join(`hospital:${hospitalId}`);
    });

    // Doctor joins their queue room
    socket.on("join:doctor", (doctorId: string) => {
      if (!socket.data.user) return;
      socket.join(`doctor:${doctorId}`);
    });

    socket.on("disconnect", () => {
      console.log(`[Socket] Disconnected: ${socket.id}`);
    });
  });

  // Redis pub/sub for horizontal scaling
  const subscriber = getSubscriber();
  subscriber.subscribe("queue:update", "hospital:update");
  subscriber.on("message", (channel: string, message: string) => {
    const data = JSON.parse(message);
    if (channel === "queue:update") {
      io.to(`queue:${data.queueId}`).emit("queue:update", data);
      if (data.doctorId) io.to(`doctor:${data.doctorId}`).emit("queue:update", data);
    }
    if (channel === "hospital:update") {
      io.to(`hospital:${data.hospitalId}`).emit("hospital:update", data);
    }
  });

  return io;
}

export function getIO(): SocketServer {
  if (!io) throw new Error("Socket.IO not initialized");
  return io;
}
