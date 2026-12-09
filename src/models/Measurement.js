import mongoose from 'mongoose';

// Значення однієї речовини в годинному вимірюванні
const pollutantValueSchema = new mongoose.Schema(
  {
    pollutant: { type: String, enum: ['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'CO'], required: true },
    value: { type: Number, required: true }, // в одиницях зберігання (мкг/м3, CO - мг/м3)
    unit: { type: String, required: true },
    raw_value: Number, // значення від сенсора до перерахунку
    raw_unit: String,
    // valid - враховується в агрегатах, suspect / invalid - ні (але зберігається)
    quality: { type: String, enum: ['valid', 'suspect', 'invalid'], default: 'valid' },
    reason: String,
  },
  { _id: false }
);

// Годинне вимірювання станції (сирий ряд з позначками якості)
const measurementSchema = new mongoose.Schema(
  {
    station_id: { type: String, required: true, trim: true },
    measured_at: { type: Date, required: true }, // UTC
    pollutants: { type: [pollutantValueSchema], default: [] },
    source: { type: String, enum: ['generator', 'SaveEcoBot', 'OpenAQ', 'manual'], default: 'generator' },
  },
  { timestamps: false }
);

measurementSchema.index({ station_id: 1, measured_at: 1 }, { unique: true });

export default mongoose.model('Measurement', measurementSchema);
