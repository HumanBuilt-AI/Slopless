import { expect, test } from '@playwright/test'
import { initialSettings } from '../src/lib/directions'
import { examples } from '../src/lib/examples'

const measured =
  'Square composition with a midtone base and a colorful palette. 17% light areas and 12% dark areas.'

test('an image with only measurements can be described, and the upload choice is remembered', async ({
  page,
}) => {
  const [first] = examples().references
  const item = { ...first, method: 'local', description: measured }
  await page.route('**/api/library', async (route) => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({ action: 'describe', id: item.id })
      return route.fulfill({
        json: { ...item, method: 'visual', description: 'Light: Warm window light.\nMood: Calm.' },
      })
    }
    return route.fulfill({
      json: {
        projects: [item.project],
        references: [item],
        settings: { ...initialSettings(), revision: 1 },
        vision: true,
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Open ' + item.title).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Colors only, no description yet')
  await page.getByLabel('Designer note').fill('Still typing')
  await button('Describe this image').scrollIntoViewIfNeeded()
  await dialog.screenshot({ path: 'test-results/describe-before.png' })
  await button('Describe this image').click()
  await expect(page.getByLabel('Design observations')).toHaveValue(/^Light: Warm window light/)
  await expect(button('Describe this image')).toHaveCount(0)
  await expect(dialog).toContainText('OpenAI analysis')
  await expect(page.getByLabel('Designer note')).toHaveValue('Still typing')
  await dialog.screenshot({ path: 'test-results/describe-after.png' })
  await button('Cancel').click()

  const choice = page.getByRole('checkbox', { name: /^Describe this image with OpenAI/ })
  await button('Add reference').first().click()
  await expect(choice).not.toBeChecked()
  await choice.check()
  await dialog.screenshot({ path: 'test-results/describe-upload.png' })
  await button('Cancel').click()
  await button('Add reference').first().click()
  await expect(choice).toBeChecked()
})
