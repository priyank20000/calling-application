import { Router } from 'express';
import { getCallHistory, getCallChat, getHealth } from '../controllers/callHistoryController.js';
import { getDmConversations, getDmThread } from '../controllers/dmController.js';

const router = Router();

router.get('/health', getHealth);
router.get('/calls/:username', getCallHistory);
router.get('/calls/:username/chat/:callId', getCallChat);
router.get('/dm/conversations', getDmConversations);
router.get('/dm/thread/:username', getDmThread);

export default router;
