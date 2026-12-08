import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';
import { signToken, signResetToken, verifyToken } from '../utils/jwt.js';
import { resolveRole, isUserActive } from '../utils/roles.js';
import { sendPasswordResetEmail } from '../lib/mail.js';
import { tryAliasLogin } from './user-aliases.js';

const router = Router();

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10);

interface RegisterBody {
  firstname: string;
  lastname: string;
  email: string;
  password: string;
}

router.post('/register', async (req: Request, res: Response) => {
  try {
    const { firstname, lastname, email, password } = req.body as RegisterBody;

const normalizedEmail = email.toLowerCase();

const adminEmails = [
  "maxpad7.officiel@gmail.com",
  "maxime.ding@edufr.ch",
  "maxipading@gmail.com",
];

const betaEmails = [
  "angela.giordano@edufr.ch",
  "alex.trian@edufr.ch",
  "time.sartoni@edufr.ch",
  "maxime.alt@edufr.ch",
  "floriane.moosmann@edufr.ch",
  "line.widmercomment@edufr.ch",
  "muriel.grand@edufr.ch",
  "valerie.guillaume@edufr.ch",
  "yxoria.test@gmail.com",
  "yann.sievers@edufr.ch",
  "audrey.struss@edufr.ch",
];

if (
  !adminEmails.includes(normalizedEmail) &&
  !betaEmails.includes(normalizedEmail)
) {
  return res.status(403).json({
    error: "Cette adresse email n'est pas autorisée à participer à la bêta."
  });
}

const role = adminEmails.includes(normalizedEmail)
  ? 'admin'
  : 'user';

    if (!firstname || !lastname || !email || !password) {
      return res.status(400).json({ error: 'Tous les champs sont obligatoires' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères' });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'Un compte existe déjà avec cet email' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        firstname,
        lastname,
        email,
        password_hash: passwordHash,
        role,
        is_active: true,
      },
    });

    const effectiveRole = resolveRole(user.email, user.role);

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: effectiveRole,
    });

    return res.status(201).json({
      token,
      user: {
        id: user.id,
        firstname: user.firstname,
        lastname: user.lastname,
        email: user.email,
        role: effectiveRole,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

interface LoginBody {
  email: string;
  password: string;
}

router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body as LoginBody;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email et mot de passe obligatoires' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // YP-37 : identifiant inconnu côté comptes principaux → tentative de connexion Alias.
      const aliasLogin = await tryAliasLogin(email, password);
      if (aliasLogin) return res.json(aliasLogin);
      return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
    }

    if (!isUserActive(user.email, user.is_active)) {
      return res.status(403).json({ error: 'Compte désactivé' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
    }

    const effectiveRole = resolveRole(user.email, user.role);

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: effectiveRole,
    });

    return res.json({
      token,
      user: {
        id: user.id,
        firstname: user.firstname,
        lastname: user.lastname,
        email: user.email,
        role: effectiveRole,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/logout', (_req: Request, res: Response) => {
  return res.json({ message: 'Déconnexion réussie' });
});

interface ForgotPasswordBody {
  email: string;
}

router.post('/forgot-password', async (req: Request, res: Response) => {
  try {
    const { email } = req.body as ForgotPasswordBody;

    if (!email) {
      return res.status(400).json({ error: 'Email obligatoire' });
    }

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return res.json({ message: 'Si un compte existe avec cet email, un lien de réinitialisation a été envoyé' });
    }

    const effectiveRole = resolveRole(user.email, user.role);

    const resetToken = signResetToken({
      userId: user.id,
      email: user.email,
      role: effectiveRole,
    });

    const appBaseUrl = process.env.APP_BASE_URL || process.env.VITE_API_URL?.replace('/api', '') || 'http://localhost:5173';
    const resetUrl = `${appBaseUrl}/reset-password?token=${resetToken}`;

    const sent = await sendPasswordResetEmail(user.email, resetUrl);

    if (!sent) {
      console.error(`[Forgot Password] Failed to send reset email to ${email}`);
    }

    return res.json({
      message: 'Si un compte existe avec cet email, un lien de réinitialisation a été envoyé',
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

interface ResetPasswordBody {
  token: string;
  password: string;
}

router.post('/reset-password', async (req: Request, res: Response) => {
  try {
    const { token, password } = req.body as ResetPasswordBody;

    if (!token || !password) {
      return res.status(400).json({ error: 'Token et mot de passe obligatoires' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères' });
    }

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      return res.status(401).json({ error: 'Token invalide ou expiré' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    await prisma.user.update({
      where: { id: payload.userId },
      data: { password_hash: passwordHash },
    });

    return res.json({ message: 'Mot de passe réinitialisé avec succès' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
