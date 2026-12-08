import sodium from "libsodium-wrappers";
import { get, set, update } from "idb-keyval";
import { axiosInstance } from "./axios.js";

const seedSlot = id => "chatty:seed:" + id;
const pair = seed => sodium.crypto_box_seed_keypair(sodium.from_hex(seed));
const recoveryHint = "Restore your recovery code in Settings on this device.";

async function registeredKey(me) {
  const { data } = await axiosInstance.get("/keys/me");
  if (data.id !== me) throw new Error("Account changed. Reopen Chatty.");
  return data.key;
}

export async function identity(me) {
  await sodium.ready;
  const registered = await registeredKey(me);
  const slot = seedSlot(me);
  if (!registered) {
    await update(slot, existing => existing ?? sodium.to_hex(sodium.randombytes_buf(sodium.crypto_box_SEEDBYTES)));
  }
  const seed = await get(slot);
  if (!seed) throw new Error(recoveryHint);
  const keys = pair(seed);
  const key = sodium.to_hex(keys.publicKey);
  if (registered && registered !== key) throw new Error(recoveryHint);
  if (!registered) await axiosInstance.put("/keys/me", { id: me, key });
  return keys;
}

export async function recoveryCode(me) {
  await identity(me);
  return get(seedSlot(me));
}

export async function restoreCode(me, raw) {
  await sodium.ready;
  const seed = raw.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(seed) || sodium.to_hex(pair(seed).publicKey) !== await registeredKey(me)) {
    throw new Error("This recovery code does not match your account.");
  }
  await set(seedSlot(me), seed);
}

export async function conversation(me, peer) {
  const [own, { data }] = await Promise.all([identity(me), axiosInstance.get("/keys/" + peer)]);
  if (!data.key) throw new Error("Your friend needs to open the updated Chatty once. Then tap Retry.");
  const publicKey = sodium.from_hex(data.key);
  const slot = "chatty:peer:" + me + ":" + peer;
  await update(slot, pinned => {
    if (pinned && pinned !== data.key) return pinned;
    return data.key;
  });
  if (await get(slot) !== data.key) throw new Error("Your friend’s encryption key changed. Sending is blocked.");
  const identities = [[me, sodium.to_hex(own.publicKey)], [peer, data.key]].sort(([a], [b]) => a.localeCompare(b));
  const fingerprint = sodium.to_hex(sodium.crypto_generichash(32, JSON.stringify(identities))).match(/.{4}/g).join(" ");
  return { me, peer, secret: own.privateKey, publicKey, fingerprint };
}
