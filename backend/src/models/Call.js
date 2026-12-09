import mongoose from 'mongoose';

const callSchema = new mongoose.Schema({
  caller: { type: String, required: true },
  receiver: { type: String, required: true },
  status: { type: String, enum: ['completed', 'missed', 'rejected'], required: true },
  startedAt: { type: Date },
  endedAt: { type: Date, default: Date.now },
  durationSeconds: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model('Call', callSchema);
