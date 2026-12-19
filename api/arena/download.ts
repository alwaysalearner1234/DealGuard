import {
  HttpLikeRequest,
  HttpLikeResponse,
  handleArenaDownload,
} from '../../src/server/apiHandlers.ts';

export default async function handler(req: HttpLikeRequest, res: HttpLikeResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  await handleArenaDownload(req, res);
}
