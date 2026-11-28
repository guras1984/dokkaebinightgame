// what the game needs to show the login button
import { json } from '../../lib/auth.js';
export const onRequestGet = ({ env }) => json({ clientId: env.GOOGLE_CLIENT_ID || '', dev: env.DEV_LOGIN === '1' });
