import { Server } from "socket.io";
import http from "http";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import Friendship, { involving, otherId } from "../models/friendship.model.js";
import User from "../models/user.model.js";

const app = express();
const server = http.createServer(app);
const io = new Server(server);
io.engine.use(cookieParser());
io.use(async (socket, next) => {
  try {
    const { userId } = jwt.verify(socket.request.cookies.jwt, process.env.JWT_SECRET);
    if (!await User.exists({ _id: userId })) throw new Error();
    socket.data.userId = userId;
    next();
  } catch {
    next(new Error("Authentication required"));
  }
});

export const room = id => "user:" + id;
export const isOnline = id => io.sockets.adapter.rooms.has(room(id));

async function notifyFriends(id) {
  try {
    const friends = await Friendship.find({ ...involving(id), status: "accepted" }).lean();
    for (const friend of friends) {
      io.to(room(otherId(friend, id))).emit("presenceChanged", { id, online: isOnline(id) });
    }
  } catch (error) {
    console.error("Friend presence update failed", error.message);
  }
}

io.on("connection", socket => {
  const id = socket.data.userId;
  const alreadyOnline = isOnline(id);
  socket.join(room(id));
  if (!alreadyOnline) notifyFriends(id);
  socket.on("disconnect", () => {
    if (!isOnline(id)) notifyFriends(id);
  });
});

export { io, app, server };
