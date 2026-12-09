import express from 'express';
import * as ctrl from '../controllers/burdenController.js';
import { validate } from '../middleware/validate.js';
import { burdenInputSchema } from '../eco/burden89/schema.js';
import { burdenDefaultsQuerySchema } from '../validation/ecoSchemas.js';

const router = express.Router();

router.get('/defaults', validate(burdenDefaultsQuerySchema, 'query'), ctrl.defaults);
router.post('/', validate(burdenInputSchema, 'body'), ctrl.calculate);

export default router;
