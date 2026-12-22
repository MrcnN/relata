# CLAUDE.md — Relata (Görsel Veritabanı Şema Tasarımcısı)

> **ANA KURAL:** Tahmin etme. Kararsız kaldığında sor.

Bu kural projedeki diğer tüm kuralların üstündedir. Bir gereksinim, mimari tercih, veri modeli detayı, arayüz davranışı veya kapsam belirsizse varsayım yapıp ilerleme; kod yazmadan önce kısa ve net bir soruyla kullanıcıdan onay al.

---

Bu dosya, **Relata** projesini geliştirirken Claude'un uyacağı mimari, tasarım, kodlama ve görev takip kurallarını tanımlar. Her oturuma başlamadan önce bu dosyayı, ardından `TODO.md` ve `TODOlist.md` dosyalarını oku.

---

## 1. Proje Özeti ve Hedef

**Relata**, kullanıcıların tarayıcı üzerinde veritabanı tablolarını, kolonlarını ve yabancı anahtar (Foreign Key) ilişkilerini görsel olarak tasarlayıp tek tıkla çalışır **PostgreSQL**, **MySQL** ve **Microsoft SQL Server (T-SQL)** `CREATE TABLE` scriptlerine dönüştürebildiği, şemalarını kaydedip ekiple paylaşabildiği Full-Stack bir ER Diyagram uygulamasıdır.

### Temel Yetenekler
- Sürükle-bırak (drag & drop) tablo düğümleri, yakınlaştırma/kaydırma (pan & zoom) ve mini harita (minimap).
- Kolon yönetimi: veri tipleri (`INT`, `BIGINT`, `VARCHAR`, `TEXT`, `UUID`, `BOOLEAN`, `DECIMAL`, `TIMESTAMP`, `JSONB`), kısıtlar (`PK`, `FK`, `UNIQUE`, `NOT NULL`, `DEFAULT`, `AUTO_INCREMENT/SERIAL`).
- İlişki çizimi: `1:1`, `1:N`, `N:M` (ara tablo/junction table oluşturma desteği), `ON DELETE` / `ON UPDATE` kuralları.
- Canlı SQL DDL üretimi (PostgreSQL, MySQL & T-SQL diyalekt seçimi, kopyalama ve `.sql` indirme).
- Gerçek zamanlı şema doğrulama (eksik PK, uyumsuz FK veri tipi, tekrar eden kolon adı, eksik indeks önerileri).
- JSON içe/dışa aktarma (import/export) ve temel `CREATE TABLE` SQL metninden diyagram oluşturma.
- Kullanıcı hesapları, projeleri Microsoft SQL Server veritabanında saklama, sürüm anlık görüntüleri (snapshots) ve salt-okunur (read-only) paylaşım linki.

---

## 2. Teknoloji Yığını (Tech Stack)

Bu proje **React + JavaScript + SQL** üzerine kuruludur. Gereksiz yere TypeScript veya ağır ek frameworkler dayatma; sade, okunabilir ve modern ES2022+ JavaScript kullan.

### Frontend (`/client`)
- **Framework:** React 18+ (Vite)
- **Dil:** JavaScript (ES Modules, karmaşık fonksiyonlarda JSDoc yorumları)
- **Diyagram Motoru:** `@xyflow/react` (React Flow)
- **State Yönetimi:** `zustand` (undo/redo geçmişi dahil)
- **Stil:** Tailwind CSS (özel renk tokenları `tailwind.config.js` ve CSS değişkenleri ile tanımlanacak)
- **İkonlar:** `lucide-react`

### Backend (`/server`)
- **Runtime & Framework:** Node.js + Express (ESM)
- **Veritabanı:** Microsoft SQL Server (T-SQL)
- **SQL Erişimi:** `mssql` (`msnodesqlv8` / `tedious`) — ORM yerine parametreli saf T-SQL sorguları ve `/server/db/migrations` altında sıralı `.sql` migration dosyaları kullanılacak.
- **Kimlik Doğrulama:** `bcryptjs` + `jsonwebtoken` (JWT) + tek tıkla "Demo Hesabı" girişi.

---

## 3. Tasarım Sistemi ve Renk Paleti (ZORUNLU)

Arayüzdeki tüm bileşenler aşağıdaki renk paletine ve anlamsal kurallara kesin olarak uymalıdır. Palet dışına rastgele renk ekleme.

### Ana Renk Tokenları
| Rol | Hex | Kullanım Alanı |
| --- | --- | --- |
| Lacivert (ana koyu renk) | `#0a1128` | Üst gezinme çubuğu (navbar), koyu yan paneller, tablo başlık şeritleri |
| Kırmızı (birincil buton, vurgu) | `#dc2626` | Birincil marka CTA butonları (örn. "SQL Dışa Aktar", "Kaydet"), tehlike, bloklama |
| Açık kırmızı (hover, simge, bağlantı) | `#ef4444` | Kırmızı simge vurguları, tehlike/uyarı bağlantıları ve ikincil hover |
| Koyu kırmızı (buton hover/active) | `#b91c1c` | Birincil kırmızı butonun `:hover` ve `:active` durumları |
| Üst etiket | `#f87171` | Koyu zemin üzerindeki üst etiketler (eyebrow / badge / küçük kategori vurgusu) |
| Beyaz | `#ffffff` | Kart zeminleri, tablo düğümü gövdesi, modallar |
| Metin (ana / gövde / ikincil) | `#111827`, `#374151`, `#6b7280` | Başlıklar `#111827`, gövde `#374151`, yardımcı/tip açıklamaları `#6b7280` |
| Kenarlık | `#e5e7eb`, `#d1d5db` | İnce ayırıcılar `#e5e7eb`, giriş alanları ve kart kenarlıkları `#d1d5db` |
| Açık zemin | `#f8fafc`, `#f9fafb`, `#f1f5f9` | Açık tema canvas zemini `#f8fafc`, yan panel `#f9fafb`, hover/satır vurgusu `#f1f5f9` |

### Koyu Tema (Kapak ve Koyu Canvas Stili)
- **Zemin:** `#0b1a33`
- **Çizgiler / Grid / Kenarlıklar:** `#3b5478`
- **Vurgu Kuralı:** Kırmızı (`#dc2626` / `#f87171`) koyu temada **yalnızca küçük vurgu olarak** kullanılır; geniş alanları kırmızıya boyama.

### Bilgi Kutuları (Callouts & Şema Doğrulama Bildirimleri)
Şema doğrulama paneli, kullanıcı bildirimleri ve SQL uyarıları bu 4 semantik stile göre tasarlanır:
| Tür | Kenar | Zemin | Etiket / Metin | Kullanım Örneği |
| --- | --- | --- | --- | --- |
| `not` (info) | `#2563eb` | `#eff6ff` | `#1e40af` | Genel bilgi, N:M ara tablo açıklaması |
| `ipucu` (tip) | `#16a34a` | `#f0fdf4` | `#166534` | Performans önerisi (örn. "FK kolonuna indeks ekle") |
| `uyarı` (warning) | `#d97706` | `#fffbeb` | `#92400e` | İsimlendirme veya nullable FK uyarısı |
| `kritik` (danger) | `#dc2626` | `#fef2f2` | `#991b1b` | Hatalı/kırık ilişki, tekrar eden kolon, eksik PK bloklaması |

### Kritik Anlamsal Renk Kuralı
- **Mavi (`#2563eb`)** etkileşim ve seçim rengidir: seçili tablo düğümü kenarlığı, aktif ilişki çizgisi (edge), bağlantı tutamaçları (handles), input focus halkası ve aktif sekmelerde **mavi** kullan.
- **Kırmızı (`#dc2626`)** anlamını korur: yalnızca **birincil marka butonu**, **tehlike (silme)** ve **bloklama (kritik doğrulama hatası)** durumlarında kullan. Seçim veya sıradan hover için kırmızı kullanma.

---

## 4. Klasör Yapısı

```text
relata/
├── CLAUDE.md
├── TODO.md                # Yüksek seviyeli fazlar, kilometre taşları ve mimari notlar
├── TODOlist.md            # Atomik, tik atılabilir geliştirme kontrol listesi
├── client/                # React + Vite + Tailwind + React Flow
│   ├── src/
│   │   ├── components/
│   │   │   ├── canvas/    # TableNode, RelationEdge, CanvasToolbar, Minimap
│   │   │   ├── inspector/ # Sağ panel: Tablo/Kolon/İlişki düzenleyici
│   │   │   ├── sql/       # SQL önizleme drawer, diyalekt seçici, indir/kopyala
│   │   │   ├── diagnostics/ # Info/Tip/Warning/Danger şema doğrulama paneli
│   │   │   └── ui/        # Button, Modal, Callout, Badge (renk paletine uyumlu)
│   │   ├── engine/        # Saf JS: sqlGenerator.js, schemaValidator.js, sqlParser.js
│   │   ├── store/         # Zustand store (nodes, edges, history, theme)
│   │   ├── services/      # Backend API istemcisi
│   │   └── pages/         # Dashboard, Editor, ShareView, Auth
└── server/                # Node.js + Express + mssql (T-SQL)
    ├── db/
    │   ├── pool.js
    │   └── migrations/    # 001_init.sql, 002_snapshots.sql vb.
    ├── routes/            # auth, projects, snapshots, share
    ├── middleware/        # authMiddleware, errorHandler, rateLimiter
    └── index.js
```

---

## 5. Kodlama Standartları ve Mimari Kurallar

1. **Saf Motor Ayrımı (`/client/src/engine`):** SQL üretimi (`sqlGenerator.js`), şema doğrulama (`schemaValidator.js`) ve SQL ayrıştırma (`sqlParser.js`) React bileşenlerinden tamamen bağımsız, saf JavaScript fonksiyonları olarak yazılmalıdır. Bu modüller için birim testleri (Vitest) yazılacaktır.
2. **SQL Güvenliği:** Backend'deki tüm veritabanı sorgularında `@param` (`.input(...)`) şeklinde **parametreli T-SQL sorgusu** kullan; asla string birleştirme (concatenation) ile SQL yazma.
3. **Veri Modeli Tutarlılığı:** Her tablo ve kolonun kalıcı bir `id` değeri (`crypto.randomUUID()`) olmalıdır. İlişkiler (edges) tablo/kolon adına değil, `id` değerine bağlanır; böylece kullanıcı tablo veya kolon adını değiştirdiğinde bağlantılar kopmaz.
4. **Diyalekt Doğruluğu:**
   - PostgreSQL için: `SERIAL` / `BIGSERIAL`, `UUID`, `JSONB`, `TIMESTAMPTZ`, çift tırnak `"table_name"` kaçışı.
   - MySQL için: `AUTO_INCREMENT`, `CHAR(36)` (UUID eşdeğeri), `JSON`, `DATETIME`, backtick `` `table_name` `` kaçışı.
   - Microsoft SQL Server (T-SQL) için: `IDENTITY(1,1)`, `UNIQUEIDENTIFIER`, `NVARCHAR(MAX)` (JSON eşdeğeri), `DATETIME2`, `BIT`, köşeli parantez `[table_name]` kaçışı.
5. **Erişilebilirlik ve Klavye Kısayolları:** `Ctrl/Cmd + Z` (geri al), `Ctrl/Cmd + Shift + Z` (ileri al), `Delete/Backspace` (seçili düğüm/ilişki silme — silmeden önce onay veya geri alınabilir işlem), `Ctrl/Cmd + S` (kaydet).
6. **Hata Yönetimi:** Boş/sessiz `catch` bloğu bırakma. Kullanıcıya anlaşılır Türkçe arayüz mesajları göster.

---

## 6. Görev Takibi (`TODO.md` ve `TODOlist.md` Çalışma Kuralı)

Projede iki farklı takip dosyası vardır ve her görev sonunda güncellenmelidir:
- **`TODO.md`:** Faz bazlı büyük resim, mimari kararlar ve kilometre taşları. Bir fazdaki tüm maddeler bittiğinde ilgili fazın durumunu (`Planlandı` → `Devam Ediyor` → `Tamamlandı`) güncelle.
- **`TODOlist.md`:** Günlük ve atomik yapılacaklar listesi. Bir alt görevi bitirip test ettiğinde `[ ]` işaretini `[x]` yap. Yeni teknik borç veya ek görev çıkarsa ilgili fazın altına ekle.

---

## 7. Tamamlanma Kriteri (Definition of Done)

Bir görevi tamamlandı olarak işaretlemeden önce:
- Tarayıcı konsolunda hata/uyarı olmadığını doğrula.
- Renklerin 3. bölümdeki palet ve mavi/kırmızı anlamsal kurallarına uyduğunu kontrol et.
- İlgili engine fonksiyonu değiştiyse birim testlerini (`npm test`) çalıştır.
- `TODOlist.md` (ve gerekiyorsa `TODO.md`) dosyasını güncelle.