import { test, expect } from '@playwright/test';

test('Khách tải từng chủ đề từ kho Giao tiếp', async ({page}) => {
  await page.goto('http://localhost:3000/');
  await page.getByRole('button',{name:'Giao tiếp',exact:true}).click();
  for (const [name,total] of [['',5000],['Khẩu ngữ thông dụng',500],['Phản xạ tình huống',1000]] as const) {
    if (name) await page.getByRole('button',{name,exact:true}).click();
    await expect(page.getByText('Bài 1 / ' + total,{exact:true})).toBeVisible();
    await page.getByLabel('Chủ đề giao tiếp').selectOption('Bếp gia đình');
    await expect(page.getByLabel('Câu trả lời tiếng Đức')).toBeVisible();
    await page.getByRole('button',{name:'Bài tiếp theo →'}).click();
    await expect(page.getByText(/^Bài 2 \//)).toBeVisible();
    await page.getByLabel('Chủ đề giao tiếp').selectOption('');
  }
});

test('Giao tiếp hỗ trợ dịch, ôn lỗi, khẩu ngữ và hội thoại', async ({page}) => {
  let n = 0;
  await page.route('**/api/grade', route => {
    const {activity, items} = route.request().postDataJSON();
    expect(items[0].userAnswer).toBeTruthy();
    const score = n++ === 0 ? 0 : 1;
    return route.fulfill({json:{results:[{
      score, status:score ? 'Đúng' : 'Sai', feedback:'Nhận xét mẫu',
      recommended_answer:'Ja, gerne.', nextTurn:activity === 'dialogue' && items[0].conversation.length === 1 ? 'Sonst noch etwas?' : undefined,
    }]}});
  });
  await page.goto('http://localhost:3000/');
  const click = (name:string) => page.getByRole('button',{name, exact:true}).click();
  const answer = async () => {
    await page.getByLabel('Câu trả lời tiếng Đức').fill('Ja, gerne.');
    await click('Chấm câu');
    await expect(page.getByText('Nhận xét mẫu')).toBeVisible();
  };
  await click('Giao tiếp');
  await click('Xem gợi ý');
  await expect(page.getByText(/zum Mitnehmen/)).toBeVisible();
  await answer();
  await click('Ôn câu sai (1)');
  await answer();
  await click('Đã ôn xong');
  await expect(page.getByText(/Bạn chưa có câu cần ôn/)).toBeVisible();
  await click('Khẩu ngữ thông dụng');
  await page.getByLabel('Trình độ giao tiếp').selectOption('B2');
  await expect(page.getByText(/Kaum zu glauben, dass es/)).toBeVisible();
  await answer();
  await page.setViewportSize({width:375,height:812});
  await click('Phản xạ tình huống');
  await answer();
  await click('Tiếp tục hội thoại');
  await expect(page.getByText('Sonst noch etwas?')).toBeVisible();
  await answer();
  await click('Tiếp tục hội thoại');
  await expect(page.getByText('Noch etwas?', {exact:true})).toBeVisible();
  await answer();
  await expect(page.getByRole('button',{name:'Tiếp tục hội thoại'})).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await click('Bài tiếp theo →');
  await expect(page.getByText('Sonst noch etwas?')).toHaveCount(0);
});
