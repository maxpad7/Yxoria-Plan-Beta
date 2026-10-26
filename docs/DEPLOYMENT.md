# Déploiement Yxoria Plan sur Infomaniak

## Pré-requis

- Un hébergement Infomaniak Cloud Server / Managed Cloud (Node.js 20+)
- Une base MySQL Infomaniak créée dans le Manager
- (Optionnel) Une adresse e-mail Infomaniak pour l'envoi SMTP

## 1. Variables d'environnement (OBLIGATOIRE)

Dans le panel Infomaniak (ou un fichier `.env` à la racine), définissez :

| Variable | Valeur attendue |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `mysql://user:pass@host:3306/yxoria_plan` |
| `JWT_SECRET` | clé aléatoire de 64+ caractères |
| `VITE_API_URL` | `https://votre-domaine.ch/api` (avant le build) |
| `PORT` | fourni par Infomaniak |
| `APP_BASE_URL` | `https://votre-domaine.ch` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | si reset mot de passe souhaité |

Sans `DATABASE_URL` et `JWT_SECRET`, le serveur **refuse de démarrer** en production.

## 2. Procédure de déploiement

```bash
# 1. Installer les dépendances
npm install

# 2. Générer le client Prisma
npx prisma generate --schema server/prisma/schema.prisma

# 3. Construire le client et le serveur
npm run build

# 4. Créer les tables MySQL (base VIERGE)
npm run prisma:deploy
#  ou : npx prisma migrate deploy --schema server/prisma/schema.prisma

# 5. Démarrer le serveur (sert React + API sur le même port)
npm start
```

## 3. Architecture du déploiement

```
npm start
  └─ node server/dist/index.js
       ├─ API JSON sur /api/*
       └─ Fichiers statiques React sur /* (depuis client/dist)
```

Un seul service Node.js sert l'API ET l'interface React. Aucun hébergement statique séparé nécessaire.

## 4. Structure du ZIP à téléverser

**À inclure :**
- `package.json`, `package-lock.json`
- `server/` (src, prisma, tsconfig, package.json, eslint)
- `client/` (src, index.html, vite.config, tsconfig*, tailwind, postcss, package.json, eslint)
- `.env.production.example` (pour référence)

**À exclure :**
- `node_modules/` (recréé par `npm install`)
- `client/dist/` et `server/dist/` (recréés par `npm run build`)
- `.env` (variables dans le panel Infomaniak)
- `backups/`, `.bolt/`, `docs/`, `public/Yxoria_Plan*.png`
- `*.tsbuildinfo`

## 5. Première connexion

Le compte admin de test (`maxpad7.officiel@gmail.com`) **n'est plus créé en production**.
Créez votre premier utilisateur via la page d'inscription, puis passez-le admin directement dans MySQL :

```sql
UPDATE users SET role = 'admin' WHERE email = 'votre@email.ch';
```

## 6. Sauvegardes automatiques

Disponible dans l'app (page Réglages). Les fichiers ZIP sont stockés dans `backups/`.
En production sur Infomaniak, vérifiez que ce dossier est **persistant** et **non écrasé** à chaque redéploiement.
