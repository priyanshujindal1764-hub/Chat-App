import express from "express";
import { protectRoute } from "../middleware/auth.middleware.js";
import Friendship, { involving, pairId } from "../models/friendship.model.js";
import Message from "../models/message.model.js";
import User from "../models/user.model.js";
import { io, room, isOnline } from "../lib/socket.js";

const router = express.Router();
const fields = "username fullname profilePic";
router.use(protectRoute);

router.get("/", async (req, res) => {
  const id = req.user._id;
  const rows = await Friendship.find(involving(id)).populate("sender recipient", fields).lean();
  const friends = [], received = [], sent = [];
  for (const row of rows) {
    if (!row.sender || !row.recipient) continue;
    const outgoing = id.equals(row.sender._id);
    const peer = outgoing ? row.recipient : row.sender;
    if (row.status === "accepted") friends.push({ ...peer, online: isOnline(peer._id) });
    else (outgoing ? sent : received).push(peer);
  }
  res.json({ friends, received, sent });
});

router.get("/history", async (req, res) => {
  const id = req.user._id;
  const peers = await Message.aggregate([
    { $match: { $or: [{ senderId: id }, { receiverId: id }] } },
    { $group: { _id: { $cond: [{ $eq: ["$senderId", id] }, "$receiverId", "$senderId"] } } },
  ]);
  res.json(await User.find({ _id: { $in: peers.map(peer => peer._id) } }).select(fields));
});

function notify(row) {
  io.to(room(row.sender)).to(room(row.recipient)).emit("friendshipsChanged");
}

router.post("/requests", async (req, res) => {
  const username = req.body?.username;
  if (typeof username !== "string" || !username.trim()) {
    return res.status(400).json({ message: "Enter an exact username." });
  }
  const peer = await User.findOne({ username: username.trim().toLowerCase() }).select("_id");
  if (!peer) return res.status(404).json({ message: "Username not found." });
  const sender = req.user._id;
  if (sender.equals(peer._id)) return res.status(400).json({ message: "Choose another user." });
  try {
    const row = await Friendship.create({ _id: pairId(sender, peer._id), sender, recipient: peer._id });
    notify(row);
    res.sendStatus(201);
  } catch (error) {
    if (error.code !== 11000) throw error;
    res.status(409).json({ message: "Already friends or a request is pending. Check your requests." });
  }
});

router.post("/requests/:peer/:action", async (req, res) => {
  const { peer, action } = req.params;
  if (!["accept", "decline", "cancel"].includes(action)) return res.sendStatus(404);
  const id = req.user._id;
  const filter = { _id: pairId(peer, id), status: "pending", [action === "cancel" ? "sender" : "recipient"]: id };
  const row = action === "accept"
    ? await Friendship.findOneAndUpdate(filter, { status: "accepted" })
    : await Friendship.findOneAndDelete(filter);
  if (!row) return res.status(404).json({ message: "Request is no longer available." });
  notify(row);
  res.sendStatus(204);
});

export default router;
