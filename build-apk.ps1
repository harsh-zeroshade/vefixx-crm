# ─────────────────────────────────────────────────────
# VeFixx APK Build Script
# Run this in PowerShell from the vefixx folder
# ─────────────────────────────────────────────────────

Write-Host ""
Write-Host "╔══════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║          VeFixx APK Builder                  ║" -ForegroundColor Cyan  
Write-Host "║      Live Server Build (PC server required)  ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

Set-Location "c:\Users\Harsh\Downloads\vefixx\field-attendance-live-tracking"

# Step 1: Login
Write-Host "STEP 1: Log in to Expo (expo.dev account)" -ForegroundColor Yellow
Write-Host "If you don't have an account, go to https://expo.dev and sign up (free)" -ForegroundColor Gray
Write-Host ""
eas login

# Step 2: Build APK
Write-Host ""
Write-Host "STEP 2: Building APK on Expo cloud servers..." -ForegroundColor Yellow
Write-Host "This will take 5-15 minutes. You'll get a download link when done." -ForegroundColor Gray
Write-Host ""
eas build --platform android --profile preview --non-interactive

Write-Host ""
Write-Host "✅ Build submitted! Check https://expo.dev for your download link." -ForegroundColor Green
Write-Host ""
Write-Host "Login with your live server account, for example:" -ForegroundColor Cyan
Write-Host "  Email:    arjun.sharma@acmetech.in" -ForegroundColor White
Write-Host "  Password: Employee@123" -ForegroundColor White
Write-Host "  Server:   http://<your-lan-ip>:4000 (same Wi-Fi as the PC)" -ForegroundColor Gray
