import { expect, test } from '@playwright/test';

test('Menu tài khoản và dữ liệu học tập', async ({ page }) => {
  const now = Date.now();
  const user = {
    id: 'student', email: 'student@example.com', app_metadata: {}, aud: 'authenticated',
    created_at: new Date(now).toISOString(), user_metadata: { full_name: 'Minh Anh' }
  };
  const history = Array.from({ length: 7 }, (_, i) => ({
    id: String(i), level_filter: 'B1', pos_filter: 'ALL', total_questions: 10,
    score: 8, created_at: new Date(now-i*86400000).toISOString(),
  }));
  history[0].pos_filter = 'Luyện dịch phản xạ · Quán cà phê';
  const bookmarks = new Map<string, {german:string,vietnamese:string}>();
  await page.route('**/rest/v1/study_bookmarks*', route => {
    const req = route.request();
    if (req.method()==='POST') {
      for (const row of [req.postDataJSON()].flat()) {
        expect(row.user_id).toBe(user.id);
        bookmarks.set(row.german,row);
      }
    }
    if (req.method()==='DELETE') bookmarks.delete(new URL(req.url()).searchParams.get('german')!.slice(3));
    return route.fulfill({json:[...bookmarks.values()]});
  });
  await page.route('**/auth/v1/**', route => {
    const request = route.request();
    if (request.url().includes('/logout')) return route.fulfill({ status: 204 });
    if (request.url().includes('/user')) {
      if (request.method() === 'PUT') Object.assign(user.user_metadata, request.postDataJSON().data);
      return route.fulfill({ json: user });
    }
    return route.fulfill({ json: { user, access_token:'test', refresh_token:'test', expires_in:3600, token_type:'bearer' } });
  });
  await page.route('**/rest/v1/test_results*', route => route.fulfill({ json: history }));
  await page.route('**/rest/v1/flashcard_progress*', route => route.fulfill({ json: [{german_word:'lernen'}] }));
  await page.route('**/api/vocab-lookup', route => route.fulfill({ json: {
    vocab: { german: 'das Buch', vietnamese:'quyển sách', level:'A1', pos:'Nomen' }, dbStatus:'exists'
  }}));
  await page.goto('http://localhost:3000/');
  await page.evaluate(()=>localStorage.setItem('tungg203:words:student',JSON.stringify([{german:'lesen',vietnamese:'đọc'}])));
  const button = (name:string) => page.getByRole('button', {name,exact:true});
  await button('Đăng nhập / Đăng ký').click();
  await page.locator('input[type=email]').fill(user.email);
  await page.locator('input[type=password]').fill('example');
  await page.locator('form button[type=submit]').click();
  const trigger = page.locator('header button[aria-expanded]');
  await expect(trigger).toContainText('Minh Anh');
  const panel = page.getByRole('dialog');
  const open = async (name:string) => {
    await trigger.click();
    await page.locator('.account-list').getByText(name).click();
    await expect(panel).toBeVisible();
  };
  await open('Hồ sơ cá nhân');
  await panel.getByLabel('Tên hiển thị').fill('An');
  await panel.getByLabel('Trình độ hiện tại').selectOption('A2');
  await button('Lưu thay đổi').click();
  await expect(trigger).toContainText('An');
  expect(user.user_metadata).toHaveProperty('study_level','A2');
  await button('Đóng').click();
  await open('Thống kê học tập');
  await expect(panel).toContainText('80%');
  await page.keyboard.press('Escape');
  await open('Lịch sử làm bài');
  await expect(panel.locator('.study-row')).toHaveCount(7);
  await panel.getByLabel('Loại bài').selectOption('Giao tiếp');
  await expect(panel.locator('.study-row')).toHaveCount(1);
  await button('Đóng').click();
  await open('Chuỗi ngày học');
  await expect(panel).toContainText('7 ngày');
  await expect(panel).toContainText('Kỷ lục 7 ngày');
  await button('Đóng').click();
  await page.setViewportSize({width:390,height:844});
  await button('Tra cứu').click();
  await page.getByPlaceholder(/Nhập từ tiếng Đức/).fill('Buch');
  await page.locator('main form button').click();
  await button('Lưu vào sổ từ').click();
  await open('Sổ từ vựng của tôi');
  await expect(panel).toContainText('lernen');
  await expect(panel).toContainText('quyển sách');
  await expect(panel).toContainText('lesen');
  await panel.locator('.study-row').filter({hasText:'das Buch'}).getByText('Bỏ lưu').click();
  await expect(panel).not.toContainText('quyển sách');
  expect([...bookmarks.keys()]).toEqual(['lesen']);
  await button('Đóng').click();
  await open('Cài đặt');
  await panel.getByLabel('Tốc độ phát âm tiếng Đức').selectOption('0.7');
  await panel.getByLabel('Số câu hoặc thẻ mặc định').selectOption('15');
  await button('Lưu thay đổi').click();
  await expect(panel).toContainText('Đã lưu thay đổi');
  expect(user.user_metadata).toHaveProperty('speech_rate', 0.7);
  expect(user.user_metadata).toHaveProperty('default_count', 15);
  await button('Đóng').click();
  await trigger.click();
  await page.getByText('Đăng xuất').click();
  await expect(button('Đăng nhập / Đăng ký')).toBeVisible();
});
