# <img src="frontend/public/mark.svg" width="38" alt=""> VikiAtlas

**Türkçe** · [English](README.en.md) · [![CI · main](https://github.com/ilkman/vikiatlas/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ilkman/vikiatlas/actions/workflows/ci.yml?query=branch%3Amain) · [GNU AGPL-3.0-only](LICENSE)

Türkçe Vikipedi’de katkı verebileceğiniz bir madde bulun, önerinin dayandığı kanıtı inceleyin ve değişikliği Vikipedi’de yapın. VikiAtlas ücretsiz, açık kaynaklı ve salt okunur bir çalışma alanıdır.

**Geliştirme aşaması** · Yerel olarak çalışır. Hesap, API anahtarı veya Toolforge erişimi gerekmez. Yalnızca isteğe bağlı bilgi ağı için yerel veritabanı gerekir. Henüz herkese açık bir hizmet yoktur.

![Ana sayfada kaynak bekleyen maddeler ve katkı seçenekleri](docs/screenshots/home.png)

## Bir katkı seçin

1. **Ana sayfa** ek kaynak istenen maddelerden en çok dördünü gösterir. **Katkı merkezi** içinde ek kaynak, kaynaksız ifadeler, öksüz maddeler, kategorisiz maddeler, biçem düzenleme veya kırmızı bağlantılar arasından bir görev seçin.
2. Ek kaynak, kaynaksız ifadeler, öksüz maddeler ve biçem düzenleme listelerinde **Konu** için İstanbul ya da **Kategori** için Örümcekler yazmayı deneyin. **Kanıt** bölümünde alınma zamanına bakın, madde sürümünü güncel kayıtla karşılaştırın. Kırmızı bağlantılar için kaynak madde olarak Ankara’yı deneyin.
3. **Madde atlası** içinde **/** ile aramayı açın. Bir madde seçin ve bağlantı yönlerini grafikte veya **Liste** görünümünde inceleyin. Giriş metnindeki komşuları süzebilir, bir başlığı kaydedebilir veya bağlantıyı paylaşabilirsiniz. Dünya simgesinden arayüz dilini değiştirebilirsiniz.
4. **VikiRadar** ile madde değişikliklerini, yeni maddeleri veya günlük kayıtlarını süzün. **İncele** ile sürümleri kontrol edin. **Fark** bağlantısı tam karşılaştırmayı Vikipedi’de açar. Yeni kayıtları hazır olduğunuzda listeye alın.
5. **[Bilgi ağı](docs/NETWORK.md)** ile tarihli bir Türkçe Vikipedi dökümünü çevrimdışı inceleyin. [İsteğe bağlı haritada](docs/VISUALIZATION.md) bir topluluğa yakınlaşın, madde arayın veya yönlü bir yolu izleyin. Etiketler örnek madde başlıklarıdır. Bir topluluk birçok konuyu kapsayabilir. Kategori özeti etkinse topluluğu seçerek örtüşebilen kategori paylarını karşılaştırın ve Vikiveri kayıtlarını açın. Şablon bağlantıları grupları etkileyebilir. Güncel kanıtları Katkı merkezi veya VikiRadar ile kontrol edin.

6. Bir sonuçtan **[Madde sağlığı](http://127.0.0.1:8000/#/health?title=Ferrari)** ekranına geçin veya başlık arayın. Şablonun geçtiği bölümü bulun, yinelenen dipnotları inceleyin, yayın adlarını ve tarihlerini karşılaştırın. **Karşılaştır** ile Vikiveri üzerinden İngilizce ya da Almanca maddeyi çağırın. Madde haritasında **Bakım şablonlarını denetle** en çok 25 sayfa için ayrı bir güncel sorgu yapar.

[Madde incelemesindeki kanıtlar](docs/HEALTH.md) sınırlıdır. Eşleşen bir tanımlayıcı kaynağın güvenilirliğini, arşiv alanı kopyanın erişilebilirliğini, diller arasındaki farklar bilgi eksikliğini kanıtlamaz. Özgün kaynağı ve güncel maddeyi okuyun. Kalite puanı verilmez.

![İstanbul maddesinin örneklenmiş bağlantıları ve madde ayrıntıları](docs/screenshots/atlas.png)

[Diğer ekran görüntüleri ve doğrulama örnekleri](docs/DISCOVERY.md) · 24 Aralık 2026 tarihli yerel uygulama. Panorama © Juraj Patekar, CC BY 2.0. İstanbul alıntısı © Türkçe Vikipedi katkıda bulunanları, CC BY-SA 4.0. [Kaynaklar ve yapılan değişiklikler](frontend/public/THIRD_PARTY.md).

## Sonuçları yorumlarken

- [VikiRadar](http://127.0.0.1:8000/#/radar) açıkken yaklaşık 20 saniyede bir seçili ad alanlarını kontrol eder. Son 15 dakikadaki en fazla 200 kaydı tarar. Sayılar yalnızca örnekleme aittir. Kesintide kayıtlar atlanabilir. Bir değişikliğin listede olması, inceleme beklediğini göstermez. [Kapsam ve sınırlar](docs/RADAR.md).

- Listeler sınırlıdır. Dizinler gecikebilir, şablonlardan gelen bağlantılar yanıltıcı olabilir. Atlas en çok 24 komşu gösterir. Bir başlığın görünmemesi, bağlantı olmadığı anlamına gelmez.
- **Kırmızı bağlantı kayda değerlik kanıtı değildir.** Farklı yazımları, yönlendirmeleri ve güvenilir kaynakları kontrol edin. Bazen mevcut bir maddeye bağlantı vermek yeterlidir.
- Güncel sorgular internet erişimi gerektirir. İstanbul atlası yüklenemezse tarihli bir örnek gösterilebilir. Ana sayfa ve katkı listeleri çevrimdışı veri üretmez. [Bilgi ağı kurulumu](docs/NETWORK.md#try-it-locally) ayrıdır. Dökümler ve veritabanı pakete dahil değildir.
- **Planlananlar** arasında daha geniş doğrulama, yeniden üretilebilir listeler ve dışa aktarma var. [Yol haritası](docs/ROADMAP.md) bu çalışmaların koşullarını açıklar.

## Hızlı başlangıç

Git, Python 3.14 ve npm içeren Node.js 24 gerekir. Depoyu klonlayın ve komutları depo kökünde çalıştırın.

```sh
git clone https://github.com/ilkman/vikiatlas.git
cd vikiatlas
```

**Windows · PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm ci
npm run build
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log --no-proxy-headers
```

**Linux · macOS**

```sh
python3.14 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
npm ci
npm run build
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log --no-proxy-headers
```

[Uygulamayı açın](http://127.0.0.1:8000/). Sunucuyu Ctrl+C ile durdurun.

## Geliştirme ve test

Python, FastAPI ve HTTPX ile Türkçe Vikipedi’nin MediaWiki API’sine erişilir. Arayüz React, TypeScript, Vite, Tailwind CSS ve Graphology kullanır.

- Arka uç çalışırken ikinci terminalde `npm run dev` ile arayüzü geliştirin.
- Sanal ortam etkinleştirildikten sonra `python -m pytest`, `npm run check`, `npm test`, `npm run build` ve `npm run e2e` komutlarını çalıştırın. İlk tarayıcı testi için `npx playwright install chromium` gerekir.
- [Geliştirme kılavuzu](docs/DEVELOPMENT.md) kurulum, tüm denetimler ve isteğe bağlı canlı sorguları açıklar. [Belge dizini](docs/README.md) üzerinden mimariye, araştırmaya ve test sonuçlarına ulaşabilirsiniz.

## Katkı ve güvenlik

[Türkçe veya İngilizce destek isteyin](SUPPORT.md) · [Katkı kılavuzu](CONTRIBUTING.md) · [Davranış kuralları](CODE_OF_CONDUCT.md) · [Değişiklikler](CHANGELOG.md)

[Güvenlik açıklarını özel olarak bildirin](SECURITY.md). Kayıtlı maddeler ve tercihler tarayıcıda kalır. Aramalar ve seçilen başlıklar sunucuya, gerektiğinde Wikimedia’ya iletilir. [Gizlilik ve kayıt sınırları](PRIVACY.md).

VikiAtlas kodu [GNU AGPL v3](LICENSE) kapsamındadır. Ağ üzerinden sunulan değişikliklerin karşılık gelen kaynak kodu erişilebilir olmalıdır. [Türkçe Vikipedi](https://tr.wikipedia.org/) içeriği, Commons görseli, yazı tipi ve bağımlılıkların [kendi lisansları](frontend/public/THIRD_PARTY.md) vardır. VikiAtlas bağımsız, kâr amacı gütmeyen bir projedir. Wikimedia Vakfı ile kurumsal bağı yoktur ve Vakıf tarafından onaylanmamıştır.
