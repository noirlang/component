# noir-components

iOS 27 liquid glass'tan esinlenen React component paketi (`packages/components`, npm: `@noirlang/components`) ve onu gösteren tek sayfalık demo (`apps/site`). Bun workspace.

Paketi **başka bir projede kullanmak** için: `SKILL.md`. Bu dosya **bu depoda çalışmak** içindir.

## Komutlar

```sh
bun install
bun run dev          # site, http://localhost:5180 — kütüphanenin kaynağını alias ile kullanır, build gerekmez
bun run typecheck    # paket + site
bun run build        # paket: dist/index.js + dist/styles.css + .d.ts; ardından site
```

Değişiklik "bitti" sayılmadan önce: `bun run typecheck` ve `bun run build` temiz geçmeli, değişen component sitede koyu ve açık temada, 390px ve masaüstü genişlikte açılıp bakılmalı.

## Yapı

```
packages/components/src/
  styles/tokens.css      renk, cam, yarıçap, easing tokenları (--nc-*)
  styles/base.css        box-sizing, buton sıfırlama, focus halkası, reduced-motion
  styles/glass.css       .nc-glass / .nc-glass-strong, Ambient
  styles/controls.css    Temel grubun stilleri
  styles/overlays.css    Katmanlar grubunun stilleri
  styles/navigation.css  Navigasyon grubunun stilleri
  styles/content.css     İçerik grubunun stilleri
  glass/refraction.ts    useRefraction: displacement haritası + SVG backdrop filtresi
  glass/lens.ts          useLens: WebGL2 mercek (kontrollerin topuz/seçim merceği), tek paylaşılan bağlam
  internal/modal.ts      useModal: odak tuzağı, Escape, scroll kilidi, odak iadesi, modal yığını
  internal/morph.tsx     MorphPanel: yüzey kendisini açan kontrolün şeklinden büyür, kapanınca ona döner
  internal/jelly.ts      useJelly: cam düğmeye basınca şişme, parmağı lastik gibi izleme, yaylanarak dönüş
  internal/SwapText.tsx  metin değişince harf harf dönüşüm (ortak harfler yerinde kalıp kayar)
  internal/util.ts       cx, mergeRefs, vars, isBrowser
  motion.ts              spring.snappy / smooth / soft / bouncy, fade
  icons.tsx              paketin kendi kullandığı birkaç satır içi ikon
  <Component>.tsx        componentler (küçük akrabalar aynı dosyada: Button+IconButton, Dialog+Confirm…)
  index.ts               public API — yalnızca buradan export edilen şeyler pakettir
  entry.ts               yalnızca build girişi: CSS'i dist/styles.css'e çeker (index.ts CSS import ETMEZ)
apps/site/src/
  meta.ts                component kayıtları (id, group, name, desc) — JSX'siz, vite.config de okur
  docs.tsx               her kayıt için canlı demo ve kod örneği
  App.tsx                kabuk: Toolbar, kenar menü, TabBar, CommandPalette, Toaster
  ui.tsx                 Stage (demo alanı + zeminler), Code (kopyalanabilir blok)
  site.css               yalnızca site stilleri
apps/site/seo.ts         vite eklentisi: canonical/OG adresleri, JSON-LD, tarayıcı-dışı botlar için statik içerik
apps/site/public/        favicon.svg (Camiro "N"), apple-touch-icon.png, og.png, robots.txt, sitemap.xml
```

Site `https://component.noirlang.tr` adresinde yayınlanır; adres `seo.ts`'teki `SITE_URL`'de, `robots.txt` ve `sitemap.xml`'de geçer.

## Tasarım mimarisi

Üç katman, her biri yalnızca altındakine dayanır:

```
1. Tokenlar     tokens.css          --nc-bg, --nc-accent, --nc-glass-*, --nc-r-*, --nc-ease-*
2. Malzemeler   glass.css + yüzey    cam (yüzen katmanlar)  |  opak yüzey (--nc-surface, --nc-sunk)
3. Componentler *.tsx + grup CSS'i   malzemeyi seçer, davranışı ekler
```

### Malzeme kuralı: cam mı, opak mı?

- **Cam** yalnızca içeriğin *üstünde yüzen* şeylere: Toolbar, TabBar, Dialog, Sheet, Popover/Menu, Tooltip, Toast, CommandPalette, `tone="glass"` butonlar.
- **Opak** içeriğin kendisine: Card, List/Row, Input, Segmented, Empty, kod blokları.
- **Cam üstüne cam yok.** Cam bir panelin içindeki kontroller opak ya da yarı saydam dolgu kullanır (`color-mix(in oklab, var(--nc-bright) 10%, transparent)` gibi), asla ikinci bir `.nc-glass` kullanmaz.
- `strong` (yoğun tint) çok metin taşıyan camlar içindir: Dialog, Sheet, menü, palet, toast. Çubuklar normal camdır.

### Cam iki katmanlıdır

1. **CSS cam** (`glass.css`), her tarayıcıda: `blur(22px) saturate(180%)`, `inset 0 1px 0` parlak üst kenar, alt kenarda iç gölge, `::before` ile sol üst parıltı. `data-interactive` olunca parıltı imleci izler (`--nc-mx/--nc-my`, `trackSheen`).
2. **Kırılma** (`useRefraction`), yalnızca Chromium: elemanın gerçek boyutu ve köşe yarıçapıyla bir displacement haritası çizilir, `feImage → feDisplacementMap` filtresi `backdrop-filter: url(#id)` olarak **inline** yazılır. ResizeObserver ile yeniden çizilir. Destek yoksa ya da `prefers-reduced-transparency` açıksa hiçbir şey yapmaz, 1. katman kalır.

3. **Mercek** (`useLens`), WebGL2 olan her tarayıcıda, yalnızca kontrollerde (Switch, Slider, SlideToConfirm topuzu, `Segmented lens`). WebGL sayfayı göremez: kontrol altında kalanı (iz, dolgu, etiket metni) canlı DOM'dan okuyup bir 2D canvas'a boyar, shader onu yuvarlak bir cam dilimden gösterir (kenar bükülmesi, büyütme, renk ayrışması, kenar ışığı). Sadece basılıyken/hareket ederken çizer; çizerken host `data-lens-live` taşır ve CSS canvas'ın boyadığı parçaları `visibility`/saydam zeminle gizler (Motion satır içi `opacity` yazdığı için `opacity` değil). Durunca canvas kalkar, CSS görünümü döner; `prefers-reduced-motion` ya da `-transparency` açıksa hiç çalışmaz. Dinamik ölçü/renk tahmin etme: `getComputedStyle` ile oku.

Kırılma ayarı componente göre: çubuklar `blur 3–5`, paneller `blur 10–14`; `strength` ve `bezel` eleman büyüdükçe artar. Overlay'ler `enabled: open` geçirir (panel yalnızca açıkken DOM'da).

### Hareket kuralları

- iPhone gibi bol ve canlı hareket istenir:
  - Yüzeyler kendisini açan kontrolün şeklinden büyür, kapanınca ona geri erir (`MorphPanel`: Popover, Menu, Select, Dialog, CommandPalette). Panel kaynağın üstüne kaydırılıp onun kutusu ve köşesiyle kırpılır, kaydırma ve kırpma 0–1 arası **tek** bir spring değerine bağlıdır; içerik ölçeklenmez, yer açılınca belirir. Kısayolla açılan yüzeyin kaynağı yoktur, yerinde belirir.
  - Cam düğmeler (`tone="glass"` Button/IconButton, `ButtonGroup glass`) basınca şişer, basılan noktada ışık yanar, sürüklenince parmağı lastik gibi izleyip esner, bırakınca yaylanır (`useJelly`).
  - Değişen kısa metin harf harf dönüşür (`SwapText`: ActionButton, SlideToConfirm, toast başlığı); 28 karakterden uzunsa kelime olarak geçer.
  - Seçim parmakla taşınır: Switch topuzu sürüklenir, Segmented'in seçili parçası ve TabBar balonu sürüklenip bırakıldığı yere oturur.
  - Menü/Select/palette vurgusu satırdan satıra kayar; toast'lar Dynamic Island gibi küçük bir haptan açılır ve ona döner; satırlar sırayla gelir (`--i` + `nc-row-in`); rakamlar yuvarlanır; tema dokunulan noktadan dairesel açılır.
- Dört spring (`motion.ts`): `snappy` basma ve küçük göstergeler, `smooth` menü/seçim/kayan göstergeler, `soft` büyük yüzeyler, `bouncy` yerine gelip biraz taşan şeyler (açılan yüzeyler, oturan seçim, Checkbox). Yeni süre/eğri uydurma.
- Hareket yine bir durum değişimini anlatır: açılma, seçim, basma, ilerleme, gelme. Sürekli dönen/titreşen süs, konfeti yok.
- Seçim göstergeleri `layoutId={useId()}` ile kayar ve gelirken yol boyunca esneyip (`scaleX`/`scaleY`) `bouncy` ile oturur (Segmented, Tabs, TabBar).
- Basma geri bildirimi: normal kontroller CSS `:active` → `scale(.92–.97)`; cam düğmeler `useJelly` ile büyür (`1.06`), Switch topuzu uzar ve cama döner. JS'in transform yazdığı sırada (`data-jelly-live`) CSS `transform` geçişi kapalıdır.
- Kayan bir gösterge (pill, balon) üstünden geçtiği etiketi örtmez: göstergeye `z-index: 0`, etikete `z-index: 1`.
- Motion'un `layout` ile boyutu değişen bir kutunun içindeki metin `layout="position"` bir çocukta durmalı, yoksa animasyon boyunca ezilir.
- CSS geçişlerinde `--nc-ease-spring` / `--nc-ease-out` kullan.
- `prefers-reduced-motion`: CSS tarafı `base.css`'te kapatılır; Motion tarafını `NoirProvider` içindeki `MotionConfig reducedMotion="user"` halleder.

### CSS kuralları

- Her kural `@layer noir { … }` içinde. Katmansız uygulama CSS'i her zaman kazanmalı.
- Sınıf öneki `nc-`, değişken öneki `--nc-`. Varyantlar sınıfla değil **data attribute** ile: `data-tone`, `data-size`, `data-variant`, `data-side`, `data-compact`. Durum için ARIA kullan (`[aria-checked='true']`, `[aria-current='page']`, `[aria-selected='true']`).
- Palet siyah-beyaz: koyu tema rgb(30,30,30) + beyaz, açık tema krem + siyah. Vurgu (`--nc-accent`) de monokrom; renkler (`green`, `red`…) yalnızca durum içindir.
- Renkler yalnızca token. Ton gereken yerde componente `--nc-tone` ver (`vars({ '--nc-tone': 'var(--nc-cyan)' })`), CSS `var(--nc-tone)` okur.
- Yeni token eklersen **iki tema bloğuna da** ekle. `--nc-accent` gibi başka tokena bakan tokenlar da her tema bloğunda tanımlanır, yoksa iç içe `data-theme` yanlış rengi miras alır.
- Tailwind, CSS-in-JS, harici UI kütüphanesi yok. Paketin tek runtime bağımlılığı `motion`.

### Component kuralları

- Kontrollü API: `value` + `onChange(value)` (onChange event değil **değer** verir). Tabs gibi gerekirse `defaultValue` ile kontrolsüz de çalışır.
- Görünür etiket yoksa `label` prop'u zorunlu ve `aria-label` olur (IconButton, Slider, Segmented, Progress).
- Sabit metinler İngilizce varsayılanla prop olur: `closeLabel`, `cancelLabel`, `confirmLabel`, `placeholder`, `empty`.
- Overlay'ler `createPortal(…, document.body)` ve `isBrowser` kontrolü ile; modal olanlar `useModal` kullanır.
- DOM elemanı saran componentler `forwardRef` kullanır ve kalan prop'ları elemana yayar.
- Native davranış varsa onu kullan (Slider = `input[type=range]`, Checkbox/Switch = `button role=checkbox|switch`).

## Yeni component eklemek

1. `packages/components/src/<Ad>.tsx` — yukarıdaki kurallarla; spring'leri `motion.ts`'ten al.
2. Stili ilgili grup CSS dosyasına, `@layer noir` içine yaz.
3. `index.ts`'ten export et (tipleriyle).
4. `apps/site/src/meta.ts`'e kayıt ekle (`id`, `group`, `name`, Türkçe tek cümle `desc`), `docs.tsx`'te aynı `id` ile `demos` içine `Demo` + kısa `code` yaz. Kenar menü, TabBar, ⌘K araması, SEO için statik HTML ve JSON-LD bu kayıttan otomatik oluşur.
5. `packages/components/SKILL.md`'deki API tablosuna ekle (kökteki `SKILL.md` ona symlink; pakete o dosya girer). Prop adlarını ve varsayılanları koddan kopyala, tahmin etme.
6. Typecheck, build, sitede iki tema × iki genişlik, klavye ile dene.

## Site

- Site metinleri Türkçe, sade: başlık, tek cümle açıklama, canlı örnek, kod. Pazarlama bölümü, gradyan başlık, emoji, sahte istatistik yok.
- Cam demoları `Stage backdrop="lines" | "color" | "type"` ile renkli zemin üstünde gösterilir ki kırılma görünsün; diğerleri düz ızgara zeminde.
- Sol üstteki marka: Camiro fontuyla (`src/assets/noirlang-font.ttf`) parlak `NOIRLANG` + soluk `components`.
- Fontlar: gövde Geist, kod Geist Mono, başlıklar Cal Sans (`--nc-font-sans/-mono/-display`, site fontsource ile yükler).
- Demo verisinde gerçek kişi bilgisi kullanma; uydurma isimler (Ada Lovelace, Deniz Kaya…) kullan.

## Animasyonu doğrulamak

Headless video bu ortamda saniyede birkaç kare verir, hareketi göstermez. Karelere bakmak için Playwright'ta `page.clock.install()` + `clock.pauseAt(…)`, sonra `clock.runFor(33)` ile adım adım ilerleyip her adımda ekran görüntüsü al. Motion opaklık/filtre/clip-path'i WAAPI ile oynatır ve sahte saati dinlemez: init script'te `delete Element.prototype.animate` yaparsan hepsi JS'e, yani sahte saate geçer.

## Bilinen sınırlar

- Kırılma yalnızca Chromium'da; Safari test edilmedi. Headless Firefox `backdrop-filter`'ı tutarsız çiziyor, gerçek Firefox'ta gözle bakılmalı.
- `Popover` açıkken içinde olduğu modal da Escape'i yakalar (modal capture aşamasında dinler); iç içe popover+modal'da Escape ikisini birden kapatabilir.
