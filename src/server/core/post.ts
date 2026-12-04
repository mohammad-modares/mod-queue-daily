import { reddit } from '@devvit/web/server';
import { formatDateLong, getTodayDateStr } from '../../shared/scoring';

export const createPost = async () => {
  const title = `Mod Queue Daily — ${formatDateLong(getTodayDateStr())}`;
  return await reddit.submitCustomPost({ title });
};
