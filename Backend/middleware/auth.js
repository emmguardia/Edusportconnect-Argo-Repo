import { createHash } from 'crypto';
import jwt from 'jsonwebtoken';
import { getPool } from '../config/database.js';

/** Empreinte du mot de passe mise dans le jeton : le changer coupe les sessions ouvertes. */
export const passwordTag = (hash) => createHash('sha256').update(hash).digest('hex').slice(0, 16);

function extractToken(req) {
  // cookie prioritaire (httpOnly), fallback header Authorization
  if (req.cookies?.['__Host-token']) return req.cookies['__Host-token'];
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7);
  return null;
}

export async function requireAdmin(req, res, next) {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ error: 'Non authentifié' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'Session invalide ou expirée' });
  }

  try {
    // Le jeton vit 7 jours : on vérifie que le compte existe encore, avec le même mot de passe.
    const [rows] = await getPool().execute('SELECT id, email, name, password FROM admin WHERE id = ? LIMIT 1', [payload.id]);
    if (!rows.length || passwordTag(rows[0].password) !== payload.pwd) {
      return res.status(401).json({ error: 'Session invalide ou expirée' });
    }
    req.admin = { id: rows[0].id, email: rows[0].email, name: rows[0].name };
    next();
  } catch (err) {
    next(err);
  }
}
