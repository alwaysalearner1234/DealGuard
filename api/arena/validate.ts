import {
  HttpLikeRequest,
  HttpLikeResponse,
  handleArenaValidate,
} from '../../src/server/apiHandlers.ts';

export default function handler(req: HttpLikeRequest, res: HttpLikeResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  handleArenaValidate(req, res);
}
