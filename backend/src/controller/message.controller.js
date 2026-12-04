import { notifyRecipient } from "../lib/push.js";
import Friendship, { involving, otherId, pairId } from "../models/friendship.model.js";
import User from "../models/user.model.js";
import Message from "../models/message.model.js";

import cloudinary from "../lib/cloudinary.js";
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
    const { text, image } = req.body;
    const { id: receiverId } = req.params;
    const senderId = req.user._id;

    if (!await Friendship.exists({ _id: pairId(senderId, receiverId), status: "accepted" })) {
      return res.status(403).json({ message: "Become friends before sending messages." });
    }

    let imageUrl;
    if (image) {
      // Upload base64 image to cloudinary
      const uploadResponse = await cloudinary.uploader.upload(image);
      imageUrl = uploadResponse.secure_url;
    }

    const newMessage = new Message({
      senderId,
      receiverId,
      text,
      image: imageUrl,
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