# OZZA MAN — بطل حلوان الحقيقي

لعبة طيران ثلاثية الأبعاد بتشتغل في المتصفح، على الموبايل والكمبيوتر.

العبها: https://ozza-man.pages.dev

## الحكاية

حلوان بالليل نورها انطفى، ود. ظلام بعت دروناته على البلد. عزة بيطير فوق الشوارع والبلكونات والنيل، وزيزو بيوجّهه في اللاسلكي، والمهمة إن النور يرجع.

## إزاي تلعب

- **اسحب** في أي مكان على الشاشة (بلمسة أو بالماوس) عشان تتحكم في الطيران.
- **تسريع**: طيران أسرع، ووقوده بيتملى كل ما تجمع حلقات.
- **نور**: دفعة ضوء بتضرب الدرونات اللي قدامك، وبتتملى بالحلقات اللي بتجمعها.
- اجمع **حلقات O الذهبية**: كل ٤ حلقات بترجّع بلوك نور، والهدف ٥ بلوكات قبل ما مقياس د. ظلام يكتمل.
- ٣ مستويات: حلوان الجديدة، كورنيش النيل، حلوان القديمة. قلبك الشجاع ٣ قلوب، والمستوى الأول مسامح أكتر.
- في الآخر زعيم. وأفضل نتيجة بتتحفظ على جهازك.

## تشغيلها محليًا

```bash
npm ci
node build.mjs
npx serve public
```

بعد كده افتح العنوان اللي السيرفر بيطبعه. أي سيرفر ملفات ستاتيك على مجلد `public/` بيشتغل.

`public/game.js` و`public/index.html` ناتج البناء ومرفوعين جوه الريبو، عشان الموقع يشتغل زي ما هو من غير بناء. المصدر الحقيقي في `src/main.js`، وقالب الصفحة في `src/index.template.html`. كل بناء بيكتب رقم جديد في `public/index.html`، والبناء من نفس المصدر بيرجّع نفس `public/game.js` بالظبط.

## التقنية

three.js + esbuild. JavaScript عادي، بندل واحد بعد البناء، من غير أي framework.

## الملفات

| ملف | إيه فيه |
| --- | --- |
| `src/main.js` | اللعبة كلها: المشهد، الشارع، الشخصية، الكاميرا، الواجهة، الصوت |
| `src/index.template.html` | قالب الصفحة |
| `build.mjs` | البناء: esbuild + ختم الصفحة |
| `public/` | ناتج البناء اللي بيتنشر: `game.js`, `index.html`, `models/`, `audio/`, `night.hdr`, `preview.png` |
| `NEXT-ROUND.md` | ملاحظات التطوير وقائمة الشغل المفتوح |
| `tools/ringwarn.py` | أداة قياس: بتحسب حجم الحلقة على الشاشة عند مسافة معينة |
| `patch-stageC-hdr.diff` | باتش صغير اتطبق على إضاءة الـ HDR |

الموديلات والأصوات والـ HDRI في `public/` جاية مع اللعبة زي ما هي؛ راجع ترخيص كل أصل قبل ما تعيد استخدامه في مشروع تاني.

---

# OZZA MAN (English)

A 3D night-flight browser game, built for phone and desktop.

Play it: https://ozza-man.pages.dev

## The story

The lights of Helwan went out at night, and Dr. Zalam sent his drones over the city. Ozza flies between the balconies and over the Nile while Zizo talks him through it. The job is to bring the light back.

## How to play

- **Drag** anywhere on the screen (touch or mouse) to steer.
- **Boost** flies you faster; the fuel bar fills as you collect rings.
- **Light** fires a burst that clears the drones ahead; it charges from collected rings.
- Collect the **gold O rings**: every 4 rings restores one block of light, and the target is 5 blocks before Dr. Zalam's meter fills.
- Three levels: New Helwan, the Nile corniche, Old Helwan. You get 3 hearts, and level 1 is more forgiving.
- A boss at the end. Your best score is saved on the device.

## Run it locally

```bash
npm ci
node build.mjs
npx serve public
```

Then open the address the server prints. Any static file server pointed at `public/` works.

`public/game.js` and `public/index.html` are build output committed to the repo so the site can be served or deployed as-is. The source is `src/main.js` and the page template is `src/index.template.html`. Every build writes a fresh id into `public/index.html`, and building the same source reproduces the same `public/game.js` byte for byte.

## Stack

three.js + esbuild. Plain JavaScript, one bundle after the build, no framework.

## Layout

| Path | What it is |
| --- | --- |
| `src/main.js` | The whole game: scene, street, character rig, camera, HUD, audio |
| `src/index.template.html` | Page template |
| `build.mjs` | Build step: esbuild bundle plus the page stamp |
| `public/` | The built artifact that gets served: `game.js`, `index.html`, `models/`, `audio/`, `night.hdr`, `preview.png` |
| `NEXT-ROUND.md` | Development notes and the open work list |
| `tools/ringwarn.py` | Measurement helper: projects a ring's on-screen size at a given distance |
| `patch-stageC-hdr.diff` | A small patch applied to the HDR lighting |

The models, audio and HDRI in `public/` ship with the game as-is; check each asset's own licence before reusing it in another project.
