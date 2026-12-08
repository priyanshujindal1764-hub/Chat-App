import { sealMessage } from "../lib/messageBox";
import { create } from "zustand";
import toast from "react-hot-toast";
import { axiosInstance } from "../lib/axios";
import { useAuthStore } from "./useAuthStore";

export const useChatStore = create((set, get) => ({
  messages: [],
  selectedUser: null,
  isMessagesLoading: false,

  getMessages: async (userId) => {
    set({ isMessagesLoading: true });
    try {
      const res = await axiosInstance.get(`/messages/${userId}`);
      if (get().selectedUser?._id === userId) set({ messages: res.data });
    } catch (error) {
      toast.error(error.response.data.message);
    } finally {
      if (get().selectedUser?._id === userId) set({ isMessagesLoading: false });
    }
  },
  sendMessage: async (messageData, context) => {
    const { selectedUser } = get();
    try {
      if (context?.peer !== selectedUser?._id || context?.me !== useAuthStore.getState().authUser?._id) {
        throw new Error("Reopen the conversation to send securely.");
      }
      const box = sealMessage(context, messageData);
      const res = await axiosInstance.post(`/messages/send/${selectedUser._id}`, { box });
      if (get().selectedUser?._id === selectedUser._id) set({ messages: [...get().messages, res.data] });
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
      throw error;
    }
  },

  subscribeToMessages: () => {
    const { selectedUser } = get();
    if (!selectedUser) return;

    const socket = useAuthStore.getState().socket;

    socket?.on("newMessage", (newMessage) => {
      const isMessageSentFromSelectedUser = newMessage.senderId === selectedUser._id;
      if (!isMessageSentFromSelectedUser) return;

      set({
        messages: [...get().messages, newMessage],
      });
    });
  },

  unsubscribeFromMessages: () => {
    const socket = useAuthStore.getState().socket;
    socket?.off("newMessage");
  },

  setSelectedUser: (selectedUser) => set({ selectedUser, ...(get().selectedUser?._id !== selectedUser?._id && { messages: [] }) }),
}));