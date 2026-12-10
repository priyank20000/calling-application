import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema({
  callId: { type: String, required: true, index: true },
  sender: { type: String, required: true },
  text: { type: String, required: true, maxlength: 500 },
  createdAt: { type: Date, default: Date.now },
  // Snapchat-style: every message self-destructs after 24 hours.
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  replyTo: {
    id: { type: String },
    senderName: { type: String },
    text: { type: String }
  }
});

export default mongoose.model('ChatMessage', chatMessageSchema);
