import { test, expect } from '@playwright/test';

test('Luồng ra đề random, điều hướng câu và nộp bài chấm điểm', async ({ page }) => {
  await page.route('**/api/vocab**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        totalPool: 2,
        questions: [
          {
            questionNumber: 1,
            typeLabel: 'Dịch Đức – Việt',
            prompt: 'Dịch sang tiếng Việt: "die Bestellung"',
            vocab: {
              id: 1,
              level: 'B1',
              pos: 'Nomen',
              german: 'die Bestellung',
              form2: '-',
              form3: 'die Bestellungen',
              vietnamese: 'đơn đặt hàng',
              example: 'Ich habe die Bestellung geprüft.',
              note: '',
            },
          },
          {
            questionNumber: 2,
            typeLabel: 'Dịch Việt – Đức',
            prompt: 'Dịch sang tiếng Đức: "đơn đặt hàng"',
            vocab: {
              id: 1,
              level: 'B1',
              pos: 'Nomen',
              german: 'die Bestellung',
              form2: '-',
              form3: 'die Bestellungen',
              vietnamese: 'đơn đặt hàng',
              example: 'Ich habe die Bestellung geprüft.',
              note: '',
            },
          },
        ],
      }),
    });
  });

  await page.route('**/api/grade', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        results: [
          {
            questionNumber: 1,
            status: 'Đúng',
            score: 1,
            feedback: 'Dịch chính xác nghĩa từ vựng.',
            recommended_answer: 'đơn đặt hàng',
          },
          {
            questionNumber: 2,
            status: 'Chấp nhận',
            score: 0.75,
            feedback: 'Đúng từ nhưng nên ghi kèm mạo từ die.',
            recommended_answer: 'die Bestellung',
          },
        ],
      }),
    });
  });

  await page.goto('http://localhost:3000');
  await expect(page.getByRole('heading', { name: /Deutsch Clever/i })).toBeVisible();

  await page.getByRole('button', { name: 'Ra đề random' }).click();
  await expect(page.getByText(/Câu 1 \/ 2/i)).toBeVisible();

  const textarea = page.locator('textarea');
  await textarea.fill('đơn đặt hàng');

  await page.getByRole('button', { name: /Câu tiếp theo/i }).click();
  await expect(page.getByText(/Câu 2 \/ 2/i)).toBeVisible();
  await textarea.fill('Bestellung');

  await page.getByRole('button', { name: /Câu trước/i }).click();
  await expect(page.getByText(/Câu 1 \/ 2/i)).toBeVisible();
  await expect(textarea).toHaveValue('đơn đặt hàng');

  await page.getByRole('button', { name: 'Nộp bài' }).click();
  await expect(page.getByText(/Tổng điểm: 1.75 \/ 2/i)).toBeVisible();
  await expect(page.getByText(/Trạng thái: Đúng/i)).toBeVisible();
});