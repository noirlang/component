# Changelog

## 0.2.0

API'de yalnızca eklemeler var; 0.1 kullanan kod değişmeden derlenir ve çalışır. Görünüm ise bilerek değişti:

- **Yeni palet:** yeşil Tokyo Night yerine siyah-beyaz. Koyu tema rgb(30,30,30) + beyaz, açık tema krem + siyah; `--nc-accent` monokrom. Eski rengi isteyen `:root { --nc-accent: … }` ile geri alır.
- **Fontlar:** `--nc-font-sans` (Geist), `--nc-font-display` (Cal Sans, başlıklarda), `--nc-font-mono` (Geist Mono). Yüklenmezse sistem fontu.
- **Bol iPhone hareketi:**
  - Dialog, Popover, Menu, Select ve CommandPalette kendisini açan düğmenin şeklinden büyür, kapanınca ona geri erir. Kısayolla açılan palet yukarıdan düşer.
  - Cam düğmeler basınca şişer, basılan noktada ışık yanar, sürüklenince parmağı lastik gibi izleyip esner, bırakınca yaylanır.
  - Değişen etiketler harf harf dönüşür: "Yükleniyor…" → "Yüklendi" ortak harfleri tutar, gerisi bulanıp gelir (ActionButton, SlideToConfirm, toast başlığı).
  - Switch topuzu sürüklenir; Segmented'in seçili parçası ve TabBar balonu sürüklenip bırakıldığı yere oturur.
  - Menü ve Select vurgusu satırdan satıra kayar.
  - Toast'lar Dynamic Island gibi küçük bir haptan açılır, iOS bildirimleri gibi yığılır, üzerine gelince açılır.
  - Seçim göstergeleri kayarken esner ve artık geçtikleri etiketi örtmez; Tabs içeriği yöne göre kayar; Checkbox basınca sıkışıp zıplar; tema değişimi dokunulan noktadan dairesel açılır (`themeTransition`). Yeni spring: `spring.bouncy`.
- Yeni: `Counter` (yuvarlanan rakamlar).

- Yeni: `ActionButton` (süren işler için; ikon ayrı damla, basınca gövdeye katılır), `ButtonGroup` + `ButtonGroupItem` + `ButtonGroupSeparator` (roving tabindex, `glass`, `reveal`), `Select` (cam liste, harfle atlama), `SlideToConfirm`, `Accordion`.
- `Segmented`: `lens` ile seçim cam merceğe döner.
- `Input`: `clearable`, `clearLabel`.
- `Field`: hata belirince kontrol kısa sallanır (`shake`, varsayılan açık; reduced-motion'da kapalı).
- `toast`: `success`, `info`, `loading`, `update`, `promise`.
- Gerçek cam mercek (WebGL2, ek paket yok): `Switch` ve `Slider` topuzu basılıyken, `SlideToConfirm` topuzu tutulunca, `Segmented lens` seçimi kayarken arkasındakini büker, büyütür, kenarında renk ayrışması ve ışık oluşur. Yalnızca hareket sırasında çizer; durunca CSS görünümü geri gelir. WebGL2 yoksa, saydamlık ya da hareket azaltıldıysa hiç çalışmaz. `Switch`/`Slider` için `lens={false}` kapatır.
- `ActionButton`: opak tonlarda damla gövdeye yapışkan bir boyunla akar (SVG goo filtresi).
- `IconArrow`.
