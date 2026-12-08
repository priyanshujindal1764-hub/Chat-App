import express from "express";
import { protectRoute } from "../middleware/auth.middleware.js";
import User from "../models/user.model.js";
import Friendship, { pairId } from "../models/friendship.model.js";

const router = express.Router();
router.use(protectRoute);
router.get("/me", (req, res) => res.json({ id: req.user._id, key: req.user.boxKey ?? null }));
router.put("/me", async (req, res) => {
  const { id, key } = req.body;
  if (id !== String(req.user._id) || typeof key !== "string" || !/^[0-9a-f]{64}$/.test(key)) {
    return res.status(400).json({ message: "Invalid account or public key." });
  }
  const result = await User.updateOne({ _id: id, $or: [{ boxKey: null }, { boxKey: key }] }, { $set: { boxKey: key } });
  if (!result.matchedCount) return res.status(409).json({ message: "Restore your original recovery code in Settings." });
  res.sendStatus(204);
});
router.get("/:id", async (req, res) => {
  if (!await Friendship.exists({ _id: pairId(req.user._id, req.params.id), status: "accepted" })) return res.sendStatus(403);
  const peer = await User.findById(req.params.id).select("boxKey").lean();
  res.json({ key: peer?.boxKey ?? null });
});
export default router;
