const mongoose = require('mongoose');
const { getRequiredEnv } = require('./env');

const connectDB = async () => {
  try {
    const mongoUri = getRequiredEnv('MONGO_URI');
    const conn = await mongoose.connect(mongoUri);
    console.log(`[MongoDB Connected] Host: ${conn.connection.host}, Database: ${conn.connection.name}`);
  } catch (error) {
    console.error(`[MongoDB Connection Error] ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
