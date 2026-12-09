// Окрема база для тестів, щоб не зачіпати робочі дані
export const TEST_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/ecological_monitoring_test';
