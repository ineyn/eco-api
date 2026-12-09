import express from 'express';
import * as ctrl from '../controllers/stationController.js';
import { validate } from '../middleware/validate.js';
import { statsQuerySchema, aqiQuerySchema, alertsQuerySchema, yearQuerySchema } from '../validation/ecoSchemas.js';

const router = express.Router();

router.get('/', ctrl.list);
router.get('/:stationId', ctrl.getOne);
router.get('/:stationId/stats', validate(statsQuerySchema, 'query'), ctrl.stats);
router.get('/:stationId/aqi', validate(aqiQuerySchema, 'query'), ctrl.aqi);
router.get('/:stationId/alerts', validate(alertsQuerySchema, 'query'), ctrl.alerts);
router.post('/:stationId/aggregate', validate(yearQuerySchema, 'query'), ctrl.aggregate);

export default router;
