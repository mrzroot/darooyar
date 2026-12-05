<p align="center">
  <a href="https://mrzroot.github.io/darooyar/"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/mrz-banner-dark.svg"><img src=".github/assets/mrz-banner-light.svg" alt="Darooyar (دارویار خانواده): Family medication checker & planner" width="100%"></picture></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/release-v1.0.0-5ed3c6" alt="release v1.0.0" />
  <img src="https://img.shields.io/badge/license-MIT-4dd4a5" alt="MIT license" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178c6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/offline-29%20meds%20%C2%B7%2025%20rules-f6be65" alt="29 meds 25 rules" />
</p>

<p align="center">
  <a href="https://mrzroot.github.io/darooyar/">Website</a> ·
  <a href="https://mrzroot.github.io/darooyar/app/">Open Tool</a> ·
  <a href="./README.fa.md">فارسی</a> ·
  <a href="https://github.com/mrzroot/darooyar/releases">Releases</a>
</p>

<h2 align="center">darooyar · دارویار خانواده</h2>

<p align="center">
  Offline Iranian family medication interaction checker and printable 5-slot daily schedule planner — with Persian/English/brand search, automatic 4-hour absorption spacing, and optional Gemini prescription photo scan.
</p>

## Highlights
- **29 common Iranian household medications & 25 clinical/absorption interaction rules** running 100% offline in the browser.
- **Bilingual & local brand search:** Understands Persian, English, Arabic `ك`/`ي`, and local brand names (*ژلوفن*, *پلاویکس*, *گلوکوفاژ*, *ففول*).
- **Automatic spacing & printable refrigerator chart:** Separates Levothyroxine from Iron/Calcium/PPIs across 5 daily slots (ناشتا → شب) with one-click print/PDF.
- **Optional Gemini 2.5 Flash mode:** Bring your own API key to check unlisted drugs or scan photos of prescriptions/medication boxes.

## Local Development & Tests
```bash
npm install
npm test
npm run dev
```

> **Medical Disclaimer:** Informational tool only; never stop or change prescribed medication without consulting your physician or pharmacist.
