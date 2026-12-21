import type { Locator, Page } from "@playwright/test";

// Revenue's lists: a table on a desk, cards on a phone. These find whichever is on screen.

export function owedRow(page: Page, text: string | RegExp): Locator {
  return page.getByTestId("owed-row").or(page.getByTestId("owed-card")).filter({ visible: true, hasText: text });
}

export function saleRow(page: Page, text: string | RegExp): Locator {
  return page.getByTestId("sale-row").or(page.getByTestId("sale-card")).filter({ visible: true, hasText: text });
}

/** Owed, Sales or Brands: tabs on a desk, a segmented control on a phone. */
export async function openRevenueList(page: Page, name: RegExp) {
  await page.getByRole("tab", { name }).or(page.getByRole("radio", { name })).filter({ visible: true }).click();
}

/** A row's ⋯: on the row on a desk, in the row's sheet on a phone. */
export async function owedMenuItem(page: Page, brand: string, item: string) {
  const row = owedRow(page, brand).first();
  await row.waitFor();
  const onRow = row.getByRole("button", { name: `More for ${brand}` });
  if (!(await onRow.count())) await row.getByRole("button", { name: brand, exact: true }).click();
  const menu = (await onRow.count()) ? onRow : page.getByRole("dialog", { name: new RegExp(brand) }).getByRole("button", { name: `More for ${brand}` });
  await menu.click();
  await page.getByRole("menuitem", { name: item }).click();
}

/** To the conversation: in the row's ⋯ on a desk, a button in the row's sheet on a phone. */
export async function owedConversation(page: Page, brand: string) {
  const row = owedRow(page, brand).first();
  await row.waitFor();
  if (await row.getByRole("button", { name: `More for ${brand}` }).count()) return owedMenuItem(page, brand, "Open conversation");
  await row.getByRole("button", { name: brand, exact: true }).click();
  // The sheet's footer has it when nothing else needs the room; otherwise it's in the sheet's ⋯.
  const sheet = page.getByRole("dialog", { name: new RegExp(brand) });
  await sheet.waitFor();
  const link = sheet.getByRole("link", { name: "Open conversation" });
  if (await link.count()) return link.click();
  await sheet.getByRole("button", { name: `More for ${brand}` }).click();
  await page.getByRole("menuitem", { name: "Open conversation" }).click();
}
