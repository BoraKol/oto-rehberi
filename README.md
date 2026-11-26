<div align="center">

# 🚗 OtoKarne

### Akıllı Araç Bakım, Muayene, Sigorta & Dijital Satış Karnesi

*Aracınızın tüm bakım geçmişini, kilometre grafiğini, yaklaşan muayene/sigorta tarihlerini ve tek sayfalık A4 satış karnesini premium bir kokpit arayüzünde yönetin.*

<p>
  <img src="https://img.shields.io/badge/React-19-141B29?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-141B29?style=for-the-badge&logo=typescript&logoColor=3178C6" alt="TypeScript Strict" />
  <img src="https://img.shields.io/badge/Vite-8-141B29?style=for-the-badge&logo=vite&logoColor=F59E0B" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-141B29?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Three.js-3D_Hero-141B29?style=for-the-badge&logo=threedotjs&logoColor=F8FAFC" alt="Three.js" />
  <img src="https://img.shields.io/badge/Recharts-Analytics-141B29?style=for-the-badge&logoColor=10B981" alt="Recharts" />
  <img src="https://img.shields.io/badge/Firebase-Auth_%26_Firestore-141B29?style=for-the-badge&logo=firebase&logoColor=F59E0B" alt="Firebase" />
</p>

</div>

---

## ✨ Öne Çıkan Özellikler

| Özellik | Açıklama |
| :--- | :--- |
| **🎯 Bakım & Muayene Radarı** | Periyodik yağ/filtre bakımı, TÜVTÜRK muayenesi, Zorunlu Trafik Sigortası, Kasko poliçesi, mevsimsel lastik geçişi ve kritik parça ömürlerini (fren balatası, 12V akü, triger seti) canlı göstergelerle izler. |
| **🚨 Kritik Durum Rozetleri & Uyarı Paneli** | Gecikmiş veya süresi yaklaşan bakım, muayene ve sigorta işlemlerini dashboard, garaj araç seçici ve bakım geçmişinde yüksek görünürlüklü uyarı rozetleriyle öne çıkarır. |
| **🗓️ Takvim Görünümü (Zaman Çizelgesi) & `.ics` Dışa Aktarım** | Yaklaşan periyodik bakım, muayene ve sigorta tarihlerini kronolojik zaman çizelgesinde listeler; Apple Takvim, Google Takvim ve Outlook uyumlu `.ics` dosyası üretir. |
| **🔮 Akıllı Öngörü Kartı** | Geçmiş bakım aralıkları ve ortalama sürüş temponuzu analiz ederek bir sonraki periyodik bakımın tahmini tarihini ve hedef kilometresini hesaplar. |
| **📈 Aylık Kilometre Artışı & Harcama Analizi** | `Recharts` tabanlı interaktif çizgi grafik ile aylık kilometre artışını (Toplam Km / Aylık Artış, Son 12 Ay / Tüm Dönem) ve kategori bazlı bakım harcamalarını görselleştirir. |
| **✨ Yapay Zeka Destekli Usta Notu Ayrıştırıcı** | Serbest metin olarak yazdığınız servis/usta notlarını otomatik olarak kilometre, tarih, kategori, değişen parçalar, yağ viskozitesi, servis adı ve tutar alanlarına ayırır; kaydetmeden önce düzenlemenize olanak tanır. |
| **🧾 Fiş / Fatura Arşivi & Akıllı Filtreleme** | Dosya imza doğrulamalı JPG, PNG, WEBP veya PDF servis faturaları ekleyin, tam ekran inceleyin; kayıtlar arasında **Kritik Durum** (*Gecikmiş*, *Yaklaşan*), kategori, fiş durumu veya serbest metinle anında filtreleme yapın. |
| **🔔 "3 Gün Önce Hatırlat" Tarayıcı Bildirimleri** | Dashboard üzerindeki tek bir anahtarla yaklaşan bakım, muayene ve mevsimsel lastik tarihleri için Web Notifications API bildirimlerini etkinleştirin. |
| **📄 Tek Sayfa A4 PDF Satış Bakım Karnesi** | Aracınızı satarken alıcıya sunabileceğiniz, **Özet İstatistikler** (toplam maliyet, ilk servisten bu yana kat edilen mesafe, km başına bakım maliyeti, sayaç tutarlılığı) ve kronolojik bakım tablosu içeren saf beyaz A4 PDF raporu üretir. |
| **📱 Web & Mobil Duyarlı Kokpit Arayüzü** | Masaüstünde üst sekme barı, mobilde güvenli alan (safe-area) destekli alt gezinme çubuğu, erişilebilir modal kabuğu ve `Three.js` 3D vitrin sunar. |

---

## 🏗️ Mimari & Mühendislik İlkeleri

- **Clean Architecture & SOLID:** Domain tipleri, önbellekli biçimlendiriciler ve doğrulayıcılar (`src/domain/`), veri erişim soyutlamaları (`IGarageRepository`), altyapı stratejileri (`src/infrastructure/repositories/`), uygulama hook'ları (`src/hooks/`) ve sunum bileşenleri (`src/components/`) katmanlara ayrılmıştır.
- **Tasarım Desenleri:** Repository + Strategy + Factory desenleri (Cloud Firestore ↔ Yerel Demo Depolama), Observer tabanlı reaktif abonelikler, sunucu tarafında Singleton AI istemcisi ve bağımlılık enjeksiyonlu Express yönlendirici.
- **Performans & Bellek Optimizasyonu:** Rota ve modal bazlı `React.lazy` kod bölme, Vite vendor chunk ayrımı, önbellekli `Intl` biçimlendiriciler, $O(V + L)$ kayıt gruplama, görünürlük/viewport duyarlı 3D sahne duraklatma, eksiksiz WebGL kaynak temizliği ve işlem sonrası canvas bellek serbest bırakma.
- **Güvenlik:** CSP / HSTS / COOP / X-Frame-Options başlıkları, bellek sınırlı sliding-window hız limitleyici, istemci/sunucu KVKK PII maskeleme (plaka/TCKN/şasi), dosya magic-byte imza doğrulaması ve protokol beyaz listeli fiş önizleme.

---

## 🚀 Hızlı Kurulum

### 1. Bağımlılıkları Yükleyin

```bash
npm install
```

### 2. Ortam Değişkenlerini (`.env`) Oluşturun

```bash
cp .env.example .env
```

`.env` dosyasını açıp gerekli anahtarları doldurun:

```env
# Sunucu tarafı gizli anahtar (tarayıcıya asla gönderilmez)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.8-flash

# Uygulama portu ve adresi
PORT=3000
APP_URL=http://localhost:3000

# Firebase Web Yapılandırması (opsiyonel — boş bırakılırsa Demo Modu otomatik başlar)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_DATABASE_ID=
```

> **💡 Anında Deneme (Demo Modu):** Firebase değişkenlerini boş bıraksanız bile uygulama sorunsuz çalışır. *"Canlı Demoyu İncele"* seçeneğiyle örnek araçlar ve bakım kayıtları üzerinde tüm özellikleri anında test edebilirsiniz.

### 3. Geliştirme Sunucusunu Başlatın

```bash
npm run dev
```

Uygulama varsayılan olarak **[http://localhost:3000](http://localhost:3000)** adresinde çalışacaktır.

---

## ☁️ Vercel Deploy Rehberi (Üretim)

Proje **Vite SPA + Vercel Serverless Functions (`api/`)** mimarisiyle doğrudan Vercel'de çalışacak şekilde yapılandırılmıştır ([vercel.json](vercel.json)):

1. **Git Deposunu Vercel'e Bağlayın:**
   - Framework Preset: **Vite** (otomatik algılanır)
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Node.js Runtime: `24.x` (`package.json` → `engines.node` ile sabitlenmiştir)
   - `package-lock.json` dosyasını mutlaka git deposuna dahil edin (tutarlı ve çakışmasız `npm ci` kurulumları için).

2. **Vercel Project Settings → Environment Variables:**
   - **Sunucu gizli anahtarları (Production & Preview):**
     - `GEMINI_API_KEY`: Gemini API anahtarınız (asla `VITE_` ön eki eklemeyin)
     - `GEMINI_MODEL`: `gemini-3.8-flash` (opsiyonel — 3.5 altı modeller otomatik engellenir)
   - **İstemci yapılandırması (opsiyonel — boş bırakılırsa Demo Modu çalışır):**
     - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_DATABASE_ID`

3. **Firebase Authorized Domains & Güvenlik Kuralları:**
   - Firebase Authentication kullanıyorsanız **Firebase Console → Authentication → Settings → Authorized domains** listesine Vercel alan adınızı (`<proje>.vercel.app` ve varsa özel alan adınızı) ekleyin.
   - **Ücretsiz Spark Planı (Varsayılan — \$0):** Fatura/fiş görselleri tarayıcıda otomatik sıkıştırılarak (EXIF temizlenmiş, ≤ 350 KB) kullanıcının kendi Firestore kaydında güvenle saklanır; yalnızca [firestore.rules](firestore.rules) kurallarını yayınlamanız yeterlidir:
     ```bash
     firebase deploy --only firestore:rules
     ```
   - *(Opsiyonel — Blaze Planı):* Harici Firebase Storage kullanmak isterseniz ortam değişkenlerine `VITE_FIREBASE_STORAGE_ENABLED=true` ekleyin ve `firebase deploy --only firestore:rules,storage` çalıştırın.

4. **Otomatik Güvenlik & Performans Katmanı:**
   - [vercel.json](vercel.json), tüm rotalarda CSP, HSTS, `X-Frame-Options: DENY`, `COOP: same-origin-allow-popups`, `nosniff` başlıklarını ve `/assets/*`, `/brand/*` için 1 yıllık `immutable` önbellekleme kurallarını uygular.
   - `/api/health` ve `/api/parse-mechanic-note` uç noktaları `server/` altındaki ortak iş mantığını kullanarak Vercel Serverless Functions üzerinde 16 KB gövde sınırı, hız limitleyici ve KVKK maskeleme ile çalışır.

---

## 🔐 Güvenlik ve Gizli Anahtar Yönetimi

- **`.env` İzolasyonu:** Tüm gizli anahtarlar yalnızca yerel `.env` dosyasında saklanır. `.gitignore` dosyası `.env`, `.env.*`, `serviceAccountKey*.json` ve özel anahtar dosyalarını (`*.pem`, `*.key`) git takibi dışında tutar.
- **Sunucu Tarafı AI Anahtarı:** `GEMINI_API_KEY` yalnızca Express backend (`server/`) içindeki `/api/parse-mechanic-note` rotasında kullanılır; istemci paketine (`dist/`) asla dahil edilmez.
- **Veri Sahipliği & Kurallar:** `firestore.rules` dosyası, her kullanıcının yalnızca kendi `/users/{userId}/vehicles` ve `/users/{userId}/logs` belgelerine erişebilmesini ve alan doğrulamalarını zorunlu kılar.

---

## 🧪 Komutlar

| Komut | Açıklama |
| :--- | :--- |
| `npm run dev` | Express + Vite geliştirme sunucusunu port `3000`'de başlatır. |
| `npm run build` | Üretim (production) derlemesini `dist/` klasörüne oluşturur. |
| `npm run start` | Derlenmiş uygulamayı üretim modunda çalıştırır. |
| `npm run typecheck` | Katı (`strict`) TypeScript tip kontrolünü çalıştırır. |
| `npm run lint` | TypeScript kontrolü ve Firestore güvenlik kuralları linter'ını çalıştırır. |
| `npm test` | Tüm domain, motor, yardımcı, sunucu ve güvenlik kuralları birim testlerini çalıştırır. |

---

## 📁 Proje Yapısı

```text
otokarne/
├── .env.example                          # Ortam değişkenleri şablonu
├── .gitignore                            # Gizli yapılandırma ve derleme koruması
├── firestore.rules                       # Kullanıcı bazlı Firestore güvenlik kuralları
├── public/brand/                         # Optimize edilmiş marka ve favicon görselleri
├── server.ts                             # Express sunucu giriş noktası & graceful shutdown
├── server/
│   ├── config.ts                         # Doğrulanmış sunucu ortam yapılandırması
│   ├── middleware/security.ts            # Güvenlik başlıkları, CORS ve hız limitleyici
│   ├── routes/api.ts                     # /api/health ve /api/parse-mechanic-note rotaları
│   └── services/mechanicNoteParser.ts    # Singleton Gemini ayrıştırıcı & KVKK maskeleme
├── src/
│   ├── App.tsx                           # Lazy-loaded ana uygulama kabuğu & mobil alt bar
│   ├── index.css                         # Kokpit tema katmanı, safe-area & A4 print kuralları
│   ├── domain/                           # Sabitler, önbellekli biçimlendiriciler, doğrulama, IGarageRepository
│   ├── infrastructure/repositories/      # Firestore ve Yerel Demo Repository stratejileri + Factory
│   ├── hooks/                            # useAuthSession, useGarageData, usePushReminders, useModalAccessibility
│   ├── engine/                           # Bakım, muayene, sigorta, parça ömrü ve özet motoru
│   ├── services/                         # Firebase başlatıcı, dosya imza doğrulamalı Storage, AI istemcisi
│   ├── utils/                            # Öngörü, takvim, grafik, filtre, bildirim, PDF, PNG ve .ics yardımcıları
│   └── components/
│       ├── ui/                           # ModalShell, BrandMark, SegmentedControl, statusVisuals
│       └── ...                           # Dashboard, LandingPage, ThreeCarHero, AddMaintenance, History, ResaleReportA4
└── package.json
```

---

## 📄 Lisans

Bu proje kişisel ve açık kaynak kullanım için paylaşılmaktadır. Katkılarınız ve geri bildirimleriniz için *Issue* veya *Pull Request* açabilirsiniz.
