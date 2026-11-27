# Java Dash

**Java Dash** — OpenGD fizikasi va Geometry Dash bosqich ma'lumotlari asosida yaratilgan, kompyuter hamda mobil telefonlar (Android / iOS, portret va landshaft) uchun to'liq moslashtirilgan ritmik arkada o'yini.

Play online (when GitHub Pages is enabled): `https://javohirshokirjonov58-spec.github.io/Java_Dash/`

## Xususiyatlar / Features

- **22 ta Rasmiy va Bonus Bosqich** (`Stereo Madness` dan `Fingerdash` gacha + `The Challenge`) — `OpenGD-main` (`Content/Custom/mainLevels.json`) dan olingan haqiqiy bosqichlar.
- **Barcha 7 ta O'yin Rejimi**: `Cube`, `Ship`, `Ball`, `UFO`, `Wave`, `Robot`, `Spider` + `Mini`, `Dual`, `Gravity Flip`, `Mirror`, `Teleport`, `Speed (0.5x–4x)`.
- **Barcha Pad, Orb va Triggerlar**: Yellow/Pink/Red/Blue pads & rings, Green/Black/Dash orbs, Color/Pulse/Move/Alpha/Toggle/Spawn/Shake triggerlari va Slope (45° & 2:1) mexanikasi.
- **Kompyuter va Mobil Telefonlar uchun Moslashuv**:
  - **Kompyuter**: `Space` / `W` / `↑` / Sichqoncha bilan sakrash/uchish, `P`/`Esc` pauza, `R` qayta boshlash, `H` hitbox ko'rish, `Z`/`X` mashq checkpointlari.
  - **Mobil Telefon**: Portret va Landshaft ekranlarga avtomatik moslashuvchan kamera, to'liq ekran sensorli boshqaruv, swipe menyu karuseli, PWA (`manifest.webmanifest`) qo'llab-quvvatlash.
- **Ikonkalar Do'koni (Icon Kit)**: 7 ta transport turi uchun maxsus vektor ikonkalar, 24 ta neon rang palitrasi, Neon Glow va Motion Trail effektlari.
- **Mashq Rejimi (Practice Mode)** va **Bosqich Muharriri (Level Editor)**: O'zingizning bosqichlaringizni yarating, sinab ko'ring, saqlang va kod orqali ulashing.
- **Protsedural Web Audio Sintezator**: Har bir bosqich BPM tezligiga mos ritmik musiqa va ovoz effektlari.

## Android APK yuklab olish va yig'ish

- **Tayyor APK (Oflayn ishlaydi)**: GitHub Releases bo'limidan (`v1.0.0`) **`JavaDash.apk`** faylini yuklab olib telefoningizga o'rnatishingiz mumkin:
  `https://github.com/javohirshokirjonov58-spec/Java_Dash/releases/latest`
- **APK ni o'zingiz yig'ish**: `android/` katalogi tayyor Gradle loyihasini o'z ichiga oladi (GitHub Actions `.github/workflows/android-apk.yml` orqali avtomatik yig'iladi):
  ```bash
  cd android
  ./gradlew assembleDebug
  ```

## Mahalliy ishga tushirish / Local Development

```bash
npm start
# brauzerda: http://127.0.0.1:4173

npm test
```

## Litsenziya va Manba / License & Credits

Fizika konstantalari, obyekt katalogi (`objectCatalog.json`), shrift (`pusab.ttf`) va rasmiy bosqich ma'lumotlari (`mainLevels.json`) [OpenGD](https://github.com/Open-GD/OpenGD) loyihasidan GPL-3.0 litsenziyasi ostida foydalanilgan.
