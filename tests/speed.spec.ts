import { expect,test } from '@playwright/test';

test('Dùng lại kết quả trong trang, không lưu phản hồi AI bị ngắt',async({page})=>{
  let words=0, grammar=0;
  page.on('request',request=>{if(request.url().includes('/api/vocab-lookup'))words++});
  await page.route('**/api/grammar-check',route=>{
    grammar++;
    const corrected_text=route.request().postDataJSON().text;
    const data=JSON.stringify({is_correct:true,corrected_text,errors:[],overall_assessment:'Chuẩn tự nhiên'});
    return route.fulfill({contentType:'application/x-ndjson',body:'{"preview":"Ich"}\n'+(grammar===1?'':data+'\n')});
  });
  await page.goto('http://localhost:3000/');
  const tab=(name:string)=>page.locator('header').getByRole('button',{name,exact:true}).click();
  const submit=()=>page.locator('main form button[type=submit]').click();
  await tab('Tra cứu');
  for(const q of ['Buch','  BUCH  ']){
    await page.getByPlaceholder(/Nhập từ tiếng Đức/).fill(q);
    await submit();
    await expect(page.getByText('das Buch',{exact:true}).first()).toBeVisible();
  }
  expect(words).toBe(1);
  await tab('Ngữ pháp');
  await page.locator('main textarea').fill('Ich lerne.');
  await submit();
  await expect(page.getByText(/Kết nối bị ngắt/)).toBeVisible();
  await submit();
  await expect(page.getByText('Chuẩn tự nhiên',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Xóa',exact:true}).click();
  await page.locator('main textarea').fill('Ich lerne.');
  await submit();
  await expect(page.getByText('Chuẩn tự nhiên',{exact:true})).toBeVisible();
  expect(grammar).toBe(2);
});
