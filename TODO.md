# TODO.md — Relata Proje Yol Haritası

**Proje:** Relata (Görsel Veritabanı Şema Tasarımcısı)  
**Stack:** React (Vite) · JavaScript · Tailwind CSS · React Flow · Node.js/Express · Microsoft SQL Server (T-SQL)  

---

## Faz Durum Özeti

| Faz | Kapsam | Durum |
| --- | --- | --- |
| Faz 1 | Proje İskeleti, Tasarım Sistemi ve Tema Altyapısı | Tamamlandı |
| Faz 2 | İnteraktif ER Diyagram Canvas ve Tablo/İlişki Yönetimi | Tamamlandı |
| Faz 3 | SQL Üretici (PostgreSQL/MySQL/T-SQL), Doğrulama Motoru ve JSON/SQL Import | Tamamlandı |
| Faz 4 | Backend API, SQL Server Kalıcılık, Auth ve Demo Modu | Tamamlandı |
| Faz 5 | Sürüm Geçmişi, Salt-Okunur Paylaşım, Testler ve Canlıya Alma | Devam Ediyor (Çekirdek Özellikler & Docker Tamamlandı; README/Deploy Beklemede) |

---

## Faz 1: Proje İskeleti, Tasarım Sistemi ve Tema Altyapısı
**Hedef:** Frontend ve backend klasör yapısını kurmak, renk paletini Tailwind tokenlarına bağlamak ve temel UI bileşenlerini (Button, Modal, Callout, Navbar) çalışır hale getirmek.
- **Çıktı:** Açık tema ve koyu kapak/canvas teması (`#0b1a33` / `#3b5478`) arasında geçiş yapabilen, renk kurallarına %100 uyumlu boş editör kabuğu.

## Faz 2: İnteraktif ER Diyagram Canvas ve Tablo/İlişki Yönetimi
**Hedef:** React Flow tabanlı sürükle-bırak canvas üzerinde tablo oluşturma, kolon ekleme/düzenleme, kolonlar arası görsel FK çizimi (`1:1`, `1:N`, `N:M`) ve Undo/Redo akışını bitirmek.
- **Çıktı:** Kullanıcı tarayıcıda eksiksiz bir veritabanı şemasını görsel olarak tasarlayıp düzenleyebilir (localStorage otomatik kaydı ile).

## Faz 3: SQL Üretici, Doğrulama Motoru ve Import/Export
**Hedef:** Saf JavaScript motorunu (`/client/src/engine`) yazmak: PostgreSQL & MySQL uyumlu `CREATE TABLE` + `FOREIGN KEY` + `INDEX` üretimi, 4 seviyeli şema doğrulama (info/tip/warning/danger), JSON dışa/içe aktarma ve temel SQL DDL içe aktarma.
- **Çıktı:** Çizilen diyagram anlık olarak temiz SQL koduna dönüşür, `.sql` olarak indirilir ve birim testlerle doğrulanır.

## Faz 4: Backend API, SQL Server Kalıcılık ve Kimlik Doğrulama
**Hedef:** Express + Microsoft SQL Server (`mssql` / T-SQL) API katmanını kurmak; kullanıcı kayıt/giriş, tek tıkla "Demo Hesabı" girişi ve projelerin veritabanında CRUD yönetimini sağlamak.
- **Çıktı:** Projeler Microsoft SQL Server'da saklanır, dashboard ekranından yönetilir.

## Faz 5: Sürüm Geçmişi, Paylaşım, Cila ve Deployment
**Hedef:** Şema anlık görüntüleri (snapshots), salt-okunur paylaşım linki (`/share/:slug`), hazır örnek şablonlar (E-Ticaret, SaaS, Blog), Docker Compose kurulumu ve canlı demo yayını.
- **Çıktı:** Portföyde doğrudan linkle açılıp test edilebilen, %100 çalışır, dokümante edilmiş ürün.

---

## Mimari Kararlar Günlüğü (ADR)
- **Karar 1:** İlişkiler (edges) isim yerine benzersiz `tableId` ve `columnId` üzerinden bağlanacak (rename güvenliği).
- **Karar 2:** Backend'de ORM yerine `mssql` ile parametreli saf T-SQL ve manuel `.sql` migration dosyaları kullanılacak (SQL yetkinliğini doğrudan göstermek için).
- **Karar 3:** Canvas seçim/etkileşim rengi mavi (`#2563eb`), birincil aksiyon/tehlike/bloklama rengi kırmızı (`#dc2626`) olarak sabitlenecek.