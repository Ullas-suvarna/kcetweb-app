import { auth } from './firebase';

export const SEND_NOTIFICATION_API_URL =
  'https://kcet-password-reset.vercel.app/api/admin/send-notification';

export interface FcmNotificationPayload {
  id: string;
  title: string;
  message: string;
  type: string;
  actionType?: string;
  targetUserId?: string;
  targetUserEmail?: string;
  createdAtMillis?: number;
}

export const dispatchFcmNotification = async (
  notifPayload: FcmNotificationPayload
): Promise<void> => {
  try {
    const resolvedTargetUserId = (notifPayload.targetUserId || 'ALL').trim() || 'ALL';
    if (resolvedTargetUserId.toUpperCase() === 'ADMIN') {
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      console.warn('[FCM] Skipping push dispatch: no signed-in admin user.');
      return;
    }

    const idToken = await user.getIdToken(true);
    const res = await fetch(SEND_NOTIFICATION_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        notifId: notifPayload.id,
        title: notifPayload.title,
        message: notifPayload.message,
        type: notifPayload.type,
        actionType: notifPayload.actionType || 'NONE',
        targetUserId: resolvedTargetUserId,
        targetUserEmail: notifPayload.targetUserEmail || '',
        createdAtMillis: notifPayload.createdAtMillis ?? Date.now()
      })
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      console.warn(`[FCM] Push endpoint returned ${res.status}:`, errBody);
    }
  } catch (fcmErr) {
    console.warn('[FCM] Failed to call send-notification endpoint:', fcmErr);
  }
};
