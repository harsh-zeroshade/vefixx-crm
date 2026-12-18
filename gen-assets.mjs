const fs = require('fs');
const path = require('path');

// Create a simple SVG and convert to PNG-like placeholder
// We'll use the sharp module that's already installed in the admin project

const sharp = require(path.join(
  'C:\\Users\\Harsh\\Downloads\\vefixx\\field-attendance-payroll-admin\\node_modules\\sharp'
));

const assetsDir = path.join(__dirname, 'assets');

// VeFixx icon SVG — deep navy background + blue radar circle
const iconSvg = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" rx="${size * 0.18}" fill="#060D1A"/>
  <circle cx="${size/2}" cy="${size/2}" r="${size*0.42}" fill="none" stroke="#3B82F6" stroke-opacity="0.25" stroke-width="${size*0.025}"/>
  <circle cx="${size/2}" cy="${size/2}" r="${size*0.28}" fill="none" stroke="#3B82F6" stroke-opacity="0.5" stroke-width="${size*0.025}"/>
  <path d="M${size/2} ${size/2} L${size*0.72} ${size*0.28} A${size*0.42} ${size*0.42} 0 0 1 ${size*0.78} ${size/2} Z" fill="#3B82F6" fill-opacity="0.35"/>
  <circle cx="${size/2}" cy="${size/2}" r="${size*0.1}" fill="#3B82F6"/>
  <circle cx="${size*0.69}" cy="${size*0.34}" r="${size*0.05}" fill="#38BDF8"/>
  <text x="${size/2}" y="${size*0.78}" font-family="Arial,sans-serif" font-size="${size*0.12}" font-weight="bold" fill="#F0F5FF" text-anchor="middle">VeFixx</text>
</svg>`;

const splashSvg = (w, h) => `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${w}" height="${h}" fill="#060D1A"/>
  <circle cx="${w/2}" cy="${h/2 - 40}" r="80" fill="none" stroke="#3B82F6" stroke-opacity="0.3" stroke-width="3"/>
  <circle cx="${w/2}" cy="${h/2 - 40}" r="48" fill="none" stroke="#3B82F6" stroke-opacity="0.55" stroke-width="3"/>
  <path d="M${w/2} ${h/2-40} L${w/2+65} ${h/2-105} A80 80 0 0 1 ${w/2+78} ${h/2-40} Z" fill="#3B82F6" fill-opacity="0.35"/>
  <circle cx="${w/2}" cy="${h/2-40}" r="16" fill="#3B82F6"/>
  <circle cx="${w/2+45}" cy="${h/2-83}" r="8" fill="#38BDF8"/>
  <text x="${w/2}" y="${h/2 + 30}" font-family="Arial,sans-serif" font-size="42" font-weight="bold" fill="#F0F5FF" text-anchor="middle">VeFixx</text>
  <text x="${w/2}" y="${h/2 + 65}" font-family="Arial,sans-serif" font-size="16" fill="#546A85" text-anchor="middle">Field Attendance</text>
</svg>`;

async function generate() {
  // icon.png 1024x1024
  await sharp(Buffer.from(iconSvg(1024))).png().toFile(path.join(assetsDir, 'icon.png'));
  console.log('icon.png done');

  // adaptive icon foreground 1024x1024
  await sharp(Buffer.from(iconSvg(1024))).png().toFile(path.join(assetsDir, 'android-icon-foreground.png'));
  console.log('android-icon-foreground.png done');

  // adaptive icon background — solid navy
  const bgSvg = `<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg"><rect width="1024" height="1024" fill="#060D1A"/></svg>`;
  await sharp(Buffer.from(bgSvg)).png().toFile(path.join(assetsDir, 'android-icon-background.png'));
  console.log('android-icon-background.png done');

  // favicon 48x48
  await sharp(Buffer.from(iconSvg(48))).png().toFile(path.join(assetsDir, 'favicon.png'));
  console.log('favicon.png done');

  // splash 1284x2778 (iPhone 14 Pro Max — Expo uses this size)
  await sharp(Buffer.from(splashSvg(1284, 2778))).png().toFile(path.join(assetsDir, 'splash.png'));
  console.log('splash.png done');

  console.log('All assets generated successfully!');
}

generate().catch(console.error);
