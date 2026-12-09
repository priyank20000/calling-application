import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema({
  callId: { type: String, required: true, index: true },
  sender: { type: String, required: true },
  text: { type: String, required: true, maxlength: 500 },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('ChatMessage', chatMessageSchema);
