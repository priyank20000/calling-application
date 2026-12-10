import mongoose from 'mongoose';

const directMessageSchema = new mongoose.Schema({
  from: { type: String, required: true, index: true },
  to: { type: String, required: true, index: true },
  text: { type: String, required: true, maxlength: 500 },
  // Snapchat-style: every message self-destructs after 24 hours.
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  replyTo: {
    id: { type: String },
    senderName: { type: String },
    text: { type: String }
  },
  readAt: { type: Date }
}, { timestamps: true });

export default mongoose.model('DirectMessage', directMessageSchema);
