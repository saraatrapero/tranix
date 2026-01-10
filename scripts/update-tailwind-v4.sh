#!/bin/bash

# 1️⃣ Backup del package.json actual
echo "Haciendo backup de package.json..."
cp package.json package.json.backup
echo "Backup guardado como package.json.backup"

# 2️⃣ Reemplazar package.json con la versión actualizada
echo "Reemplazando package.json con la versión actualizada..."
cat > package.json <<EOL
{
  "name": "my-v0-project",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "next build",
    "dev": "next dev",
    "lint": "eslint .",
    "start": "next start"
  },
  "dependencies": {
    "@hookform/resolvers": "^3.10.0",
    "@radix-ui/react-accordion": "latest",
    "@radix-ui/react-alert-dialog": "latest",
    "@radix-ui/react-aspect-ratio": "latest",
    "@radix-ui/react-avatar": "latest",
    "@radix-ui/react-checkbox": "latest",
    "@radix-ui/react-collapsible": "latest",
    "@radix-ui/react-context-menu": "latest",
    "@radix-ui/react-dialog": "latest",
    "@radix-ui/react-dropdown-menu": "latest",
    "@radix-ui/react-hover-card": "latest",
    "@radix-ui/react-label": "latest",
    "@radix-ui/react-menubar": "latest",
    "@radix-ui/react-navigation-menu": "latest",
    "@radix-ui/react-popover": "latest",
    "@radix-ui/react-progress": "latest",
    "@radix-ui/react-radio-group": "latest",
    "@radix-ui/react-scroll-area": "latest",
    "@radix-ui/react-select": "latest",
    "@radix-ui/react-separator": "latest",
    "@radix-ui/react-slider": "latest",
    "@radix-ui/react-slot": "latest",
    "@radix-ui/react-switch": "latest",
    "@radix-ui/react-tabs": "latest",
    "@radix-ui/react-toast": "1.2.4",
    "@radix-ui/react-toggle": "latest",
    "@radix-ui/react-toggle-group": "latest",
    "@radix-ui/react-tooltip": "latest",
    "@supabase/auth-helpers-nextjs": "latest",
    "@supabase/ssr": "latest",
    "@supabase/supabase-js": "latest",
    "@types/prop-types": "latest",
    "@vercel/analytics": "1.3.1",
    "autoprefixer": "^10.4.20",
    "bcryptjs": "latest",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "cmdk": "latest",
    "date-fns": "4.1.0",
    "embla-carousel-react": "latest",
    "input-otp": "latest",
    "lucide-react": "^0.454.0",
    "next": "15.5.4",
    "next-themes": "latest",
    "pdf-lib": "latest",
    "prop-types": "latest",
    "qrcode": "latest",
    "react": "19.1.0",
    "react-day-picker": "latest",
    "react-dom": "19.1.0",
    "react-hook-form": "latest",
    "react-resizable-panels": "latest",
    "react-signature-canvas": "latest",
    "recharts": "latest",
    "sonner": "latest",
    "tailwind-merge": "^2.5.5",
    "tailwindcss-animate": "^1.0.7",
    "vaul": "latest",
    "zod": "3.25.76"
  },
  "devDependencies": {
    "@types/node": "^22",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "postcss": "^8.5",
    "tailwindcss": "^4.1.17",
    "tw-animate-css": "1.3.3",
    "typescript": "^5"
  }
}
EOL

echo "package.json reemplazado."

# 3️⃣ Instalar dependencias
echo "Instalando dependencias..."
npm install

# 4️⃣ Instalar @tailwindcss/postcss
echo "Instalando @tailwindcss/postcss..."
npm install -D @tailwindcss/postcss

# 5️⃣ Reemplazar postcss.config.js
echo "Actualizando postcss.config.js..."
cat > postcss.config.js <<EOL
module.exports = {
  plugins: {
    '@tailwindcss/postcss': {},
    autoprefixer: {},
  },
};
EOL

echo "Configuración completada. Ahora puedes correr 'npm run dev' para probar localmente."
