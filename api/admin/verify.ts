import { sendJson, verifyAdminRequest, type VercelReq, type VercelRes } from '../_lib';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { authorized: false, error: 'Method not allowed.' });
    return;
  }
  const check = await verifyAdminRequest(req);
  if (!check.ok) {
    sendJson(res, check.status, { authorized: false, error: check.error });
    return;
  }
  sendJson(res, 200, { authorized: true, email: check.email, uid: check.uid });
}
