import { test, expect } from '@playwright/test';

test('Google OAuth chuyển qua Supabase và quay lại trang chủ', async ({ page }) => {
  await page.route('**/auth/v1/authorize?*', route => route.fulfill({ body: 'OAuth' }));
  await page.goto('http://localhost:3000/');
  await page.getByRole('button', { name: 'Đăng nhập / Đăng ký' }).click();
  await page.getByRole('button', { name: 'Tiếp tục với Google' }).click();
  await page.waitForURL('**/auth/v1/authorize?*');
  const url = new URL(page.url());
  expect(url.pathname).toBe('/auth/v1/authorize');
  expect(url.searchParams.get('provider')).toBe('google');
  expect(url.searchParams.get('redirect_to')).toBe('http://localhost:3000/');
  await page.goto('http://localhost:3000/#error=access_denied&error_description=Cancelled');
  await expect(page.getByText('Bạn đã hủy đăng nhập.')).toBeVisible();
  await expect(page.getByPlaceholder('ban@example.com')).toBeVisible();
});
