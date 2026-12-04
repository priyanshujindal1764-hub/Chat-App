import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { axiosInstance } from "../lib/axios";
import { useAuthStore } from "../store/useAuthStore";
import { useChatStore } from "../store/useChatStore";

export default function Sidebar() {
  const { socket, authUser, onlineUsers } = useAuthStore();
  const { selectedUser, setSelectedUser } = useChatStore();
  const [tab, setTab] = useState("Friends");
  const [lists, setLists] = useState({ friends: [], received: [], sent: [] });
  const [history, setHistory] = useState([]);
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const input = useRef(null);

  useEffect(() => {
    let generation = 0;
    const refresh = async () => {
      const request = ++generation;
      try {
        const { data } = await axiosInstance.get("/friends");
        if (request !== generation) return;
        setLists(data);
        setError("");
        useAuthStore.setState({ onlineUsers: data.friends.filter(u => u.online).map(u => u._id) });
        const selected = useChatStore.getState().selectedUser;
        const friend = data.friends.find(u => u._id === selected?._id);
        if (selected?.readOnly && friend) setSelectedUser(friend);
      } catch {
        if (request === generation) setError("Could not load your friends.");
      } finally {
        if (request === generation) setLoading(false);
      }
    };
    refresh();
    socket?.on("connect", refresh);
    socket?.on("friendshipsChanged", refresh);
    socket?.on("presenceChanged", refresh);
    return () => {
      generation++;
      socket?.off("connect", refresh);
      socket?.off("friendshipsChanged", refresh);
      socket?.off("presenceChanged", refresh);
    };
  }, [socket, revision, setSelectedUser]);

  useEffect(() => {
    if (tab !== "History") return;
    const controller = new AbortController();
    axiosInstance.get("/friends/history", { signal: controller.signal })
      .then(({ data }) => setHistory(data))
      .catch(() => { if (!controller.signal.aborted) toast.error("Could not load chat history."); });
    return () => controller.abort();
  }, [tab]);

  async function act(path, body) {
    setBusy(true);
    try {
      await axiosInstance.post("/friends/requests" + path, body);
      if (!path) {
        setUsername("");
        toast.success("Friend request sent");
      }
    } catch (failure) {
      toast.error(failure.response?.data?.message || "Could not update the request.");
    } finally {
      setRevision(value => value + 1);
      setBusy(false);
    }
  }

  const contacts = tab === "History" ? history : lists.friends.filter(u => !onlineOnly || onlineUsers.includes(u._id));
  return (
    <aside className={`w-full md:w-80 shrink-0 border-r border-base-300 flex-col overflow-y-auto p-3 space-y-3 ${selectedUser ? "hidden md:flex" : "flex"}`}>
      <div className="flex justify-between items-center">
        <h2 className="font-semibold text-lg">Friends</h2>
        <button className="btn btn-primary btn-sm" onClick={() => { setTab("Requests"); requestAnimationFrame(() => input.current?.focus()); }}>Add friend</button>
      </div>
      <nav className="flex gap-1" aria-label="Contact lists">
        {["Friends", "Requests", "History"].map(name => (
          <button key={name} className={`btn btn-sm ${tab === name ? "btn-active" : "btn-ghost"}`} onClick={() => setTab(name)}>
            {name}{name === "Requests" && lists.received.length > 0 && ` (${lists.received.length})`}
          </button>
        ))}
      </nav>
      {error && <button className="btn btn-sm" onClick={() => setRevision(v => v + 1)}>{error} Retry</button>}
      <div key={tab} className="view-enter flex flex-col gap-3">
        {tab === "Requests" ? <>
          <form className="flex gap-1" onSubmit={e => { e.preventDefault(); act("", { username }); }}>
            <input ref={input} aria-label="Exact username" placeholder="Exact username" className="input input-bordered input-sm min-w-0 flex-1" required value={username} onChange={e => setUsername(e.target.value)} />
            <button disabled={busy || !username.trim()} className="btn btn-sm btn-primary">Send</button>
          </form>
          <p className="text-sm break-all">Your username <strong>{authUser.username}</strong></p>
          {["received", "sent"].map(group => (
            <section key={group}>
              <h3 className="font-medium capitalize">{group}</h3>
              {!lists[group].length && <p className="text-sm opacity-70">No {group} requests.</p>}
              {lists[group].map(peer => (
                <div key={peer._id} className="py-2 border-b border-base-300">
                  <p className="break-words">{peer.fullname} · @{peer.username}</p>
                  {(group === "received" ? ["accept", "decline"] : ["cancel"]).map(action =>
                    <button key={action} disabled={busy} onClick={() => act(`/${peer._id}/${action}`)} className="btn btn-xs mr-1 capitalize">{action}</button>
                  )}
                </div>
              ))}
            </section>
          ))}
        </> : <>
          {tab === "Friends" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="checkbox checkbox-sm" checked={onlineOnly} onChange={e => setOnlineOnly(e.target.checked)} />Show online only</label>}
          {contacts.map(peer => (
            <button key={peer._id} className="flex items-center gap-3 text-left hover:bg-base-200 rounded-lg p-2" onClick={() => setSelectedUser({ ...peer, readOnly: !lists.friends.some(f => f._id === peer._id) })}>
              <img src={peer.profilePic || "/avatar.png"} alt="" className="size-10 rounded-full object-cover" />
              <span className="min-w-0"><strong className="block truncate">{peer.fullname}</strong><small>@{peer.username}{onlineUsers.includes(peer._id) && " · Online"}</small></span>
            </button>
          ))}
          {!contacts.length && !error && <p className="text-sm opacity-70">{loading ? "Loading…" : tab === "History" ? "No previous conversations." : onlineOnly ? "No friends online." : "Add a friend to start chatting."}</p>}
        </>}
      </div>
    </aside>
  );
}
