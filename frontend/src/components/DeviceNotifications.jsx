import { useEffect, useState } from "react";
import { axiosInstance } from "../lib/axios";

const supported = window.isSecureContext && "serviceWorker" in navigator &&
  "PushManager" in window && "Notification" in window;

export default function DeviceNotifications() {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(true);
  const [registration, setRegistration] = useState(null);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!supported) return;
    let current = true;
    async function load() {
      await navigator.serviceWorker.register("/push-worker.js");
      const worker = await navigator.serviceWorker.ready;
      const subscription = await worker.pushManager.getSubscription();
      const active = subscription && (await axiosInstance.post("/push/status", { endpoint: subscription.endpoint })).data.enabled;
      if (current) {
        setRegistration(worker);
        setEnabled(Boolean(active));
      }
    }
    load().catch(() => {
      if (current) setFeedback("Could not load notification settings. Reopen Settings to retry.");
    }).finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, []);

  async function toggle() {
    setBusy(true);
    setFeedback("");
    try {
      if (!enabled && await Notification.requestPermission() !== "granted") {
        setFeedback("Allow notifications in your browser or device settings to receive alerts.");
        return;
      }
      let subscription = await registration.pushManager.getSubscription();
      if (enabled) {
        if (subscription) {
          await axiosInstance.post("/push/unsubscribe", { endpoint: subscription.endpoint });
          setEnabled(false);
          await subscription.unsubscribe();
        }
        setEnabled(false);
      } else {
        if (!subscription) {
          const { data } = await axiosInstance.get("/push/key");
          const key = Uint8Array.from(atob(data.publicKey.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
          subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        }
        await axiosInstance.post("/push/subscribe", subscription.toJSON());
        setEnabled(true);
      }
    } catch (error) {
      setFeedback(error.response?.data?.message || "Could not update notifications. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2 className="text-lg font-semibold">Message notifications</h2>
      <p className="text-sm text-base-content/70 mb-2">
        {supported ? "Get an alert on this device when a friend messages you." :
          "Push notifications are unavailable here. On iPhone or iPad, open Chatty from your Home Screen."}
      </p>
      {supported && <button className="btn btn-sm" disabled={busy || !registration} onClick={toggle}>
        {enabled ? "Turn off notifications" : "Enable notifications"}
      </button>}
      <p role="status" className="text-sm mt-1">{feedback}</p>
    </section>
  );
}
