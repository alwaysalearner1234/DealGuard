import {
  HttpLikeRequest,
  HttpLikeResponse,
  handleTriageBatch,
} from '../../src/server/apiHandlers.ts';

export default async function handler(req: HttpLikeRequest, res: HttpLikeResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  await handleTriageBatch(req, res);
}
