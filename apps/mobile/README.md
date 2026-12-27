# MineColabs Android Native APK (`apps/mobile`)

Workspace **Capacitor 6** untuk membungkus antarmuka `Mobile*View` MineColabs menjadi aplikasi Android Native APK dengan dukungan plugin kamera lapangan, GPS, jaringan offline, filesystem, dan Firebase Cloud Messaging (FCM).

## Prasyarat Build APK
- Node.js >= 20
- Android Studio / Android SDK (JDK 17, Gradle)
- *(Opsional FCM Push)* File `google-services.json` dari Firebase Console ditempatkan di `apps/mobile/android/app/google-services.json`.

## Langkah Build APK (Debug / Release)
```bash
cd apps/mobile
npm install

# 1. Inisialisasi proyek Android (cukup sekali)
npm run cap:add:android

# 2. Sinkronkan konfigurasi dengan URL produksi Cloudflare Tunnel Anda
CAPACITOR_SERVER_URL=https://app.example.com npm run cap:sync

# 3. Build APK Debug siap install (output: android/app/build/outputs/apk/debug/app-debug.apk)
CAPACITOR_SERVER_URL=https://app.example.com npm run apk:debug

# Atau buka di Android Studio untuk signing Release APK / Play Store AAB:
npm run cap:open:android
```

## Integrasi Otomatis dengan Backend MineColabs
- **Deteksi Shell APK:** Frontend (`DeviceProvider`) otomatis mendeteksi `window.Capacitor` dan mengaktifkan split rendering `MobileShell` + `MobileWorkforceView`.
- **FCM Push Token:** Saat operator login di Android APK, `apps/web/src/lib/capacitor-bridge.ts` otomatis meminta izin notifikasi dan mendaftarkan token FCM ke `POST /api/notifications/subscriptions` (`channel: "FCM_ANDROID"`).
- **Offline Blank-Spot:** IndexedDB Outbox Queue (`minecolabs-offline-v1`) berjalan native di Android WebView untuk Work Order, P2H Prestart, foto `Blob`, dan Clock-In/Out.
