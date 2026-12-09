import mongoose from 'mongoose';

// Добові агрегати за місцевою добою Europe/Kyiv (колекція daily_stats)
const dailyStatSchema = new mongoose.Schema(
  {
    station_id: { type: String, required: true },
    year: { type: Number, required: true },
    date: { type: String, required: true }, // місцева дата YYYY-MM-DD
    day_start: { type: Date, required: true }, // початок місцевої доби в UTC
    pollutant: { type: String, required: true },
    unit: String,
    mean: Number, // середнє за дійсними годинами
    min: Number,
    max: Number, // максимальне годинне значення
    hours: Number, // кількість дійсних годин
    hours_in_day: Number, // 23, 24 або 25 (перехід на літній / зимовий час)
    complete: Boolean, // hours >= 18
    max8h: Number, // максимальне ковзне 8-годинне середнє (CO, O3)
  },
  { collection: 'daily_stats', timestamps: false }
);

dailyStatSchema.index({ station_id: 1, pollutant: 1, date: 1 }, { unique: true });

export default mongoose.model('DailyStat', dailyStatSchema);
