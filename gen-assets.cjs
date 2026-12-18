const path = require('path');
const sharp = require(path.join(
  'C:\\Users\\Harsh\\Downloads\\vefixx\\field-attendance-payroll-admin\\node_modules\\sharp'
));

const assetsDir = path.join('C:\\Users\\Harsh\\Downloads\\vefixx\\field-attendance-live-tracking\\assets');

const iconSvg = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="bg" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#0D1A2E"/>
      <stop offset="100%" stop-color="#060D1A"/>
    </radialGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${Math.round(size * 0.22)}" fill="url(#bg)"/>
  <circle cx="${size/2}" cy="${size/2}" r="${size*0.38}" fill="none" stroke="#3B82F6" stroke-opacity="0.22" stroke-width="${Math.round(size*0.022)}"/>
  <circle cx="${size/2}" cy="${size/2}" r="${size*0.26}" fill="none" stroke="#3B82F6" stroke-opacity="0.5" stroke-width="${Math.round(size*0.022)}"/>
  <circle cx="${size/2}" cy="${size/2}" r="${size*0.14}" fill="none" stroke="#3B82F6" stroke-opacity="0.75" stroke-width="${Math.round(size*0.022)}"/>
  <path d="M${size/2} ${size/2} L${size*0.72} ${size*0.28} A${size*0.38} ${size*0.38} 0 0 1 ${size*0.77} ${size/2} Z" fill="#3B82F6" fill-opacity="0.3"/>
  <circle cx="${size/2}" cy="${size/2}" r="${size*0.09}" fill="#3B82F6"/>
  <circle cx="${size*0.685}" cy="${size*0.345}" r="${size*0.045}" fill="#38BDF8"/>
</svg>`;

const splashSvg = `<svg width="1284" height="2778" xmlns="http://www.w3.org/2000/svg">
  <rect width="1284" height="2778" fill="#060D1A"/>
  <circle cx="642" cy="1300" r="200" fill="none" stroke="#3B82F6" stroke-opacity="0.18" stroke-width="2"/>
  <circle cx="642" cy="1300" r="140" fill="none" stroke="#3B82F6" stroke-opacity="0.35" stroke-width="2"/>
  <circle cx="642" cy="1300" r="80" fill="none" stroke="#3B82F6" stroke-opacity="0.6" stroke-width="2"/>
  <path d="M642 1300 L820 1115 A200 200 0 0 1 840 1300 Z" fill="#3B82F6" fill-opacity="0.3"/>
  <circle cx="642" cy="1300" r="28" fill="#3B82F6"/>
  <circle cx="800" cy="1140" r="14" fill="#38BDF8"/>
  <text x="642" y="1570" font-family="Arial,sans-serif" font-size="80" font-weight="bold" fill="#F0F5FF" text-anchor="middle">VeFixx</text>
  <text x="642" y="1640" font-family="Arial,sans-serif" font-size="28" fill="#546A85" text-anchor="middle">Field Attendance &amp; Tracking</text>
</svg>`;

const bgSvg = `<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg"><rect width="1024" height="1024" fill="#060D1A"/></svg>`;

async function run() {
  await sharp(Buffer.from(iconSvg(1024))).png().toFile(path.join(assetsDir, 'icon.png'));
  console.log('✅ icon.png');

  await sharp(Buffer.from(iconSvg(1024))).png().toFile(path.join(assetsDir, 'android-icon-foreground.png'));
  console.log('✅ android-icon-foreground.png');

  await sharp(Buffer.from(bgSvg)).png().toFile(path.join(assetsDir, 'android-icon-background.png'));
  console.log('✅ android-icon-background.png');

  await sharp(Buffer.from(iconSvg(48))).png().toFile(path.join(assetsDir, 'favicon.png'));
  console.log('✅ favicon.png');

  await sharp(Buffer.from(splashSvg)).png().toFile(path.join(assetsDir, 'splash.png'));
  console.log('✅ splash.png');

  console.log('\n🎉 All assets generated!');
}

run().catch(e => { console.error(e); process.exit(1); });
