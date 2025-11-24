const fs = require('fs');
const path = require('path');

const projectDir = path.join(__dirname, 'src'); // Ajusta si tu código no está en src

// Mapea clases de tw-animate-css a tailwindcss-animate
const classMap = {
  'animate__fadeIn': 'animate-fadeIn',
  'animate__fadeOut': 'animate-fadeOut',
  'animate__bounce': 'animate-bounce',
  'animate__slideInUp': 'animate-slideInUp',
  'animate__slideInDown': 'animate-slideInDown',
  'animate__slideInLeft': 'animate-slideInLeft',
  'animate__slideInRight': 'animate-slideInRight',
  // Agrega más según necesites
};

// Recursivamente busca todos los archivos en src
function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach((file) => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(filePath));
    } else if (/\.(js|ts|jsx|tsx|html|css|scss)$/.test(file)) {
      results.push(filePath);
    }
  });
  return results;
}

// Reemplaza @import y clases
function migrateFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf-8');

  // Elimina @import de tw-animate-css
  content = content.replace(/@import\s+['"]tw-animate-css['"];?/g, '');

  // Reemplaza clases de animate__
  for (const [oldClass, newClass] of Object.entries(classMap)) {
    const regex = new RegExp(`\\b${oldClass}\\b`, 'g');
    content = content.replace(regex, newClass);
  }

  fs.writeFileSync(filePath, content, 'utf-8');
  console.log(`Migrated: ${filePath}`);
}

// Ejecuta
const files = walk(projectDir);
files.forEach(migrateFile);

console.log('✅ Migración completada. Ahora usa tailwindcss-animate');
