import { useState } from "react";
import { recoveryCode, restoreCode } from "../lib/chatKeys";

export default function EncryptionSettings({ userId }) {
  const [shown, setShown] = useState("");
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("");
  async function handle(reveal) {
    setStatus("");
    try {
      if (reveal) setShown(await recoveryCode(userId));
      else {
        await restoreCode(userId, input);
        setInput("");
        setStatus("Key restored. You can open your encrypted chats.");
      }
    } catch (error) {
      setStatus(error.response?.data?.message || error.message);
    }
  }
  return (
    <section className="space-y-2">
      <h2 className="font-semibold text-lg">Message encryption</h2>
      <p>Save your recovery code in a password manager before clearing browser data. Anyone with the code can decrypt your messages.</p>
      <button className="btn btn-sm" onClick={() => shown ? setShown("") : handle(true)}>{shown ? "Hide" : "Show"} recovery code</button>
      {shown && <code className="block break-all select-all">{shown}</code>}
      <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); handle(false); }}>
        <input className="input input-bordered input-sm" aria-label="Recovery code from your original device" placeholder="Recovery code from original device" type="password" autoComplete="off" value={input} onChange={e => setInput(e.target.value)} />
        <button disabled={!input} className="btn btn-sm">Restore on this device</button>
      </form>
      <p role="status">{status}</p>
    </section>
  );
}
