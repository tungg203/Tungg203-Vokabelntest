import {test,expect} from '@playwright/test';

test('Tra kho từ trước AI và chặn yêu cầu quá lớn',async({request})=>{
  const post=(path:string,data:object)=>request.post('http://localhost:3000/api/'+path,{data});
  const cached=await post('vocab-lookup',{query:'  Buch '});
  expect(await cached.json()).toMatchObject({dbStatus:'exists',vocab:{german:'das Buch'}});
  expect((await post('grade',{items:Array(11).fill({questionNumber:1,prompt:'test',userAnswer:'ja'})})).status()).toBe(400);
  expect((await post('grammar-check',{text:'x'.repeat(2001)})).status()).toBe(400);
  expect((await post('vocab-lookup',{query:'x'.repeat(101)})).status()).toBe(400);
});
test('Khách không thể xem thống kê quản trị',async({page})=>{
  await page.goto('http://localhost:3000/admin');
  await expect(page.getByRole('status')).toContainText('Hãy đăng nhập');
  await expect(page.getByText('Lượt AI hôm nay')).toHaveCount(0);
});
