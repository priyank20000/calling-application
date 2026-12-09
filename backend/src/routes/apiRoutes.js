import { Router } from 'express';
import { getCallHistory, getCallChat, getHealth } from '../controllers/callHistoryController.js';

const router = Router();

router.get('/health', getHealth);
router.get('/calls/:username', getCallHistory);
router.get('/calls/:username/chat/:callId', getCallChat);

export default router;
