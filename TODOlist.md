# TODOlist.md

> **Kullanım:** Her madde tamamlanıp doğrulandığında `[x]` olarak işaretle. Bir seferde küçük ve test edilebilir adımlar halinde ilerle.

---

## Faz 1: Kurulum ve Tasarım Sistemi
- [x] Kök dizinde `/client` (Vite + React) ve `/server` (Node.js + Express) yapısını oluştur
- [x] Tailwind CSS kurulumunu yap ve `CLAUDE.md` içindeki tüm renk paletini tema tokenları + CSS değişkenleri olarak tanımla
- [x] Temel UI bileşenlerini oluştur:
  - [x] `Button` (birincil kırmızı `#dc2626` / hover `#b91c1c`, ikincil, hayalet, tehlike)
  - [x] `Callout` (`info`, `tip`, `warning`, `danger` 4 renk şeması)
  - [x] `Modal` ve `Drawer`
  - [x] `Badge` (PK, FK, UNIQUE, NOT NULL etiketleri)
- [x] Üst Navbar (`#0a1128`), sol araç çubuğu ve sağ Inspector düzenini (layout) kur
- [x] Açık tema (`#f8fafc`) ve Koyu Canvas teması (`#0b1a33` zemin, `#3b5478` grid çizgileri) geçiş butonunu ekle

---

## Faz 2: İnteraktif ER Canvas ve State Yönetimi
- [x] `@xyflow/react`, `zustand` ve `lucide-react` paketlerini kur
- [x] Zustand şema store'unu yaz (`tables`, `relations`, `selectedId`, `theme`, `dialect`)
- [x] Undo / Redo geçmiş yığınını (history stack) ve `Ctrl+Z` / `Ctrl+Shift+Z` kısayollarını ekle
- [x] Özel `TableNode` bileşenini tasarla:
  - [x] Lacivert (`#0a1128`) başlık, tablo adı ve satır sayısı/aksiyon menüsü
  - [x] Kolon listesi (PK/FK ikonları, kolon adı, veri tipi, nullable göstergesi)
  - [x] Sol ve sağ kolon bazlı bağlantı tutamaçları (source/target handles — mavi `#2563eb` vurgu)
  - [x] Seçili durumda mavi (`#2563eb`) kenarlık ve halka vurgusu
- [x] Özel `RelationEdge` bileşenini tasarla (`1:1`, `1:N`, `N:M` uç işaretleri ve etiketleri)
- [x] Sağ Inspector panelini yap:
  - [x] Tablo ekle / yeniden adlandır / sil (kırmızı tehlike butonu + onay) / renk vurgusu
  - [x] Kolon ekle / düzenle / sırala / sil (veri tipi seçici, PK, FK, UNIQUE, NOT NULL, DEFAULT)
  - [x] Seçili ilişki düzenleyici (kardinalite, `ON DELETE`, `ON UPDATE` kuralları)
- [x] `N:M` ilişkisinde tek tıkla otomatik ara tablo (junction table) oluşturma özelliğini ekle
- [x] Canvas araç çubuğunu ekle: Yeni Tablo, Otomatik Yerleşim (Auto-Layout), Yakınlaştır/Sığdır, Minimap aç/kapa
- [x] Sayfa yenilenince veri kaybını önlemek için `localStorage` taslak kaydını bağla

---

## Faz 3: SQL Motoru, Doğrulama ve Import/Export
- [x] `/client/src/engine/sqlGenerator.js` modülünü yaz:
  - [x] Topolojik sıralama (önce bağımsız tablolar, sonra FK içeren tablolar veya ayrı `ALTER TABLE` bloğu)
  - [x] PostgreSQL diyalekt desteği (`SERIAL`/`UUID`/`JSONB`/`TIMESTAMPTZ`, çift tırnak kaçışı)
  - [x] MySQL diyalekt desteği (`AUTO_INCREMENT`/`CHAR(36)`/`JSON`/`DATETIME`, backtick kaçışı)
  - [x] İndeks ve constraint (`UNIQUE`, `FOREIGN KEY ... ON DELETE`) üretimi
- [x] `/client/src/engine/schemaValidator.js` doğrulama motorunu yaz:
  - [x] `danger` (kritik): Aynı tabloda tekrar eden kolon adı, eksik/boş tablo adı, kopuk FK referansı
  - [x] `warning` (uyarı): Primary Key olmayan tablo, FK ile hedef PK veri tipi uyuşmazlığı
  - [x] `tip` (ipucu): FK kolonunda indeks eksikliği önerisi, `created_at` zaman damgası önerisi
  - [x] `info` (not): Tablo/ilişki istatistikleri ve N:M ara tablo bilgisi
- [x] Canlı SQL Önizleme panelini (Drawer/Modal) yap: diyalekt sekmesi, syntax renklendirme, tek tıkla kopyala, `.sql` indir
- [x] Şema Doğrulama panelini 4 semantik `Callout` stiliyle arayüze bağla; hataya tıklayınca ilgili tabloya odaklan (zoom-to-node)
- [x] JSON olarak şema dışa aktarma (`.json`) ve içe aktarma (import + şema doğrulama) özelliğini ekle
- [x] Temel `CREATE TABLE` SQL metnini okuyup canvas'a çizen `/client/src/engine/sqlParser.js` modülünü yaz
- [x] Vitest kur ve `sqlGenerator`, `schemaValidator`, `sqlParser` için birim testlerini yaz

---

## Faz 4: Backend API ve Microsoft SQL Server (T-SQL) Entegrasyonu
- [x] Microsoft SQL Server bağlantı havuzunu (`/server/db/pool.js`) ve `.env.example` dosyasını oluştur
- [x] T-SQL migration dosyalarını yaz:
  - [x] `001_create_users.sql`
  - [x] `002_create_projects.sql` (`schema_json NVARCHAR(MAX)` + `ISJSON`, `dialect`, `share_slug`, `is_public`)
  - [x] `003_create_snapshots.sql` (sürüm geçmişi için)
  - [x] `005_cleanup_demo_and_templates.sql` (demo ve hazır şablonların kaldırılması)
- [x] Auth endpoint'lerini yaz: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- [x] Proje CRUD endpoint'lerini yaz: `GET/POST /api/projects`, `GET/PUT/DELETE /api/projects/:id`
- [x] Express genel hata yakalayıcı (`errorHandler`), CORS ve temel rate limiting middleware'lerini ekle
- [x] Frontend'de gerçek kullanıcı Giriş/Kayıt sayfasını ekle
- [x] Projelerim (Dashboard) ekranını yap: sıfırdan yeni proje aç, ara, sil
- [x] Sol MSSQL Gezgini (veritabanı oluşturma, T-SQL sorgu konsolu, şema uygulama ve arama/sıralama/sayfalamalı canlı tablo CRUD) panelini ekle
- [x] MSSQL Gezgini View / Stored Procedure inceleme ve Tuval–SQL Server Şema Diff modalını ekle

---

## Faz 5: Sürüm Geçmişi, Paylaşım ve Yayınlama
- [x] Snapshot (sürüm kaydetme ve eski sürüme geri dönme) endpoint'lerini ve arayüzünü ekle
- [x] Salt-okunur paylaşım linki (`GET /api/share/:slug` ve `/share/:slug` sayfası) oluştur
- [x] Kök dizine `docker-compose.yml` (Microsoft SQL Server + Server + Client) ekle
- [x] Route/modal lazy loading ve Vite code-splitting ile bundle optimizasyonu yap
- [x] Vercel (`client/vercel.json`, `VITE_API_URL`) ve Render (`render.yaml`, çoklu CORS, proxy) dağıtım yapılandırmalarını hazırla
- [x] Profesyonel `README.md` yaz (İngilizce, kısa ve öz proje özeti ve özellikler)
- [ ] Frontend ve Backend'i canlıya al (kullanıcı isteğiyle şimdilik ertelendi; config dosyaları hazır)