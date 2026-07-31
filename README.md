# Азия Портал

Полноценная клиент-серверная архитектура внутреннего портала.

## Стек

- **Бэкенд**: NestJS + Prisma ORM + PostgreSQL
- **Фронтенд**: React 19 + TypeScript + Vite + TailwindCSS
- **Авторизация**: JWT (Passport)
- **База данных**: PostgreSQL 16

## Структура

```
azia-service-portal/
├── backend/       # NestJS API
├── frontend/    # React SPA
└── legacy/        # Старый сайт (для справки и миграции)
```

## Подготовка

### 1. PostgreSQL

Установлен PostgreSQL 16. База данных и пользователь созданы:

- БД: `azia_service_portal`
- Пользователь: `azia_user`
- Пароль: `azia_password`

### 2. Бэкенд

```bash
cd backend
cp .env.example .env  # если нужно
npm install
npx prisma generate
npx prisma migrate dev
npm run start:dev
```

По умолчанию сервер запускается на `http://localhost:3000`.

Администратор создаётся автоматически при первом запуске:

- Email: `admin@azia.local`
- Пароль: `admin123`

### 3. Фронтенд

```bash
cd frontend
npm install
npm run dev
```

Откройте `http://localhost:5173`.

## Миграция данных из localStorage

1. Откройте `legacy/index.html` в браузере.
2. В консоли выполните:
   ```js
   const data = localStorage.getItem('aziaPortalV6');
   const blob = new Blob([data], { type: 'application/json' });
   const url = URL.createObjectURL(blob);
   const a = document.createElement('a');
   a.href = url;
   a.download = 'azia-portal-export.json';
   a.click();
   ```
3. Сохраните файл и запустите:
   ```bash
   cd backend
   npx ts-node scripts/migrate-localstorage.ts /path/to/azia-portal-export.json
   ```

## Переменные окружения

### backend/.env

```
DATABASE_URL="postgresql://azia_user:azia_password@127.0.0.1:5432/azia_service_portal?schema=public"
JWT_SECRET="your-secret-key"
JWT_EXPIRES_IN="7d"
PORT=3000
ADMIN_EMAIL="admin@azia.local"
ADMIN_PASSWORD="admin123"
```

## Разработка

- Бэкенд: `npm run start:dev`
- Фронтенд: `npm run dev`
