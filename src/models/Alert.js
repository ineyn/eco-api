import mongoose from 'mongoose';

// Подія перевищення нормативу (K = C / ГДК > 1)
const alertSchema = new mongoose.Schema(
  {
    station_id: { type: String, required: true },
    year: Number,
    pollutant: { type: String, required: true },
    period: { type: String, enum: ['hour', 'day', '8h'], required: true },
    time: { type: Date, required: true }, // година або початок доби (UTC)
    date: String, // місцева дата
    value: Number,
    norm: Number,
    norm_type: String, // 'ГДК м.р.' / 'ГДК с.д.'
    unit: String,
    ratio: Number, // кратність K
    source: String,
  },
  { collection: 'alerts', timestamps: true }
);

alertSchema.index({ station_id: 1, year: 1, pollutant: 1, time: 1 });

export default mongoose.model('Alert', alertSchema);
