import express from 'express';
import { loadNorm, NORM_NAMES } from '../eco/norms/index.js';

const router = express.Router();

// Довідники нормативів: GET /norms, GET /norms/:name
router.get('/', (req, res) => res.json({ success: true, data: NORM_NAMES }));
router.get('/:name', (req, res) => {
  const norm = loadNorm(req.params.name);
  if (!norm) return res.status(404).json({ success: false, error: `Довідник ${req.params.name} не знайдено` });
  res.json({ success: true, data: norm });
});

export default router;
