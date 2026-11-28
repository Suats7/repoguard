# Security Policy / Güvenlik Politikası

## Desteklenen Sürüm / Supported Versions

| Branch / Sürüm | Destek Durumu |
| --- | --- |
| `main` (`v1.0.x`) | Aktif olarak destekleniyor / Actively supported |

## Güvenlik ve Gizlilik Mimarisi

- **RepoGuard** istemci taraflı çalışan bir uygulamadır; harici bir arka uç sunucusu veya veritabanı tutmaz.
- İsteğe bağlı girilen GitHub Personal Access Token ve Gemini API anahtarı yalnızca kullanıcının kendi tarayıcısındaki `localStorage` alanında saklanır.
- Gemini Interactions API çağrıları `store: false` bayrağıyla doğrudan tarayıcıdan gönderilir.

## Güvenlik Açığı Bildirimi / Reporting a Vulnerability

Bir güvenlik açığı tespit ettiğinde lütfen anahtar/kimlik bilgisi ifşa etmeden:

1. Depo sekmesindeki **Security → Advisories → Report a vulnerability** akışını kullan, veya
2. Yeniden üretilebilir adımları hassas veri içermeyen şekilde paylaş.

En geç 72 saat içinde geri dönüş yapılır ve düzeltme önceliklendirilir.
