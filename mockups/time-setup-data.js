// 시안용 봇 목록: 실제 봇 이름을 그대로 쓴다
import { BOT_LEVELS } from '../src/bot/levels.js';
import { botFor } from '../src/bot/bots.js';

export const BOTS_MOCK = BOT_LEVELS.map(({ elo }) => ({ elo, name: botFor(elo).name }));
