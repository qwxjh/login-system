/**
 * 自动登录系统 → 操作+截图 → 生成作业提交材料
 * 需要: playwright-core (已安装在 ~/.claude/)
 */

import { chromium } from '../../.claude/node_modules/playwright-core/index.mjs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE = 'http://localhost:3000';
const SHOTS = join(__dirname, 'screenshots');

async function main() {
  console.log('启动浏览器...');
  const browser = await chromium.launch({ headless: true });

  // 确保截图目录
  const fs = await import('fs');
  fs.mkdirSync(SHOTS, { recursive: true });

  // ========== 1. 登录页截图 ==========
  console.log('1/7 截图登录页...');
  const page1 = await browser.newPage();
  await page1.setViewportSize({ width: 1280, height: 800 });
  await page1.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await page1.screenshot({ path: join(SHOTS, '01-login-page.png'), fullPage: true });

  // ========== 2. 注册页 ==========
  console.log('2/7 截图注册页...');
  const page2 = await browser.newPage();
  await page2.setViewportSize({ width: 1280, height: 800 });
  await page2.goto(BASE + '/register', { waitUntil: 'networkidle' });
  await page2.screenshot({ path: join(SHOTS, '02-register-page.png'), fullPage: true });

  // ========== 3. 注册操作 ==========
  console.log('3/7 执行注册...');
  await page2.fill('#username', 'zhangsan');
  await page2.fill('#nickname', '张三同学');
  await page2.fill('#password', 'mypass123');
  await page2.fill('#confirm', 'mypass123');
  await page2.click('button[type="submit"]');
  await page2.waitForTimeout(1500);
  await page2.screenshot({ path: join(SHOTS, '03-register-success.png'), fullPage: false });

  // 注册成功自动跳转到仪表盘
  if (page2.url().includes('dashboard') || page2.url() === BASE + '/') {
    console.log('  注册成功，已跳转仪表盘');
    await page2.screenshot({ path: join(SHOTS, '04-dashboard-after-register.png'), fullPage: true });
  }

  // ========== 4. 退出登录 ==========
  console.log('4/7 退出登录...');
  await page2.click('#logoutBtn');
  await page2.waitForTimeout(1000);
  await page2.screenshot({ path: join(SHOTS, '05-logout.png'), fullPage: false });

  // ========== 5. 登录操作 ==========
  console.log('5/7 执行登录...');
  const page3 = await browser.newPage();
  await page3.setViewportSize({ width: 1280, height: 800 });
  await page3.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await page3.fill('#username', 'zhangsan');
  await page3.fill('#password', 'mypass123');
  await page3.click('button[type="submit"]');
  await page3.waitForTimeout(1500);

  // ========== 6. 仪表盘 ==========
  console.log('6/7 截图仪表盘...');
  await page3.screenshot({ path: join(SHOTS, '06-dashboard.png'), fullPage: true });

  // ========== 7. 错误登录测试 ==========
  console.log('7/7 错误登录截图...');
  const page4 = await browser.newPage();
  await page4.setViewportSize({ width: 1280, height: 800 });
  await page4.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await page4.fill('#username', 'zhangsan');
  await page4.fill('#password', 'wrongpassword');
  await page4.click('button[type="submit"]');
  await page4.waitForTimeout(800);
  await page4.screenshot({ path: join(SHOTS, '07-login-error.png'), fullPage: false });

  await browser.close();

  // ========== 生成截图清单 ==========
  console.log('\n✅ 全部截图完成！\n');
  const files = fs.readdirSync(SHOTS).filter(f => f.endsWith('.png')).sort();
  console.log('截图清单:');
  files.forEach((f, i) => {
    const labels = [
      '登录页面', '注册页面', '注册成功', '仪表盘首页',
      '退出登录', '登录后仪表盘', '错误提示',
    ];
    console.log(`  ${i+1}. ${f} — ${labels[i] || ''}`);
  });
  console.log(`\n截图目录: ${SHOTS}`);
  console.log('可直接粘贴到作业报告中。');
}

main().catch(err => {
  console.error('错误:', err.message);
  process.exit(1);
});
