import assert from "node:assert/strict";
import test from "node:test";
import sodium from "libsodium-wrappers";
import { openMessage, sealMessage } from "../src/lib/messageBox.js";

test("both participants can open the box, while tampering and unrelated keys fail", async () => {
  await sodium.ready;
  const alice = sodium.crypto_box_keypair();
  const bob = sodium.crypto_box_keypair();
  const sender = { me: "alice", peer: "bob", secret: alice.privateKey, publicKey: bob.publicKey };
  const recipient = { me: "bob", peer: "alice", secret: bob.privateKey, publicKey: alice.publicKey };
  const content = { text: "Hello 🔒", image: "data:image/png;base64,AA==" };
  const box = sealMessage(sender, content);
  const row = { senderId: sender.me, receiverId: sender.peer, box };
  assert.deepEqual(openMessage(sender, row), content);
  assert.deepEqual(openMessage(recipient, row), content);
  assert.notEqual(sealMessage(sender, content).nonce, box.nonce);
  assert.throws(() => openMessage({ ...recipient, secret: sodium.crypto_box_keypair().privateKey }, row));
  assert.throws(() => openMessage(recipient, { ...row, senderId: "bob", receiverId: "alice" }));
  const replacement = box.ciphertext[0] === "A" ? "B" : "A";
  assert.throws(() => openMessage(recipient, { ...row, box: { ...box, ciphertext: replacement + box.ciphertext.slice(1) } }));
});
