import mongoose from 'mongoose';

export function connectDatabase(uri) {
  if (!uri) return;
  mongoose
    .connect(uri)
    .then(() => console.log('MongoDB connected'))
    .catch((err) =>
      console.warn('MongoDB unavailable; call history will not persist:', err.message)
    );
}
