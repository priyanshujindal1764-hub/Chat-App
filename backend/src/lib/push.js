import { createHash, ECDH } from "node:crypto";
import mongoose from "mongoose";
import webpush from "web-push";

const PushKey = mongoose.model("PushKey", new mongoose.Schema({
  _id: String, publicKey: String, privateKey: String,
}));

export const Device = mongoose.model("PushDevice", new mongoose.Schema({
  _id: String,
  user: { type: mongoose.Schema.Types.ObjectId, index: true },
  endpoint: String,
  keys: { auth: String, p256dh: String },
  session: { type: String, index: true },
  expires: { type: Date, expires: 0 },
}));

export const digest = value => createHash("sha256").update(value).digest("hex");

export async function signingKeys() {
  const existing = await PushKey.findById("web-push").lean();
  if (existing) return existing;
  // All instances share one durable key pair, including after a redeploy.
  return PushKey.findOneAndUpdate({ _id: "web-push" },
    { $setOnInsert: webpush.generateVAPIDKeys() }, { upsert: true, new: true }).lean();
}

export function validSubscription(subscription) {
  try {
    const { endpoint, keys } = subscription;
    if (typeof endpoint !== "string" || endpoint.length > 4096) return false;
    const url = new URL(endpoint);
    const provider = /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)+notify\.windows\.com)$/;
    if (url.protocol !== "https:" || url.port || url.username || url.password || !provider.test(url.hostname)) return false;
    if (!/^[\w-]{22}$/.test(keys.auth) || !/^[\w-]{87}$/.test(keys.p256dh)) return false;
    ECDH.convertKey(Buffer.from(keys.p256dh, "base64url"), "prime256v1");
    return true;
  } catch {
    return false;
  }
}

export async function notifyRecipient(user, sender) {
  const devices = await Device.find({ user, expires: { $gt: new Date() } }).lean();
  if (!devices.length) return;
  const { publicKey, privateKey } = await signingKeys();
  const vapidDetails = { subject: "https://github.com/priyanshujindal1764-hub/Chat-App", publicKey, privateKey };
  await Promise.all(devices.map(async device => {
    try {
      await webpush.sendNotification({ endpoint: device.endpoint, keys: device.keys },
        JSON.stringify({ sender }), { vapidDetails, TTL: 300, timeout: 5000 });
    } catch (error) {
      if ([404, 410].includes(error.statusCode)) {
        await Device.deleteOne({ _id: device._id, session: device.session });
      } else {
        console.warn("Push delivery failed", error.statusCode || "connection error");
      }
    }
  }));
}
