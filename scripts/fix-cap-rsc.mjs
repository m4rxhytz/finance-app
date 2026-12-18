import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('out');

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.startsWith('__next.')) {
        const pageTxt = path.join(full, '__PAGE__.txt');
        if (fs.existsSync(pageTxt)) {
          const flatDest = path.join(dir, `${entry.name}.__PAGE__.txt`);
          fs.copyFileSync(pageTxt, flatDest);
        }
      }
      walk(full);
    }
  }
}

if (fs.existsSync(outDir)) {
  walk(outDir);
  console.log('Fixed Next.js RSC .__PAGE__.txt files for Capacitor static serving.');
}
