import type { Page } from '@playwright/test'
import sharp from 'sharp'
import type { Measurements } from '../src/mcp/guardrails'

// Run inside a fresh browser context. Collect aggregate signals and a bounded
// sample of visible copy. Never read input values, cookies or page source.
export async function capture(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => true))
  const measurements: Measurements = await page.evaluate(() => {
    const root = document.querySelector('main') ?? document.body
    const visible = Array.from(root.querySelectorAll<HTMLElement>('*')).filter((el) => {
      const rect = el.getBoundingClientRect()
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
    })
    const nodes = new Set<Element>(visible)
    const headings = visible.filter((el) => el.matches('h1,h2,h3'))
    const h1 = headings.find((el) => el.tagName === 'H1')
    const headingStyle = h1 && getComputedStyle(h1)
    const hero = h1?.closest('section, header, [role="banner"]') ?? h1?.parentElement
    const pills = new Set<Element>()
    let gradients = 0,
      shadows = 0,
      glass = 0,
      repeatingMotion = 0,
      equalGrids = 0,
      iconCards = 0
    for (const el of visible) {
      const style = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      if (
        rect.height <= 54 &&
        rect.width > rect.height * 1.4 &&
        (parseFloat(style.borderTopLeftRadius) >= rect.height * 0.45 ||
          style.borderTopLeftRadius === '50%') &&
        el.textContent?.trim()
      )
        pills.add(el)
      if (style.backgroundImage.includes('gradient(')) gradients++
      if (style.boxShadow !== 'none') shadows++
      if (style.backdropFilter.includes('blur(')) glass++
      if (
        style.animationName !== 'none' &&
        style.animationIterationCount.includes('infinite') &&
        style.animationPlayState.includes('running')
      )
        repeatingMotion++
      if (el.childElementCount < 3 || el.matches('nav,table,thead,tbody,tr')) continue
      const children = Array.from(el.children).filter((child) => nodes.has(child))
      if (children.length < 3) continue
      const first = children[0].getBoundingClientRect()
      const row = children.filter((c) => Math.abs(c.getBoundingClientRect().top - first.top) < 3)
      if (
        row.length === 3 &&
        first.width > 100 &&
        row.every((c) => Math.abs(c.getBoundingClientRect().width - first.width) < 4)
      )
        equalGrids++
      const tiles = children.filter((c) => {
        if (c.querySelectorAll('h2,h3,h4').length !== 1) return false
        const icon = c.querySelector('svg,img,[role="img"]')
        const title = c.querySelector('h2,h3,h4')
        const text = c.querySelector('p')
        return (
          icon &&
          title &&
          text &&
          nodes.has(icon) &&
          nodes.has(title) &&
          nodes.has(text) &&
          icon.getBoundingClientRect().width <= 96 &&
          icon.getBoundingClientRect().height <= 96
        )
      })
      if (tiles.length >= 3) iconCards += tiles.length
    }
    const pillHero =
      !!hero &&
      headingStyle?.textAlign === 'center' &&
      [...pills].some((p) => hero.contains(p) && !p.closest('a,button,[role="button"]')) &&
      [...hero.querySelectorAll('p')].some((p) => nodes.has(p)) &&
      [...hero.querySelectorAll('a,button,[role="button"]')].filter((c) => nodes.has(c)).length ===
        2
    const levels = new Map<string, string>()
    const flatHeadings = headings.some((el) => {
      const style = getComputedStyle(el)
      const key = style.fontSize + '/' + style.fontWeight
      const tag = levels.get(key)
      levels.set(key, el.tagName)
      return tag !== undefined && tag !== el.tagName
    })
    const copy = visible
      .filter((el) => el.matches('h1,h2,h3,p') && !el.closest('form,[contenteditable]'))
      .map((el) => el.innerText.trim().replace(/\s+/g, ' ').slice(0, 180))
      .filter(Boolean)
      .slice(0, 20)
    return {
      overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      equalGrids,
      iconCards,
      pillHero,
      pills: pills.size,
      gradients,
      shadows,
      glass,
      flatHeadings,
      bodyAndDisplayInter: [headingStyle, getComputedStyle(document.body)].every((s) =>
        /^["']?Inter["']?(,|$)/i.test(s?.fontFamily ?? ''),
      ),
      repeatingMotion,
      copy,
    }
  })
  const width = page.viewportSize()!.width
  const raw = await page.screenshot({ animations: 'disabled', scale: 'css', type: 'png' })
  for (const size of [800, 480, 320]) {
    const jpeg = await sharp(raw)
      .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 78 })
      .toBuffer()
    if (jpeg.length <= 96 * 1024)
      return { width, measurements, screenshot: jpeg.toString('base64') }
  }
  throw Error('Capture is too large. Try a smaller viewport.')
}
