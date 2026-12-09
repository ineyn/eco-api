import mongoose from 'mongoose';

async function connectDB(uri) {
  await mongoose.connect(uri);
  console.log(`MongoDB підключено: ${mongoose.connection.host}/${mongoose.connection.name}`);
}

export default connectDB;
