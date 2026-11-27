import { lazy, Suspense } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Gauge,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { BrandMark } from './ui/BrandMark';
import { ThemeSwitcher } from './ui/ThemeSwitcher';

const ThreeCarHero = lazy(() =>
  import('./ThreeCarHero').then((m) => ({ default: m.ThreeCarHero })),
);

interface LandingPageProps {
  onOpenAuth: (tab: 'login' | 'register') => void;
  onEnterDemo: () => void;
}

export function LandingPage({ onOpenAuth, onEnterDemo }: LandingPageProps) {
  return (
    <div className="min-h-dvh cockpit-canvas text-[#F8FAFC] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 cockpit-topbar safe-top">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-8">
          <a href="#ust" className="group">
            <BrandMark size="sm" gradientWordmark />
          </a>

          <nav
            aria-label="Ana gezinme"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#94A3B8]"
          >
            <a
              href="#ozellikler"
              className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              Özellikler
            </a>
            <a
              href="#nasil-calisir"
              className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              Nasıl Çalışır?
            </a>
            <a
              href="#satis-karnesi"
              className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              Satış Karnesi
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <ThemeSwitcher showLabelsOnWide />
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="text-xs sm:text-sm font-medium text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer px-1.5 py-1.5"
            >
              Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="px-3 sm:px-4 py-2 rounded-lg cockpit-btn-primary text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ücretsiz Başla
            </button>
          </div>
        </div>
      </header>

      <main id="ust" className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 sm:pt-10 sm:pb-16 lg:pt-14 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-6 sm:space-y-8 py-1 sm:py-2">
              <div className="space-y-5 sm:space-y-6">
                <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                  <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span className="text-[#E2E8F0]">Akıllı Bakım Takibi</span>
                  <span aria-hidden="true">·</span>
                  <span>Dijital Araç Karnesi</span>
                </div>

                <h1
                  className="font-bold tracking-tight text-[#F8FAFC] leading-[1.12]"
                  style={{
                    fontSize: 'clamp(1.85rem, 4vw, 3.45rem)',
                    textWrap: 'balance',
                  }}
                >
                  Aracınızın Tüm Bakım Hafızası, Tek Bir Dijital Karnede.
                </h1>

                <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed max-w-xl">
                  Ustanızın söylediklerini tek cümlede yazın; yağ, filtre, parça ve maliyet
                  bilgileri anında düzenli kayda dönüşsün. Akıllı öngörüyle bir sonraki bakım
                  tarihini önceden görün, muayene ve sigorta tarihlerini hatırlatıcılarla takip
                  edin, satarken tek tıkla A4 bakım karnesi çıkarın.
                </p>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg cockpit-btn-primary text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Google / E-posta ile Başla
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onEnterDemo}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg cockpit-btn-secondary text-[#F8FAFC] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Canlı Demoyu İncele
                  </button>
                </div>
              </div>

              {/* Quantitative Proof Strip */}
              <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-6 border-t border-white/[0.08]">
                <div>
                  <div className="font-mono tabular-nums text-sm sm:text-xl font-semibold text-[#F8FAFC]">
                    Akıllı Öngörü
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#94A3B8] mt-0.5 leading-snug">
                    Tahmini bakım tarihi &amp; hedef km
                  </div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-sm sm:text-xl font-semibold text-[#10B981]">
                    Anlık Uyarı
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#94A3B8] mt-0.5 leading-snug">
                    Muayene, sigorta &amp; takvim bildirimi
                  </div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-sm sm:text-xl font-semibold text-[#F59E0B]">
                    1 Sayfa A4
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#94A3B8] mt-0.5 leading-snug">
                    Satışta güven veren PDF karne
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <Suspense
                fallback={
                  <div className="w-full h-[280px] sm:h-[380px] lg:h-[480px] rounded-xl cockpit-panel animate-pulse" />
                }
              >
                <ThreeCarHero />
              </Suspense>
            </div>
          </div>
        </section>

        {/* Feature Asymmetric Bento Grid */}
        <section
          id="ozellikler"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 border-t border-white/[0.08]"
        >
          <div className="max-w-2xl mb-8 sm:mb-10">
            <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-[#F8FAFC]">
              Bakım Defterinden Fazlası, Hassas Gösterge Paneli
            </h2>
            <p className="text-sm sm:text-base text-[#94A3B8] mt-2 leading-relaxed">
              Karmaşık tablolar yerine her parçanın ömrünü, faturasını ve yasal tarihlerini tek
              ekranda takip edin.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <article className="lg:col-span-7 cockpit-panel-interactive rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <div className="text-xs font-mono text-[#FBBF24]">01. Akıllı Not Asistanı</div>
                <h3 className="text-lg font-semibold text-[#F8FAFC]">
                  Ustanın Söylediğini Yaz, Otomatik Kaydetsin
                </h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  Servis çıkışında aklınızda kalanları tek cümleyle yazın. Kilometre, kullanılan
                  yağ, değişen parçalar ve tutar otomatik olarak düzenli forma dönüşür; siz yalnızca
                  onaylarsınız.
                </p>
              </div>

              <div className="cockpit-well rounded-lg p-4 space-y-3">
                <p className="text-xs text-[#CBD5E1] italic leading-relaxed">
                  &ldquo;118.400 km&apos;de Castrol Edge 5W-30 yağ, Mann hava ve polen filtresi, ön
                  fren balataları değişti. Toplam 6.800 TL tuttu.&rdquo;
                </p>
                <div className="pt-3 border-t border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[#64748B] font-sans">Kilometre</div>
                    <div className="text-[#F8FAFC] mt-0.5">118.400 km</div>
                  </div>
                  <div>
                    <div className="text-[#64748B] font-sans">Sıvı / Yağ</div>
                    <div className="text-[#FBBF24] mt-0.5">5W-30 LL</div>
                  </div>
                  <div>
                    <div className="text-[#64748B] font-sans">Parçalar</div>
                    <div className="text-[#F8FAFC] mt-0.5">4 Kalem</div>
                  </div>
                  <div>
                    <div className="text-[#64748B] font-sans">Tutar</div>
                    <div className="text-[#34D399] mt-0.5">6.800 TL</div>
                  </div>
                </div>
              </div>
            </article>

            <article className="lg:col-span-5 cockpit-panel-interactive rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <div className="text-xs font-mono text-[#FBBF24]">
                  02. Akıllı Takip &amp; Öngörü
                </div>
                <h3 className="text-lg font-semibold text-[#F8FAFC]">
                  Bakım, Muayene &amp; Sigorta Radarı
                </h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  Sürüş temponuza göre bir sonraki periyodik bakım tarihini önceden görün; TÜVTÜRK
                  muayene, trafik sigortası, kasko ve kış lastiği geçişlerini bildirimlerle takip
                  edin.
                </p>
              </div>

              <div className="space-y-3 cockpit-well rounded-lg p-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#CBD5E1]">Periyodik Yağ &amp; Filtre</span>
                    <span className="font-mono tabular-nums text-[#34D399]">2.400 km kaldı</span>
                  </div>
                  <div className="h-1.5 w-full cockpit-track rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-[#059669] to-[#34D399] w-[76%]" />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#CBD5E1]">Trafik Sigortası</span>
                    <span className="font-mono tabular-nums text-[#FBBF24]">23 gün kaldı</span>
                  </div>
                  <div className="h-1.5 w-full cockpit-track rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-[#D97706] to-[#FBBF24] w-[93%]" />
                  </div>
                </div>
              </div>
            </article>

            <article className="lg:col-span-5 cockpit-panel-interactive rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <div className="text-xs font-mono text-[#FBBF24]">03. Dijital Fiş Arşivi</div>
                <h3 className="text-lg font-semibold text-[#F8FAFC]">
                  Fatura &amp; Servis Fişi Kasası
                </h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  Torpidoda solan kağıt fişlere son. Servis faturası veya kilometre fotoğrafını
                  bakım kaydına doğrudan ekleyin ve dilediğiniz an tam ekran inceleyin.
                </p>
              </div>

              <div className="cockpit-well rounded-lg p-4 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <UploadCloud className="w-5 h-5 text-[#F59E0B] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[#F8FAFC] font-medium truncate">
                      bostanci-bosch-110800km.pdf
                    </div>
                    <div className="text-[#64748B] font-mono tabular-nums">
                      Fotoğraf &amp; PDF Fatura Desteği
                    </div>
                  </div>
                </div>
                <span className="text-[#34D399] font-mono shrink-0">Fiş Mevcut ✓</span>
              </div>
            </article>

            <article className="lg:col-span-7 cockpit-panel-interactive rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <div className="text-xs font-mono text-[#FBBF24]">04. Satışa Hazır Belge</div>
                <h3 className="text-lg font-semibold text-[#F8FAFC]">
                  Satışta Güven Veren 1 Sayfalık A4 Bakım Karnesi
                </h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  Alıcıya aracınızın düzenli kilometre artışını, toplam bakım özetini, kullanılan
                  yağ ve filtre markalarını temiz beyaz bir A4 PDF çıktısıyla sunun.
                </p>
              </div>

              <div className="bg-[#FFFFFF] text-[#0F172A] rounded-lg p-4 border border-[#CBD5E1] shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-bold tracking-tight flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#D97706] shrink-0" />
                    OTOKARNE SATIŞ BAKIM KARNESİ · A4
                  </div>
                  <div className="text-xs text-[#475569] font-mono tabular-nums">
                    2021 Opel Corsa 1.2 Turbo · 118.400 km · 5 Doğrulanmış Bakım Kaydı
                  </div>
                </div>
                <div className="text-[11px] font-mono font-semibold text-[#059669] shrink-0">
                  Yazdırılabilir PDF Özet
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="nasil-calisir"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 border-t border-white/[0.08]"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-mono text-[#FBBF24]">
                <Gauge className="w-4 h-4" />
                <span>Adım 01</span>
              </div>
              <h3 className="text-base font-semibold text-[#F8FAFC]">
                Aracını Saniyeler İçinde Ekle
              </h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Marka, model, yıl, yakıt/vites tipi ve güncel kilometreyi girin. Muayene ve sigorta
                bitiş tarihlerini ekleyerek takibi başlatın.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-mono text-[#FBBF24]">
                <Sparkles className="w-4 h-4" />
                <span>Adım 02</span>
              </div>
              <h3 className="text-base font-semibold text-[#F8FAFC]">
                Bakım Notunu Yaz &amp; Fişi Ekle
              </h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Servis çıkışında ustanın söylediklerini tek cümlede yazın, form otomatik dolsun.
                Kontrol edip fatura fotoğrafıyla güvenle kaydedin.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-mono text-[#FBBF24]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Adım 03</span>
              </div>
              <h3 className="text-base font-semibold text-[#F8FAFC]">
                Öngörüleri İzle, Satışta Belgele
              </h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Akıllı öngörü ve bildirimler yaklaşan tarihleri zamanında hatırlatsın. Aracı
                satarken tek tıkla yazdırılabilir A4 karne üretin.
              </p>
            </div>
          </div>
        </section>

        {/* Resale Value & Final CTA */}
        <section
          id="satis-karnesi"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 border-t border-white/[0.08]"
        >
          <div className="cockpit-panel-amber rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-8">
            <div className="space-y-3 max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-mono text-[#34D399]">
                <ShieldCheck className="w-4 h-4" />
                <span>SATIŞA HAZIR DİJİTAL KARNE</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#F8FAFC] tracking-tight">
                Aracınızın Bakım Değerini İlk Günden Koruyun.
              </h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Düzenli bakım geçmişi, faturalı servis arşivi, takvim ve tarayıcı hatırlatıcılarıyla
                aracınızın tüm kontrolü sizde olsun. Satış günü geldiğinde tek tıkla şeffaf A4 bakım
                karnenizi paylaşın.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onEnterDemo}
                className="px-5 py-3 rounded-lg cockpit-btn-primary text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer text-center"
              >
                Hesap Açmadan Demoyu İncele
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-5 py-3 rounded-lg cockpit-btn-secondary text-[#F8FAFC] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer text-center"
              >
                Hesabıma Giriş Yap
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.08] py-8 safe-bottom">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <div>
            <span className="font-semibold text-[#CBD5E1]">OtoKarne</span> · Akıllı Araç Bakım ve
            Muayene Defteri
          </div>
          <div className="flex items-center gap-6">
            <a href="#ozellikler" className="hover:text-[#CBD5E1] transition-colors">
              Özellikler
            </a>
            <a href="#nasil-calisir" className="hover:text-[#CBD5E1] transition-colors">
              Nasıl Çalışır?
            </a>
            <a href="#satis-karnesi" className="hover:text-[#CBD5E1] transition-colors">
              Satış Karnesi
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
