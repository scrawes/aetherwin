<div align="center">

<img src="public/aetherwin-logo.svg" alt="AetherWin Logo" width="88" height="88" />

# AetherWin

**Windows 11 için Modern, Açık Kaynak Performans, Temizlik ve Arka Plan Koordinasyon Merkezi**

[English](README.md) · [Türkçe](README.tr.md)

</div>

---

## AetherWin Nedir?

**AetherWin**, Windows 11'in performansını artırmak, gereksiz sistem/önbellek dosyalarını güvenle temizlemek, arka planda kaynak tüketen uygulamaları kontrol altına almak ve PC'yi sistem tepsisinde ultra düşük kaynak kullanımıyla koordine etmek için **Tauri v2 + Rust + Win32 API** mimarisiyle geliştirilmiş tamamen açık kaynaklı bir optimizasyon merkezidir.

### Neden AetherWin?
- **Sıfır Şişkinlik (Native Rust + Win32):** Ağır Electron uygulamalarının aksine, sistem tepsisine küçüldüğünde neredeyse hiç RAM/CPU harcamayan saf Rust arka plan koordinatörüyle çalışır.
- **%100 Şeffaf ve Geri Alınabilir:** Her Windows 11 kayıt defteri ayarı değiştirilmeden önce orijinal değeri JSON yedeğine kaydedilir. Tek tıkla geri alma (**Revert**), **Tümünü Geri Al** ve **Windows Sistem Geri Yükleme Noktası** oluşturma desteği vardır.
- **Gizlilik Odaklı:** Reklam yok, telemetri yok, kişisel dosyalara veya tarayıcı şifre/çerezlerine asla dokunulmaz.

---

## Ekran Görüntüleri

| Aktif Güvenlik Kalkanı & Tehdit Avcısı | Özelleştirilebilir Masaüstü Overlay (BT + Medya) |
| :---: | :---: |
| ![Güvenlik Kalkanı](docs/screenshots/06_security.png) | ![Masaüstü Overlay](docs/screenshots/07_overlay.png) |

| Genel Bakış Merkezi | Performans Modu & Güç Planları |
| :---: | :---: |
| ![Genel Bakış](docs/screenshots/01_overview.png) | ![Performans Modu](docs/screenshots/02_performance.png) |

| Akıllı Gereksiz Dosya Temizleyici | Ağ & Sistem Bakım Araçları |
| :---: | :---: |
| ![Gereksiz Temizleyici](docs/screenshots/03_cleaner.png) | ![Ağ ve Bakım](docs/screenshots/04_maintenance.png) |

<p align="center">
  <img src="docs/screenshots/05_tweaks.png" alt="Windows 11 Optimum Sistem Ayarları — Obsidian Koyu Tema" width="85%" />
</p>

---

## Temel Özellikler

- **Genel Bakış Merkezi:** Canlı Sistem Sağlık Skoru (0–100), gerçek zamanlı CPU/RAM grafikleri, disk durumu ve tek tıkla **Hızlandır / RAM Optimize Et / Arka Planı Temizle** aksiyonları.
- **Performans Modu & Güç Planları:** Dengeli, Performans/Oyun ve Eco Verimlilik profilleri arasında anında geçiş; gizli **Nihai Performans (Ultimate Performance)** güç planını tek tıkla açma.
- **Akıllı Gereksiz Dosya Temizleyici:** `%TEMP%`, `Windows\Temp`, tarayıcı medya/kod önbellekleri, DirectX/NVIDIA/AMD shader önbellekleri, çökme dökümleri, Explorer küçük resimleri, Windows Update önbelleği ve Geri Dönüşüm Kutusu tarama/temizleme.
- **Arka Plan Uygulama Koruması:** Kritik Windows 11 sistem işlemleri kilitlidir. Arka plan yüklerine doğrudan Windows 11'in yerel **EcoQoS Verimlilik Modu** uygulanabilir, beyaz liste tanımlanabilir veya tek tıkla kapatılabilir.
- **Power-User Windows 11 Optimum Ayarlar:** Oyun Modu, Xbox Game DVR kapatma, HAGS, UWP arka plan kısıtlama, 20ms hızlı menü tepkisi, klasik sağ tık menüsü, Başlat Menüsü Bing aramasını kapatma, telemetri azaltma ve ağ kısıtlama (Network Throttling) kaldırma dahil 14 doğrulanmış ayar.
- **Başlangıç Yöneticisi:** Windows 11'in yerel `StartupApproved` bayraklarıyla açılış uygulamalarını silmeden açıp kapatma.
- **Otonom Arka Plan Koordinatörü (Oto-Pilot):** Oyun veya ağır bir uygulama açıldığında Performans Modunu otomatik devreye alır, kapandığında Dengeli Moda döner; RAM eşik değeri aşıldığında otomatik hafifletme yapar ve tüm aksiyonları **Sistem Günlüğüne (Audit Log)** kaydeder.
- **Çift Dilli Arayüz:** Uygulama içinden anında **Türkçe / İngilizce** dil değişimi.

---

## Kaynaktan Derleme

### Gereksinimler
- Windows 11 (x64)
- Rust 1.80+ (`x86_64-pc-windows-msvc` + Visual Studio C++ Build Tools)
- Node.js 20+

```powershell
npm install
npm run tauri dev     # Geliştirme modu
npm run tauri build   # Kurulum paketi (.exe / .msi) üretimi
```

## Lisans

[MIT Lisansı](LICENSE) altında açık kaynaklı olarak paylaşılmaktadır.
