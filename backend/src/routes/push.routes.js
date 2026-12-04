import express from "express";
import jwt from "jsonwebtoken";
import { protectRoute } from "../middleware/auth.middleware.js";
import { Device, digest, signingKeys, validSubscription } from "../lib/push.js";

const router = express.Router();
router.use(protectRoute);
router.get("/key", async (_req, res) => {
  const { publicKey } = await signingKeys();
  res.json({ publicKey });
});

router.post("/status", async (req, res) => {
  const endpoint = req.body?.endpoint;
  const active = typeof endpoint === "string" && await Device.exists({
    _id: digest(endpoint), user: req.user._id, session: digest(req.cookies.jwt), expires: { $gt: new Date() },
  });
  res.json({ enabled: Boolean(active) });
});

router.post("/subscribe", async (req, res) => {
  if (!validSubscription(req.body)) return res.status(400).json({ message: "Unsupported push subscription." });
  const { endpoint, keys } = req.body;
  const { exp } = jwt.decode(req.cookies.jwt);
  await Device.updateOne({ _id: digest(endpoint) }, { $set: {
    endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth }, user: req.user._id,
    session: digest(req.cookies.jwt), expires: new Date(exp * 1000),
  } }, { upsert: true });
  res.sendStatus(204);
});

router.post("/unsubscribe", async (req, res) => {
  if (typeof req.body?.endpoint !== "string") return res.sendStatus(400);
  await Device.deleteOne({ _id: digest(req.body.endpoint), user: req.user._id });
  res.sendStatus(204);
});

export default router;
