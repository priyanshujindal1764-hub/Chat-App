import { conversation } from "../lib/chatKeys";
import { openMessage } from "../lib/messageBox";
import { useChatStore } from "../store/useChatStore";
import { useEffect, useRef, useMemo, useState } from "react";

import ChatHeader from "./ChatHeader";
import MessageInput from "./MessageInput";
import MessageSkeleton from "./skeletons/MessageSkeleton";
import { useAuthStore } from "../store/useAuthStore";
import { formatMessageTime } from "../lib/utils";

function MessageBody({ message, context }) {
  const content = useMemo(() => {
    if (!message.box) return message;
    if (!context) return { text: "Encrypted message · key required" };
    try {
      return openMessage(context, message);
    } catch {
      return { text: "Unable to verify this encrypted message." };
    }
  }, [message, context]);
  return <div className="chat-bubble flex flex-col">
    {!message.box && <small>Earlier message · unencrypted</small>}
    {content.image && <img src={content.image} alt="Attachment" className="sm:max-w-[200px] rounded-md mb-2" />}
    {content.text && <p>{content.text}</p>}
  </div>;
}

const ChatContainer = () => {
  const {
    messages,
    getMessages,
    isMessagesLoading,
    selectedUser,
    subscribeToMessages,
    unsubscribeFromMessages,
  } = useChatStore();
  const { authUser } = useAuthStore();
  const [context, setContext] = useState(null);
  const [keyError, setKeyError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (selectedUser.readOnly) return;
    let current = true;
    setContext(null);
    setKeyError("");
    conversation(authUser._id, selectedUser._id).then(keys => {
      if (current) setContext(keys);
    }).catch(error => {
      if (current) setKeyError(error.response?.data?.message || error.message);
    });
    return () => { current = false; };
  }, [authUser._id, selectedUser._id, selectedUser.readOnly, attempt]);
  const messageEndRef = useRef(null);

  useEffect(() => {
    getMessages(selectedUser._id);

    subscribeToMessages();

    return () => unsubscribeFromMessages();
  }, [selectedUser._id, getMessages, subscribeToMessages, unsubscribeFromMessages]);

  useEffect(() => {
    if (messageEndRef.current && messages) {
      messageEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const composer = selectedUser.readOnly
    ? <p className="p-3 text-sm text-center">Add @{selectedUser.username} as a friend to send new messages.</p>
    : context ? <div>
      <details className="px-4 text-xs">
        <summary>Verify encryption</summary>
        <p>Compare this code with your friend in person or on a call. Both devices should show the same code.</p>
        <code className="break-words">{context.fingerprint}</code>
      </details>
      <MessageInput context={context} />
    </div> : <div className="p-3 text-sm" role="status">
      {keyError || "Preparing encrypted chat…"}
      {keyError && <button className="btn btn-xs ml-2" onClick={() => setAttempt(v => v + 1)}>Retry</button>}
    </div>;

  if (isMessagesLoading) {
    return (
      <div className="flex-1 flex flex-col overflow-auto">
        <ChatHeader />
        <MessageSkeleton />
        {composer}
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-auto">
      <ChatHeader />

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message) => (
          <div
            key={message._id}
            className={`chat ${message.senderId === authUser._id ? "chat-end" : "chat-start"}`}
            ref={messageEndRef}
          >
            <div className=" chat-image avatar">
              <div className="size-10 rounded-full border">
                <img
                  src={
                    message.senderId === authUser._id
                      ? authUser.profilePic || "/avatar.png"
                      : selectedUser.profilePic || "/avatar.png"
                  }
                  alt="profile pic"
                />
              </div>
            </div>
            <div className="chat-header mb-1">
              <time className="text-xs opacity-50 ml-1">
                {formatMessageTime(message.createdAt)}
              </time>
            </div>
            <MessageBody message={message} context={context} />
          </div>
        ))}
      </div>

      {composer}
    </div>
  );
};
export default ChatContainer;