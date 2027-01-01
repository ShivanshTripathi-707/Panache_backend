/** POST /admin/login : the fixed admin ID + password from .env. */
import env from '../../config/env.js';
import safeEqual from '../../utils/safeEqual.js';
import audit from '../../utils/audit.js';
import { sign } from '../../middleware/auth.js';
import { fail, reset } from '../../middleware/rateLimiter.js';

export const login = async (req, res, next) => {
  try {
    const okId = env.admin.id && safeEqual(req.body?.id || '', env.admin.id);
    const okPassword = safeEqual(req.body?.password || '', env.admin.password || '');

    if (okId && okPassword) {
      await reset(req);
      sign(res, { role: 'admin' });
      audit(req, { module: 'ADMIN', action: 'LOGIN', targetType: 'Panel', targetLabel: 'ADMIN PANEL' }, { actorRole: 'admin', actorName: env.admin.id });
      return res.json({ ok: true });
    }
    await fail(req, res, 'Incorrect ID or password.');
  } catch (e) {
    next(e);
  }
};
