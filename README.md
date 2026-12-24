# DALA

![Рассвет: слово DALA, табун и юрты](src/app/opengraph-image.jpg)

Сайт-концепт юрточного лагеря в горной долине. Один скролл проживает один день: рассвет, табун, сборка юрты, озеро на закате, переворот мира в ночь, тигр из звёзд и очаг.

Место вымышлено, цены примерные, форма ничего не отправляет и не сохраняет. Дизайн и разработка: Ali Fayzullaev.

## Запуск

Нужен Node.js 20.9 или новее.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

Для правильных ссылок в карточке соцсетей задайте адрес сайта в `NEXT_PUBLIC_SITE_URL`.

## Как это сделано

- Next.js, TypeScript, React Three Fiber, Three.js, postprocessing, GSAP ScrollTrigger, Lenis.
- Один прогресс `p` от 0 до 1 ведёт время суток, камеру, животных и тексты. Поэтому день листается в обе стороны.
- Небо, горы, трава, вода, юрты и огонь считаются в шейдерах, без текстур. Животные хранятся как сжатые кадры вершин.
- Озеро снимается камерой под водой в другое время суток. Над водой закат, в отражении уже ночь, и камера проходит в неё без склейки.
- Если частота кадров ниже 50, сцена сама убавляет траву, отражение и чёткость, а когда скорость возвращается, возвращает и их.
- Без WebGL2 или с `prefers-reduced-motion` открывается страница из готовых кадров с теми же текстами, ценами и формой.

## Проверки

```bash
npm run typecheck && npm run lint
node scripts/shots.mjs screenshots/tmp 0-100:5 --port 3000   # кадры дня
node scripts/fps.mjs --port 3000                             # частота кадров
node scripts/hitch.mjs --port 3000                           # где рвётся прокрутка
node scripts/finale.mjs screenshots/tmp --port 3000          # форма и «Прожить день ещё раз»
node scripts/people.mjs screenshots/tmp --port 3000          # вес, контраст, страница без WebGL
node scripts/stills.mjs --port 3000                          # переснять готовые кадры
```

Скриптам нужен браузер Playwright: `npx playwright install chromium`.

Источники моделей и лицензии: [CREDITS.md](CREDITS.md).
