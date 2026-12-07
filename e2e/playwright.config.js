// Taslağın tarayıcı testleri. Chromium ve WebKit ailesi çalışır. Firefox kullanıcı kararıyla dışarıdadır.
// Önce "sh ../derle.sh ../cikti" çıktıyı üretir. Sonra bu klasördeki testler o çıktıyı açar.
import { defineConfig, devices } from '@playwright/test';
const PORT = 8799;
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.js/,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:' + PORT, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'python3 -m http.server ' + PORT + ' --bind 127.0.0.1 --directory ../cikti', port: PORT, reuseExistingServer: false },
  projects: [
    { name: 'chromium-320', use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 700 }, hasTouch: true } },
    { name: 'chromium-masaustu', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'webkit-320', use: { ...devices['Desktop Safari'], viewport: { width: 320, height: 700 }, hasTouch: true } },
    { name: 'webkit-masaustu', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
  ],
});
