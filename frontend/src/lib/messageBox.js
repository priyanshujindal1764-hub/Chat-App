import sodium from "libsodium-wrappers";

const base64 = () => sodium.base64_variants.ORIGINAL;

export function sealMessage(context, content) {
  const { me, peer, secret, publicKey } = context;
  const nonce = sodium.randombytes_buf(sodium.crypto_box_NONCEBYTES);
  const payload = JSON.stringify({ from: me, to: peer, text: content.text, image: content.image });
  const ciphertext = sodium.crypto_box_easy(payload, nonce, publicKey, secret);
  return { version: 1, nonce: sodium.to_hex(nonce), ciphertext: sodium.to_base64(ciphertext, base64()) };
}

export function openMessage(context, row) {
  const { me, peer, secret, publicKey } = context;
  const { box, senderId, receiverId } = row;
  if (box.version !== 1) throw new Error("Unsupported encrypted message");
  const bytes = sodium.crypto_box_open_easy(sodium.from_base64(box.ciphertext, base64()),
    sodium.from_hex(box.nonce), publicKey, secret);
  const payload = JSON.parse(sodium.to_string(bytes));
  if (payload.from !== senderId || payload.to !== receiverId ||
      !((senderId === me && receiverId === peer) || (senderId === peer && receiverId === me)) ||
      typeof payload.text !== "string" || (payload.image != null &&
        (typeof payload.image !== "string" || !/^data:image\/[\w.+-]+;base64,/.test(payload.image)))) {
    throw new Error("Invalid encrypted message");
  }
  return { text: payload.text, image: payload.image };
}
