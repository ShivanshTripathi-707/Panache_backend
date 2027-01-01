/** POST /team/login : the fixed team ID + password from .env, or a faculty with Team Panel permission. */
import env from '../../config/env.js';
import panelLogin from '../../services/panelLogin.js';

export const login = panelLogin({ role: 'team', permission: 'canAccessTeamPanel', module: 'TEAM', fixed: () => env.team });
