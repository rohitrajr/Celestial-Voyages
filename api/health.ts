import {
  BUSINESS_INQUIRY_EMAIL,
  getFirebaseDatabaseId,
  getFirebaseProjectId,
  sendJson,
  type VercelReq,
  type VercelRes,
} from './_lib';

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    return;
  }
  const projectId = getFirebaseProjectId();
  sendJson(res, 200, {
    ok: true,
    emailConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    firebaseConfigured: Boolean(projectId),
    firebaseProjectId: projectId || null,
    firebaseDatabaseId: getFirebaseDatabaseId(),
    adminEmail: BUSINESS_INQUIRY_EMAIL,
  });
}
