import mongoose from 'mongoose';

const callSchema = new mongoose.Schema({
  callId: { type: String, index: true },
  caller: { type: String, required: true },
  receiver: { type: String, required: true },
  participants: { type: [String], default: [] },
  status: { type: String, enum: ['completed', 'missed', 'rejected'], required: true },
  startedAt: { type: Date },
  endedAt: { type: Date, default: Date.now },
  durationSeconds: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model('Call', callSchema);
