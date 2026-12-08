import { notifyRecipient } from "../lib/push.js";
import Friendship, { involving, otherId, pairId } from "../models/friendship.model.js";
import User from "../models/user.model.js";
import Message from "../models/message.model.js";

import { room, io } from "../lib/socket.js";

// to show usersin the sidebar 
export const getUsersForSidebar = async (req, res) => {
  try {
    const loggedInUserId = req.user._id;
    const rows = await Friendship.find({ ...involving(loggedInUserId), status: "accepted" });
    const filteredUsers = await User.find({ _id: { $in: rows.map(row => otherId(row, loggedInUserId)) } }).select("username fullname profilePic");

    res.status(200).json(filteredUsers);
  } catch (error) {
    console.error("Error in getUsersForSidebar: ", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
};

// to get previous messages with the usese here we use 2 kinds of messages one i sent and u r the reciever and 2 u sent and i am the reciever 
export const getMessages = async (req, res) => {
  try {
    const { id: userToChatId } = req.params;
    const myId = req.user._id;

    const messages = await Message.find({
      $or: [
        { senderId: myId, receiverId: userToChatId },
        { senderId: userToChatId, receiverId: myId },
      ],
    });

    res.status(200).json(messages);
  } catch (error) {
    console.log("Error in getMessages controller: ", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
};

// to sendmessage to a specific user 
export const sendMessage = async (req, res) => {
  try {
    const { box } = req.body;
    const { id: receiverId } = req.params;
    const senderId = req.user._id;

    if (!await Friendship.exists({ _id: pairId(senderId, receiverId), status: "accepted" })) {
      return res.status(403).json({ message: "Become friends before sending messages." });
    }

    if (Object.keys(req.body).length !== 1 || !box || box.version !== 1 ||
        typeof box.nonce !== "string" || !/^[0-9a-f]{48}$/.test(box.nonce) ||
        typeof box.ciphertext !== "string" || box.ciphertext.length < 24 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(box.ciphertext) || box.ciphertext.length % 4 !== 0) {
      return res.status(400).json({ message: "Encrypted messages are required. Refresh Chatty and try again." });
    }
    if (!req.user.boxKey || !await User.exists({ _id: receiverId, boxKey: { $type: "string" } })) {
      return res.status(409).json({ message: "Both accounts must set up message encryption." });
    }
    const newMessage = new Message({
      senderId, receiverId, box: { version: 1, nonce: box.nonce, ciphertext: box.ciphertext },
    });

    await newMessage.save();
    io.to(room(receiverId)).emit("newMessage", newMessage);

    res.status(201).json(newMessage);
    notifyRecipient(receiverId, req.user.fullname).catch(() => console.warn("Could not queue push notifications"));
  } catch (error) {
    console.log("Error in sendMessage controller: ", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
};