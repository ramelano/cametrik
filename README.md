# Cametrik — Cam Balkon Teklif, Müşteri & Muhasebe

MARH-LAB tarafından geliştirilen Cametrik, cam balkon firmaları için teklif hazırlama (ISO teknik çizim, A4 PDF), müşteri arşivi ve genel muhasebe uygulaması. Vite + React, GitHub Pages'te yayınlanır: https://ramelano.github.io/cametrik/

## Geliştirme

```bash
npm ci
npm run dev        # http://localhost:5173
npm run typecheck  # tsc --noEmit
npm test           # vitest
npm run build      # dist/
```

Node.js 22 önerilir.

## Giriş bilgileri

Giriş bilgileri depoda **tutulmaz**. Firma hesapları yönetici panelinden / Supabase dashboard'dan; yönetici kullanıcı adı ve şifresi Edge Function ortam değişkenleriyle (`MARHLAB_ADMIN_USERNAME`, `MARHLAB_ADMIN_PASSWORD`, `MARHLAB_AUDIT_SECRET`) ayarlanır.

## Supabase bulut eşitlemesi

Supabase bilgileri yoksa uygulama hata vermeden `localStorage` ile yerel modda çalışır. Yerel geliştirme için `.env.example` dosyasını `.env` olarak kopyalayıp `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değerlerini doldurun.

GitHub Pages dağıtımı için repository **Settings → Secrets and variables → Actions** altında aynı adlı iki secret tanımlıdır; workflow bunları build aşamasına geçirir. Anon anahtar tarayıcı paketine gömüldüğü için veri güvenliği Supabase tarafındaki Row Level Security politikalarına bağlıdır (bkz. `supabase/` ve güvenli kimlik doğrulama geçişi).

Bağlantı yokken yazma işlemleri cihazdaki kuyruğa alınır; bağlantı gelince ve dakikada bir otomatik yeniden denenir. Kalıcı olarak başarısız olan işlemler silinmez, "N değişiklik kaydedilemedi" uyarısında "Tekrar dene" ile yeniden gönderilebilir.

Genel Muhasebe bulut eşitlemesi için `supabase/member-finance.sql`, yönetici denetim günlüğü için `supabase/admin-audit.sql` bir kez çalıştırılmalıdır.

## Yedekleme

Teklif ekranındaki **JSON Dışa Aktar** firma ayarları, müşteriler, teklifler, çöp kutusu ve muhasebe hareketlerini (silinen hareket kayıtlarıyla) tek dosyaya yazar. Eski yedek dosyaları içe aktarılabilir; bunlarda muhasebe bulunmadığından mevcut muhasebe kayıtlarına dokunulmaz.

## CI / Dağıtım

`.github/workflows/deploy-pages.yml`: `main` dalına her push'ta typecheck → test → build → GitHub Pages. `keepalive.yml` Supabase ücretsiz projesinin duraklatılmaması için 3 günde bir küçük bir okuma isteği yapar.

## Graphify ile mimari harita (geliştirme aracı)

Graphify, uygulamanın parçası değildir. Teklif, cam siparişi, PDF ve ön muhasebe
bağlantılarını koddan yerel olarak çıkarır. Kullanıcı verisine veya canlı
Supabase'e bağlanmaz; API anahtarı gerekmez. Ağın hangi kaynak sürümüne ait
olduğu `graphify-out/provenance.json` dosyasında kayıtlıdır.

**Windows (PowerShell):**

```powershell
py -3 -m venv .graphify-venv
.\.graphify-venv\Scripts\python.exe -m pip install -r requirements-graphify.txt
.\.graphify-venv\Scripts\python.exe scripts/refresh_graphify.py
Start-Process .\graphify-out\graph.html
```

**Linux / macOS:**

```bash
python3 -m venv .graphify-venv
.graphify-venv/bin/python -m pip install -r requirements-graphify.txt
.graphify-venv/bin/python scripts/refresh_graphify.py
```

İlk yenileme, Graphify’ın sabit sürümlü görselleştirme kütüphanesini indirip
bütünlüğünü doğrular; sonraki HTML haritası internet bağlantısı olmadan açılır.
Sonraki kod değişikliğinden önce ve sonra yalnızca yenileme komutunu çalıştırmak
yeterli. `graphify-out/graph.html` etkileşimli ağ, `GRAPH_REPORT.md` mimari
özet ve `graph.json` sorgulanabilir veridir. Örnek (aynı Python ortamıyla):

```bash
python -m graphify explain "studioProfit" --graph graphify-out/graph.json
python -m graphify affected "computeReceivables" --graph graphify-out/graph.json
python -m graphify callers "recordedGlassJobCosts" --graph graphify-out/graph.json
```

Sadece JS/TS kaynakları, Edge Function kodu ve statik SQL şemaları incelenir;
CSS, dinamik çalışma zamanı, veritabanındaki gerçek kayıtlar ve bazı bildirim/
test bağlantıları bu haritada tam temsil edilmez. Model tahminleri kaynak koda
ve testlere karşı doğrulanmalıdır. Harita ve sanal ortam Git tarafından
izlenmez. [Graphify kaynak projesi](https://github.com/Graphify-Labs/graphify).
