# Küçə yazısı

Bakı və Sumqayıt küçələrində rəqəm və söz "yazan" qaçış, yeriyiş və velosiped marşrutları tapır. Server yoxdur, hər şey brauzerdə işləyir.

- Mətn (iki sətirə qədər), hazır forma, öz rəsmin və ya sadə loqo seç.
- Məsafəni yaz, ərazini xəritədə seç və ya **Mənə yaxın** düyməsini bas.
- Marşrutları oxşarlıq faizi ilə müqayisə et, xətti dartıb əllə düzəlt.
- Məsafə tövsiyəsi: eyni yazını başqa məsafələrdə real küçələrdə sınayıb neçə km-in daha oxunaqlı alındığını göstərir.
- **Dostuna göndər**: marşrut linkin içində gedir, qarşı tərəf telefonda hazır açır.
- **Starta get**: başlanğıc nöqtəsini Google Maps və ya Waze-də açır.
- GPX, TCX və story şəkli yüklə.
- **Qaçışa başla**: telefonda yerini göstərir, dönüşləri deyir, yoldan çıxanda xəbərdarlıq edir.

**Sayt:** https://mhmmdkbrov.github.io/kuce-yazisi/

`main` branch-ə hər push saytı yeniləyir. Xəritə hər ay avtomatik yenilənir, istəsən **Actions → Site → Run workflow** ilə özün yenilə.

## Kompüterdə açmaq

```
python -m http.server 8000
```

Sonra `http://localhost:8000` aç. Faylı birbaşa açmaq işləmir, çünki xəritə məlumatı ayrıca yüklənir.

## Fayllar

| Fayl | İşi |
|---|---|
| `core.js` | axtarış: yerləşdirmə, küçəyə oturtma, qadağalar, oxşarlıq |
| `live.js` | canlı rejim: irəliləyiş, dönüş, yoldan çıxma |
| `shapes.js` | hazır formalar, rəsm və şəkil konturu |
| `app.js`, `index.html` | xəritə və interfeys |
| `worker.js` | axtarışı ayrıca axında işlədir |
| `regions.json` | şəhərlər və sərhədləri |
| `scripts/build_data.py` | OpenStreetMap-dən `data/` hazırlayır |
| `scripts/check.js` | marşrutları və canlı rejimi yoxlayır |

## Məhdudiyyətlər

- Xəritədə səhv və ya bağlı yol ola bilər. Çıxmazdan əvvəl marşruta bax və yol hərəkəti qaydalarına əməl et.
- Ekran sönəndə brauzer GPS-i dayandıra bilər. Fəaliyyəti Strava və ya saatla yaz.

## Məlumat mənbəyi

Xəritə məlumatı © [OpenStreetMap iştirakçıları](https://www.openstreetmap.org/copyright), ODbL 1.0. İlkin Bakı məlumatı [MetaBaku](https://github.com/nomadical/metabaku) (MIT) layihəsinin OSM çıxarışından hazırlanıb.
