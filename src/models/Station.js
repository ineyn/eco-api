import mongoose from 'mongoose';

// Станція моніторингу якості повітря
const stationSchema = new mongoose.Schema(
  {
    station_id: { type: String, required: [true, "Поле station_id обов'язкове"], unique: true, trim: true },
    name: { type: String, trim: true },
    city: { type: String, required: [true, "Поле city обов'язкове"], trim: true },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    timezone: { type: String, default: 'Europe/Kyiv' },
    // чисельність населення населеного пункту (для оцінки впливу на здоров'я)
    population: { type: Number, min: 0 },
    // тип населеного пункту: місто, селище, село
    settlement_type: { type: String, enum: ['city', 'town', 'village'], default: 'city' },
    pollutants: { type: [String], default: ['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'CO'] },
  },
  { timestamps: true }
);

export default mongoose.model('Station', stationSchema);
