let last = 0
/** Долгий расчёт отдаёт поток браузеру каждые 10 мс: страница остаётся живой. */
export async function pace() {
  if (performance.now() - last < 10) return
  await new Promise((r) => setTimeout(r))
  last = performance.now()
}
