# Deployment & Operations Guide

Your project is organized into three **standalone** folders:
- `client/` — Customer Storefront (Vite + React static build)
- `admin/` — Admin & Technician Console (Vite + React static build)
- `backend/` — Central Node.js + Express REST API + PostgreSQL 16 migrations & seeds

Choose any of the three deployment options below.

---

## Option 1: Linux VPS / Cloud Server (Ubuntu + PostgreSQL 16 + PM2 + Nginx + HTTPS)

### 1. Server Prerequisites
```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs postgresql postgresql-contrib nginx certbot python3-certbot-nginx
sudo npm install -g pm2
```

### 2. Create PostgreSQL 16 Database
```bash
sudo -u postgres psql -c "CREATE USER nilepixel WITH PASSWORD 'STRONG_DB_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE mobile_commerce OWNER nilepixel;"
```

### 3. Build & Start Backend (`backend/`)
```bash
git clone https://github.com/ararsogx/mobile-repair-e-commerce.git /var/www/nilepixel
cd /var/www/nilepixel/backend
npm ci
cp ../.env.example .env
# Edit .env with your production DATABASE_URL, SESSION_SECRET, CSRF_SECRET,
# STOREFRONT_URL, ADMIN_URL, COOKIE_SECURE=true, Telebirr/CBE, Cloudinary, SMTP
nano .env

npm run build
npm run migrate:up
# Optional: seed initial roles, sample products, and repair pricing
npm run seed

pm2 start dist/server.js --name nilepixel-api
pm2 save && pm2 startup
```

### 4. Build Frontends (`client/` and `admin/`)
```bash
# Client Storefront
cd /var/www/nilepixel/client
npm ci
VITE_API_BASE_URL=https://api.yourdomain.com/api/v1 npm run build

# Admin Console
cd /var/www/nilepixel/admin
npm ci
VITE_API_BASE_URL=https://api.yourdomain.com/api/v1 npm run build
```

### 5. Configure Nginx Reverse Proxy & SSL
Create `/etc/nginx/sites-available/nilepixel.conf`:
```nginx
server {
    server_name yourdomain.com www.yourdomain.com;
    root /var/www/nilepixel/client/dist;
    index index.html;
    location / { try_files $uri $uri/ /index.html; }
}

server {
    server_name admin.yourdomain.com;
    root /var/www/nilepixel/admin/dist;
    index index.html;
    location / { try_files $uri $uri/ /index.html; }
}

server {
    server_name api.yourdomain.com;
    client_max_body_size 5M;
    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
Enable and issue free HTTPS certificates:
```bash
sudo ln -s /etc/nginx/sites-available/nilepixel.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com -d admin.yourdomain.com -d api.yourdomain.com
```

---

## Option 2: cPanel Hosting Deployment

> **Database Note:** Most shared cPanel plans only include MySQL or older PostgreSQL. If your cPanel host does not provide **PostgreSQL 16**, create a free PostgreSQL 16 database on **https://neon.tech** and paste its `DATABASE_URL` into your backend environment variables.

### 1. Build Locally Before Uploading
Run on your computer:
```powershell
# Client Storefront
cd client
$env:VITE_API_BASE_URL="https://api.yourdomain.com/api/v1"
npm.cmd run build

# Admin Console
cd ../admin
$env:VITE_API_BASE_URL="https://api.yourdomain.com/api/v1"
npm.cmd run build

# Backend API
cd ../backend
npm.cmd run build
```

### 2. Deploy `client/` and `admin/` on cPanel
1. In cPanel → **Domains**, ensure `yourdomain.com` (Storefront) and `admin.yourdomain.com` (Admin) have separate document roots (e.g. `public_html` and `public_html/admin`).
2. Upload the contents of `client/dist/` into `public_html/`.
3. Upload the contents of `admin/dist/` into `public_html/admin/`.
4. Create a `.htaccess` file inside **both** `public_html/` and `public_html/admin/` for React Router SPA routing:
   ```apache
   <IfModule mod_rewrite.c>
     RewriteEngine On
     RewriteBase /
     RewriteRule ^index\.html$ - [L]
     RewriteCond %{REQUEST_FILENAME} !-f
     RewriteCond %{REQUEST_FILENAME} !-d
     RewriteRule . /index.html [L]
   </IfModule>
   ```

### 3. Deploy `backend/` on cPanel (Setup Node.js App)
1. Upload the `backend/` folder (excluding `node_modules/`) to `/home/<cpanel_user>/nilepixel-backend` via cPanel File Manager or SFTP.
2. In cPanel → **Setup Node.js App** → **Create Application**:
   - **Node.js version**: `20.x` (or `22.x`)
   - **Application mode**: `Production`
   - **Application root**: `nilepixel-backend`
   - **Application URL**: `api.yourdomain.com`
   - **Application startup file**: `dist/server.js`
3. Add all Environment Variables (`NODE_ENV=production`, `COOKIE_SECURE=true`, `DATABASE_URL`, `SESSION_SECRET`, `CSRF_SECRET`, `STOREFRONT_URL`, `ADMIN_URL`, `BUSINESS_CURRENCY=ETB`, `TELEBIRR_MANUAL_PHONE`, `CBE_ACCOUNT_NUMBER`, etc.).
4. Click **Run NPM Install** in the cPanel Node.js App panel.
5. Open cPanel **Terminal** (or SSH), enter the Node virtual environment, and run migrations:
   ```bash
   cd ~/nilepixel-backend
   npm run migrate:up
   # Optional initial demo seed:
   npm run seed
   ```
6. Click **Restart** in cPanel **Setup Node.js App** and verify `https://api.yourdomain.com/api/v1/health`.

---

## Option 3: Vercel (`client/` & `admin/`) + Render / Neon (`backend/` & PostgreSQL 16)

1. **PostgreSQL 16**: Create a database on **https://neon.tech** (or Render Postgres).
2. **Backend (`backend/`) on Render**:
   - Build Command: `cd backend && npm install && npm run build`
   - Start Command: `cd backend && npm run migrate:up && npm run start`
   - Set `DATABASE_URL`, `STOREFRONT_URL`, `ADMIN_URL`, `COOKIE_SECURE=true`, `NODE_ENV=production`, `SESSION_SECRET`, `CSRF_SECRET`.
3. **Frontends (`client/` & `admin/`) on Vercel**:
   - Import the repo twice with **Root Directory** = `client` and **Root Directory** = `admin`.
   - Set `VITE_API_BASE_URL=https://<your-render-api>.onrender.com/api/v1` on both.

---

## Post-Deployment Security Checklist
- Set `COOKIE_SECURE=true` and `NODE_ENV=production`.
- Rotate `SESSION_SECRET`, `CSRF_SECRET`, and the seeded `admin@nilepixel.et` password immediately.
- Schedule automated daily `pg_dump` backups with off-site retention.
