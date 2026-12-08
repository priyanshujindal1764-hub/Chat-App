import express from "express";
import authroutes from "./routes/auth.routes.js";
import messageroutes from "./routes/message.routes.js";
import keyRoutes from "./routes/key.routes.js";
import pushRoutes from "./routes/push.routes.js";
import friendRoutes from "./routes/friend.routes.js";
import User from "./models/user.model.js";
import dotenv from "dotenv";
import { connectDB } from "./lib/db.js";
import cookieParser from "cookie-parser";
import { app, server } from "./lib/socket.js";
import path from "path";

dotenv.config();

const PORT = process.env.PORT || 3001;

app.use("/api/messages/send", express.json({ limit: "14mb" }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser());

// API routes
app.use("/api/keys", keyRoutes);
app.use("/api/push", pushRoutes);
app.use("/api/friends", friendRoutes);
app.use("/api/auth", authroutes);
app.use("/api/messages", messageroutes);

// Serve React frontend in production
if (process.env.NODE_ENV === "production") {
  const frontendPath = path.resolve("frontend/dist");

  app.use(express.static(frontendPath));

  app.get("/{*splat}", (req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
  });
}

await connectDB();
await User.init();
await User.collection.updateMany(
  { username: { $exists: false } },
  [{ $set: { username: { $concat: ["user-", { $toString: "$_id" }] } } }]
);
server.listen(PORT, "0.0.0.0", () => console.log(`Server running on port ${PORT}`));
