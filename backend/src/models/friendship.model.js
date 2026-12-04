import mongoose from "mongoose";

const participant = { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true };
const friendshipSchema = new mongoose.Schema({
  _id: String,
  sender: participant,
  recipient: participant,
  status: { type: String, enum: ["pending", "accepted"], default: "pending" },
});

export const pairId = (a, b) => [String(a), String(b)].sort().join(":");
export const involving = id => ({ $or: [{ sender: id }, { recipient: id }] });
export const otherId = (row, id) => String(row.sender) === String(id) ? row.recipient : row.sender;
export default mongoose.model("Friendship", friendshipSchema);
