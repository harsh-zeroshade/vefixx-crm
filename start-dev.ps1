# VeFixx — Start all services in separate terminals
# Run from: c:\Users\Harsh\Downloads\vefixx\
# Usage: .\start-dev.ps1

Write-Host "🚀 Starting VeFixx development environment..." -ForegroundColor Cyan
Write-Host ""
Write-Host "This will open 3 terminals:" -ForegroundColor Yellow
Write-Host "  1. Backend server      → http://localhost:4000"
Write-Host "  2. Admin web dashboard → http://localhost:5173"
Write-Host "  3. Mobile app (Expo)   → http://localhost:8081"
Write-Host ""

# Terminal 1: Backend
Start-Process powershell -ArgumentList "-NoExit", "-Command", @"
  Set-Location 'field-attendance-payroll-admin\server'
  Write-Host '📦 Installing server dependencies...' -ForegroundColor Yellow
  npm install
  Write-Host '🗄️  Running migrations...' -ForegroundColor Yellow
  npm run migrate
  Write-Host '🌱 Seeding demo data...' -ForegroundColor Yellow
  npm run seed
  Write-Host '🟢 Starting backend on http://localhost:4000' -ForegroundColor Green
  npm run dev
"@

Start-Sleep -Seconds 3

# Terminal 2: Admin web
Start-Process powershell -ArgumentList "-NoExit", "-Command", @"
  Set-Location 'field-attendance-payroll-admin'
  Write-Host '📦 Installing admin web dependencies...' -ForegroundColor Yellow
  npm install
  Write-Host '🌐 Starting admin dashboard on http://localhost:5173' -ForegroundColor Green
  npm run dev
"@

Start-Sleep -Seconds 2

# Terminal 3: Mobile app
Start-Process powershell -ArgumentList "-NoExit", "-Command", @"
  Set-Location 'field-attendance-live-tracking'
  Write-Host '📦 Installing mobile app dependencies...' -ForegroundColor Yellow
  npm install --legacy-peer-deps
  Write-Host '📱 Starting Expo on http://localhost:8081' -ForegroundColor Green
  npx expo start --web
"@

Write-Host "✅ All terminals launched. Wait for each to finish installing." -ForegroundColor Green
Write-Host ""
Write-Host "Demo credentials:" -ForegroundColor Cyan
Write-Host "  Admin:    admin@vefixx.in / Admin@123"
Write-Host "  Employee: arjun.sharma@vefixx.in / Employee@123"
