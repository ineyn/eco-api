import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import airQualityRoutes from './routes/airQualityRoutes.js';
import waterQualityRoutes from './routes/waterQualityRoutes.js';
import stationRoutes from './routes/stationRoutes.js';
import burdenRoutes from './routes/burdenRoutes.js';
import normRoutes from './routes/normRoutes.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// логування запитів
app.use((req, res, next) => {
  if (process.env.NODE_ENV !== 'test') {
    console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl}`);
  }
  next();
});

app.get('/api/v1', (req, res) => {
  res.json({
    success: true,
    message: 'Eco Monitoring API працює',
    endpoints: ['/api/v1/air-quality', '/api/v1/water-quality', '/api/v1/stations', '/api/v1/burden', '/api/v1/norms'],
  });
});

app.use('/api/v1/air-quality', airQualityRoutes);
app.use('/api/v1/water-quality', waterQualityRoutes);
app.use('/api/v1/stations', stationRoutes);
app.use('/api/v1/burden', burdenRoutes);
app.use('/api/v1/norms', normRoutes);

// 404 для неіснуючих маршрутів
app.use((req, res) => {
  res.status(404).json({ success: false, error: `Маршрут ${req.method} ${req.originalUrl} не існує` });
});

app.use(errorHandler);

export default app;
