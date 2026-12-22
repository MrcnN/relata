# TODOlist.md

> **Kullanım:** Her madde tamamlanıp doğrulandığında `[x]` olarak işaretle. Bir seferde küçük ve test edilebilir adımlar halinde ilerle.

---

## Faz 1: Kurulum ve Tasarım Sistemi
- [x] Kök dizinde `/client` (Vite + React) ve `/server` (Node.js + Express) yapısını oluştur
- [ ] Tailwind CSS kurulumunu yap ve `CLAUDE.md` içindeki tüm renk paletini tema tokenları + CSS değişkenleri olarak tanımla
- [ ] Temel UI bileşenlerini oluştur:
  - [ ] `Button` (birincil kırmızı `#dc2626` / hover `#b91c1c`, ikincil, hayalet, tehlike)
  - [ ] `Callout` (`info`, `tip`, `warning`, `danger` 4 renk şeması)
  - [ ] `Modal` ve `Drawer`
  - [ ] `Badge` (PK, FK, UNIQUE, NOT NULL etiketleri)
- [ ] Üst Navbar (`#0a1128`), sol araç çubuğu ve sağ Inspector düzenini (layout) kur
- [ ] Açık tema (`#f8fafc`) ve Koyu Canvas teması (`#0b1a33` zemin, `#3b5478` grid çizgileri) geçiş butonunu ekle

---

## Faz 2: İnteraktif ER Canvas ve State Yönetimi
- [ ] `@xyflow/react`, `zustand` ve `lucide-react` paketlerini kur
- [ ] Zustand şema store'unu yaz (`tables`, `relations`, `selectedId`, `theme`, `dialect`)
- [ ] Undo / Redo geçmiş yığınını (history stack) ve `Ctrl+Z` / `Ctrl+Shift+Z` kısayollarını ekle
- [ ] Özel `TableNode` bileşenini tasarla:
  - [ ] Lacivert (`#0a1128`) başlık, tablo adı ve satır sayısı/aksiyon menüsü
  - [ ] Kolon listesi (PK/FK ikonları, kolon adı, veri tipi, nullable göstergesi)
  - [ ] Sol ve sağ kolon bazlı bağlantı tutamaçları (source/target handles — mavi `#2563eb` vurgu)
  - [ ] Seçili durumda mavi (`#2563eb`) kenarlık ve halka vurgusu
- [ ] Özel `RelationEdge` bileşenini tasarla (`1:1`, `1:N`, `N:M` uç işaretleri ve etiketleri)
- [ ] Sağ Inspector panelini yap:
  - [ ] Tablo ekle / yeniden adlandır / sil (kırmızı tehlike butonu + onay) / renk vurgusu
  - [ ] Kolon ekle / düzenle / sırala / sil (veri tipi seçici, PK, FK, UNIQUE, NOT NULL, DEFAULT)
  - [ ] Seçili ilişki düzenleyici (kardinalite, `ON DELETE`, `ON UPDATE` kuralları)
- [ ] `N:M` ilişkisinde tek tıkla otomatik ara tablo (junction table) oluşturma özelliğini ekle
- [ ] Canvas araç çubuğunu ekle: Yeni Tablo, Otomatik Yerleşim (Auto-Layout), Yakınlaştır/Sığdır, Minimap aç/kapa
- [ ] Sayfa yenilenince veri kaybını önlemek için `localStorage` taslak kaydını bağla

---

## Faz 3: SQL Motoru, Doğrulama ve Import/Export
- [ ] `/client/src/engine/sqlGenerator.js` modülünü yaz:
  - [ ] Topolojik sıralama (önce bağımsız tablolar, sonra FK içeren tablolar veya ayrı `ALTER TABLE` bloğu)
  - [ ] PostgreSQL diyalekt desteği (`SERIAL`/`UUID`/`JSONB`/`TIMESTAMPTZ`, çift tırnak kaçışı)
  - [ ] MySQL diyalekt desteği (`AUTO_INCREMENT`/`CHAR(36)`/`JSON`/`DATETIME`, backtick kaçışı)
  - [ ] İndeks ve constraint (`UNIQUE`, `FOREIGN KEY ... ON DELETE`) üretimi
- [ ] `/client/src/engine/schemaValidator.js` doğrulama motorunu yaz:
  - [ ] `danger` (kritik): Aynı tabloda tekrar eden kolon adı, eksik/boş tablo adı, kopuk FK referansı
  - [ ] `warning` (uyarı): Primary Key olmayan tablo, FK ile hedef PK veri tipi uyuşmazlığı
  - [ ] `tip` (ipucu): FK kolonunda indeks eksikliği önerisi, `created_at` zaman damgası önerisi
  - [ ] `info` (not): Tablo/ilişki istatistikleri ve N:M ara tablo bilgisi
- [ ] Canlı SQL Önizleme panelini (Drawer/Modal) yap: diyalekt sekmesi, syntax renklendirme, tek tıkla kopyala, `.sql` indir
- [ ] Şema Doğrulama panelini 4 semantik `Callout` stiliyle arayüze bağla; hataya tıklayınca ilgili tabloya odaklan (zoom-to-node)
- [ ] JSON olarak şema dışa aktarma (`.json`) ve içe aktarma (import + şema doğrulama) özelliğini ekle
- [ ] Temel `CREATE TABLE` SQL metnini okuyup canvas'a çizen `/client/src/engine/sqlParser.js` modülünü yaz
- [ ] Vitest kur ve `sqlGenerator`, `schemaValidator`, `sqlParser` için birim testlerini yaz

---

## Faz 4: Backend API ve PostgreSQL Entegrasyonu
- [ ] PostgreSQL bağlantı havuzunu (`/server/db/pool.js`) ve `.env.example` dosyasını oluştur
- [ ] SQL migration dosyalarını yaz:
  - [ ] `001_create_users.sql`
  - [ ] `002_create_projects.sql` (`schema_json JSONB`, `dialect`, `share_slug`, `is_public`)
  - [ ] `003_create_snapshots.sql` (sürüm geçmişi için)
- [ ] Auth endpoint'lerini yaz: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/demo`
- [ ] Proje CRUD endpoint'lerini yaz: `GET/POST /api/projects`, `GET/PUT/DELETE /api/projects/:id`
- [ ] Express genel hata yakalayıcı (`errorHandler`), CORS ve temel rate limiting middleware'lerini ekle
- [ ] Frontend'de Giriş/Kayıt sayfası + tek tıkla **"Demo Hesabı ile Devam Et"** butonunu ekle
- [ ] Projelerim (Dashboard) ekranını yap: yeni proje aç, şablondan başlat, ara, sil

---

## Faz 5: Sürüm Geçmişi, Paylaşım ve Yayınlama
- [ ] Snapshot (sürüm kaydetme ve eski sürüme geri dönme) endpoint'lerini ve arayüzünü ekle
- [ ] Salt-okunur paylaşım linki (`GET /api/share/:slug` ve `/share/:slug` sayfası) oluştur
- [ ] Başlangıç için 3 hazır örnek şema şablonu ekle (E-Ticaret, SaaS Multi-Tenant, Blog/CMS)
- [ ] Kök dizine `docker-compose.yml` (PostgreSQL + Server + Client) ekle
- [ ] Profesyonel `README.md` yaz (ekran görüntüsü/GIF, mimari kararlar, kurulum adımları, canlı demo linki)
- [ ] Frontend ve Backend'i canlıya al (örn. Vercel + Render/Railway) ve uçtan uca son testi yap