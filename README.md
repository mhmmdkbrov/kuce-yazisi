# Küçə yazısı

Bakı və Sumqayıt küçələrində rəqəm və söz "yazan" qaçış, yeriyiş və velosiped marşrutları tapır. Server yoxdur, hər şey brauzerdə işləyir.

- Mətni və məsafəni yaz, ərazini xəritədə seç və ya **Mənə yaxın** düyməsini bas.
- Marşrutları oxşarlıq faizi ilə müqayisə et, GPX yüklə.
- **Qaçışa başla**: telefonda yerini göstərir, dönüşləri deyir, yoldan çıxanda xəbərdarlıq edir.

## GitHub Pages-də açmaq

1. Repo-nu `main` branch-ə push et.
2. **Settings → Pages → Source: GitHub Actions** seç.
3. **Actions → Site → Run workflow** bas (`refresh` işarəli qalsın). Bu, təzə xəritəni və Sumqayıtı yükləyib saytı açır.

Xəritə hər ay avtomatik yenilənir.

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
