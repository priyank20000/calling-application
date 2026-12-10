import mongoose from 'mongoose';

const directMessageSchema = new mongoose.Schema({
  from: { type: String, required: true, index: true },
  to: { type: String, required: true, index: true },
  text: { type: String, required: true, maxlength: 500 }
}, { timestamps: true });

export default mongoose.model('DirectMessage', directMessageSchema);
