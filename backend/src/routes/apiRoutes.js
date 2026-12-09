import { Router } from 'express';
import { getCallHistory, getHealth } from '../controllers/callHistoryController.js';

const router = Router();

router.get('/health', getHealth);
router.get('/calls/:username', getCallHistory);

export default router;
