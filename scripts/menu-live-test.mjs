import { generateKeyPairSync, randomUUID, createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { parseEnv } from 'node:util';
import { URL, URLSearchParams } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import jwt from 'jsonwebtoken';
import { responseErrors, contract } from './menu-live-contract.mjs';

// Avoid sandbox-specific LOCALAPPDATA when resolving the browser executable.
process.env.PLAYWRIGHT_BROWSERS_PATH ??= resolve('.cache/playwright');
const { chromium } = await import('playwright');
const base = 'http://127.0.0.1:3002';
const output = resolve('docs/test-report');
const evidenceOnly = process.argv.includes('--evidence-only');
const previous = evidenceOnly
  ? JSON.parse(readFileSync(join(output, 'results.json'), 'utf8'))
  : undefined;
const runId =
  previous?.runId ??
  new Date()
    .toISOString()
    .replace(/[-:.TZ]/g, '')
    .slice(0, 14);
const prefix = `[TEST] ${runId} `;
const results = previous ?? {
  runId,
  prefix,
  startedAt: new Date().toISOString(),
  sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim(),
  nodeVersion: process.version,
  npmVersion:
    '11.19.0 (installation); see checks.json for verification commands',
  contractSha256: createHash('sha256')
    .update(
      readFileSync('docs/reference/docs/api-doc/openapi/menu.openapi.yaml'),
    )
    .digest('hex'),
  database: { enabled: true, provider: 'Neon', database: 'neondb' },
  userService: 'configured stub; real JWT RS256 guard',
  cases: [],
  created: [],
  cleanup: [],
  evidence: [],
};
let app;
let browser;
let page;
let credentials;
let activeHeaders = {};
let stopped = false;
const created = new Map();
if (previous) {
  for (const { id, name } of previous.created) created.set(id, name);
  results.evidenceStartedAt = new Date().toISOString();
}

function save() {
  mkdirSync(join(output, 'images'), { recursive: true });
  writeFileSync(join(output, 'results.json'), JSON.stringify(results, null, 2));
}

class TestAssertionError extends Error {}

function requireCondition(condition, message) {
  if (!condition) throw new TestAssertionError(message);
}

function safeBody(body) {
  if (Array.isArray(body?.data))
    return {
      ...body,
      data: body.data.map((product) =>
        product.name?.startsWith(prefix)
          ? product
          : { omitted: 'Existing product; content excluded from evidence' },
      ),
    };
  return body;
}

async function fetchJson(method, path, body, headers = {}) {
  const response = await globalThis.fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: globalThis.AbortSignal.timeout(20000),
    redirect: 'error',
  });
  return {
    status: response.status,
    contentType: response.headers.get('content-type'),
    body: await response.json(),
  };
}

async function swaggerRequest(method, path, body, headers, filename) {
  activeHeaders = headers;
  const pathname = path.split('?')[0];
  const template = pathname.replace(/\/[0-9a-f-]{36}(?=\/|$)/i, '/{id}');
  const operationId =
    template === '/health'
      ? 'HealthController_getHealth'
      : contract.paths[template][method.toLowerCase()].operationId;
  const operation = page.locator(`[id$="-${operationId}"]`);
  await operation.waitFor();
  if (!(await operation.getAttribute('class')).includes('is-open'))
    await operation.locator('.opblock-summary').click();
  // Expansion renders the controls asynchronously. Wait before inspecting them.
  await operation
    .getByRole('button', { name: /^(Try it out|Cancel)$/ })
    .waitFor();
  const tryButton = operation.getByRole('button', { name: 'Try it out' });
  if (await tryButton.count()) await tryButton.click();
  const parameters = new URL(base + path).searchParams;
  const id = pathname.match(/\/([0-9a-f-]{36})(?:\/|$)/i)?.[1];
  if (id) parameters.set('id', id);
  for (const [key, value] of parameters) {
    const field = operation
      .locator(`tr[data-param-name="${key}"]`)
      .locator('input, select')
      .first();
    await field.waitFor();
    if ((await field.evaluate((element) => element.tagName)) === 'SELECT')
      await field.selectOption(value);
    else await field.fill(value);
  }
  if (body !== undefined)
    await operation
      .locator('textarea.body-param__text')
      .fill(JSON.stringify(body));
  const waiting = page.waitForResponse(
    (response) =>
      response.url().startsWith(base + pathname) &&
      response.request().method() === method,
    { timeout: 25000 },
  );
  const [response] = await Promise.all([
    waiting,
    operation.getByRole('button', { name: 'Execute', exact: true }).click(),
  ]);
  const answer = {
    status: response.status(),
    contentType: response.headers()['content-type'],
    body: await response.json(),
  };
  await operation
    .locator('.responses-inner .response-col_status')
    .first()
    .waitFor();
  await page.waitForFunction(
    ({ operationId, body }) => {
      const element = globalThis.document.querySelector(
        `[id$="-${operationId}"]`,
      );
      return [...(element?.querySelectorAll('pre') ?? [])].some((pre) => {
        try {
          return (
            JSON.stringify(JSON.parse(pre.textContent)) === JSON.stringify(body)
          );
        } catch {
          return false;
        }
      });
    },
    { operationId, body: answer.body },
  );
  await operation.screenshot({ path: join(output, 'images', filename) });
  results.evidence.push({
    filename,
    source: 'Swagger UI Execute',
    method,
    path,
  });
  return answer;
}

async function test({
  id,
  group,
  purpose,
  method = 'GET',
  path = '/api/products',
  body,
  actor = 'manager',
  status = 200,
  code,
  expected,
  check = () => {},
  image,
}) {
  requireCondition(!stopped, 'Testing already stopped');
  if (method === 'PATCH')
    requireCondition(
      [...created.keys()].some((id) => path.includes(id)),
      'Refusing to mutate a product outside this run',
    );
  const headers =
    actor === 'none'
      ? {}
      : actor.startsWith('internal')
        ? {
            ...(actor === 'internal-missing'
              ? {}
              : {
                  'X-Service-Name':
                    actor === 'internal-caller' ? 'billing' : 'order',
                  'X-Service-Token':
                    actor === 'internal-wrong' ? 'invalid' : credentials.order,
                }),
          }
        : { Authorization: `Bearer ${credentials[actor]}` };
  const record = {
    id,
    group,
    purpose,
    expected,
    request: { method, path, body, identity: actor, credentials: '[REDACTED]' },
    expectedStatus: status,
    expectedCode: code,
    startedAt: new Date().toISOString(),
  };
  results.cases.push(record);
  try {
    const response =
      image && page
        ? await swaggerRequest(method, path, body, headers, image)
        : await fetchJson(method, path, body, headers);
    record.status = response.status;
    record.response = safeBody(response.body);
    // Record IDs before assertions so cleanup still runs if the response is wrong.
    if (method === 'POST' && response.body?.data?.id) {
      const product = response.body.data;
      if (product.name?.startsWith(prefix)) {
        created.set(product.id, product.name);
        results.created = [...created].map(([id, name]) => ({ id, name }));
      } else {
        results.unexpectedCreated = {
          id: product.id,
          reason: 'Created without this run prefix; no mutation attempted',
        };
      }
    }
    requireCondition(
      response.status === status,
      `Expected HTTP ${status}; got ${response.status}`,
    );
    requireCondition(
      response.contentType?.includes('application/json'),
      'Response is not application/json',
    );
    const errors = responseErrors(method, path, response.status, response.body);
    record.contractErrors = errors;
    requireCondition(errors.length === 0, errors.join('; '));
    if (code)
      requireCondition(
        response.body.error?.code === code,
        `Expected error code ${code}`,
      );
    await check(response.body, record);
    record.result = 'PASS';
    if (image && page) record.image = image;
    console.log(`${id}: PASS (HTTP ${response.status})`);
    return response.body;
  } catch (error) {
    if (page) {
      await page
        .screenshot({ path: resolve('.cache/swagger-tool-failure.png') })
        .catch(() => {});
    }
    record.result = 'FAIL';
    // Only our own assertion messages are recorded, never network/driver exceptions.
    record.failure =
      error instanceof TestAssertionError
        ? error.message
        : 'Request or evidence capture failed; raw exception suppressed';
    stopped = true;
    console.log(`${id}: FAIL; stopping business tests and cleaning up`);
    throw error;
  } finally {
    record.finishedAt = new Date().toISOString();
    save();
  }
}

async function preflight() {
  let databaseUrl = process.env.DATABASE_URL?.trim();
  results.database.source = databaseUrl
    ? 'session environment'
    : '.env.test.local';
  if (!databaseUrl && existsSync('.env.test.local'))
    databaseUrl = parseEnv(
      readFileSync('.env.test.local', 'utf8'),
    ).DATABASE_URL;
  requireCondition(
    Boolean(databaseUrl),
    'DATABASE_URL missing from session and .env.test.local',
  );
  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL invalid; value suppressed');
  }
  requireCondition(
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
      url.hostname.endsWith('.neon.tech') &&
      url.pathname === '/neondb' &&
      ['require', 'verify-ca', 'verify-full'].includes(
        url.searchParams.get('sslmode'),
      ),
    'Expected Neon neondb with TLS; connection value suppressed',
  );
  await new Promise((accept, reject) => {
    const server = createServer();
    server.once('error', () =>
      reject(new Error('Port 3002 is already in use')),
    );
    server.listen(3002, '0.0.0.0', () => server.close(accept));
  });
  const cache = resolve('.cache');
  mkdirSync(cache, { recursive: true });
  const keyDirectory = mkdtempSync(join(cache, 'menu-live-'));
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  writeFileSync(join(keyDirectory, 'private.pem'), privateKey, { mode: 0o600 });
  writeFileSync(join(keyDirectory, 'public.pem'), publicKey, { mode: 0o600 });
  const users = [
    { id: randomUUID(), role: 'MANAGER', status: 'ACTIVE' },
    { id: randomUUID(), role: 'STAFF', status: 'ACTIVE' },
    { id: randomUUID(), role: 'MANAGER', status: 'LOCKED' },
  ];
  const sign = (index, overrides = {}) =>
    jwt.sign({}, privateKey, {
      algorithm: 'RS256',
      issuer: 'csms-user-service',
      audience: 'csms-api',
      subject: users[index].id,
      expiresIn: 1800,
      ...overrides,
    });
  credentials = {
    manager: sign(0),
    staff: sign(1),
    locked: sign(2),
    expired: sign(0, { expiresIn: -1 }),
    issuer: sign(0, { issuer: 'wrong-issuer' }),
    audience: sign(0, { audience: 'wrong-audience' }),
    unknown: sign(0, { subject: randomUUID() }),
    order: randomUUID(),
  };
  app = spawn(process.execPath, ['dist/main.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: '3002',
      DATABASE_ENABLED: 'true',
      DATABASE_URL: databaseUrl,
      DIRECT_DATABASE_URL: '',
      USER_SERVICE_STUB: 'true',
      USER_SERVICE_STUB_USERS: JSON.stringify(users),
      JWT_PUBLIC_KEY: publicKey,
      JWT_ISSUER: 'csms-user-service',
      JWT_AUDIENCE: 'csms-api',
      USER_SERVICE_URL: '',
      USER_SERVICE_TOKEN: '',
      INTERNAL_ORDER_SERVICE_TOKEN: credentials.order,
    },
    stdio: 'ignore',
    windowsHide: true,
  });
  for (let attempt = 0; attempt < 60; attempt++) {
    requireCondition(
      app.exitCode === null,
      'App startup failed; raw logs suppressed',
    );
    try {
      const response = await globalThis.fetch(base + '/health', {
        signal: globalThis.AbortSignal.timeout(1000),
      });
      if (response.ok) break;
    } catch {
      // Startup is bounded; never log a network/driver exception.
    }
    requireCondition(
      attempt < 59,
      'App startup timed out; raw logs suppressed',
    );
    await delay(500);
  }
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    // Add test credentials at transport time, so Swagger never displays/stores them.
    await context.route(`${base}/**`, async (route) => {
      if (
        new URL(route.request().url()).pathname.endsWith('/swagger-ui-init.js')
      ) {
        const response = await route.fetch();
        // Docker's service DNS is unavailable to the local browser. Change only
        // the in-browser server alias, retaining the runtime spec on the app.
        await route.fulfill({
          response,
          body: (await response.text()).replaceAll(
            'http://menu-service:3002',
            base,
          ),
        });
        return;
      }
      const headers = { ...route.request().headers() };
      delete headers.authorization;
      delete headers['x-service-name'];
      delete headers['x-service-token'];
      await route.continue({ headers: { ...headers, ...activeHeaders } });
    });
    page = await context.newPage();
    await page.goto(base + '/docs', { waitUntil: 'networkidle' });
    await page.locator('.swagger-ui .opblock').first().waitFor();
    await page.screenshot({
      path: join(output, 'images', '00-swagger-overview.png'),
      fullPage: true,
    });
    results.browser =
      'Playwright Chromium headless; credentials injected at transport, absent from UI';
  } catch {
    await browser?.close();
    browser = undefined;
    page = undefined;
    results.browser = 'Browser unavailable; no PNG evidence generated yet';
    if (evidenceOnly)
      throw new TestAssertionError('Swagger browser unavailable');
  }
}

const query = (values) => '/api/products?' + new URLSearchParams(values);
const valid = {
  name: prefix + 'Cà phê sữa đá',
  sellingPrice: 35000,
  category: 'DRINK',
  description: 'Đậm đà, ít đường',
};

async function run() {
  await test({
    id: 'H01',
    group: 'Sức khỏe',
    purpose: 'Ứng dụng đang chạy',
    path: '/health',
    actor: 'none',
    expected: '200; status ok và service menu-service',
    image: '01-health-200.png',
  });
  const initial = await test({
    id: 'L00',
    group: 'Dữ liệu ban đầu',
    purpose: 'Ghi số món trước khi tạo dữ liệu',
    expected: '200; meta.total là số món hiện có',
    check: ({ meta }) => {
      results.initialCount = meta.total;
      results.initialCountAt = new Date().toISOString();
      requireCondition(
        meta.page === 1 && meta.limit === 20,
        'Wrong default pagination',
      );
    },
  });
  requireCondition(initial.meta.total >= 0, 'Invalid initial count');
  const security = [
    [
      'A01',
      'none',
      401,
      'UNAUTHORIZED',
      'Thiếu JWT',
      '02-missing-token-401.png',
    ],
    ['A02', 'expired', 401, 'UNAUTHORIZED', 'JWT hết hạn'],
    ['A03', 'issuer', 401, 'UNAUTHORIZED', 'JWT sai issuer'],
    ['A04', 'audience', 401, 'UNAUTHORIZED', 'JWT sai audience'],
    [
      'A05',
      'locked',
      403,
      'ACCOUNT_LOCKED',
      'Tài khoản bị khóa',
      '03-locked-account-403.png',
    ],
    [
      'A06',
      'unknown',
      401,
      'UNAUTHORIZED',
      'Tài khoản không có trong User stub',
    ],
  ];
  for (const [id, actor, status, code, purpose, image] of security)
    await test({
      id,
      actor,
      status,
      code,
      purpose,
      image,
      group: 'Bảo mật',
      expected: `${status} ${code}`,
    });
  await test({
    id: 'A07',
    group: 'Bảo mật',
    purpose: 'STAFF không được tạo món',
    method: 'POST',
    body: valid,
    actor: 'staff',
    status: 403,
    code: 'FORBIDDEN',
    expected: '403 FORBIDDEN; không tạo món',
    image: '04-staff-create-forbidden-403.png',
  });
  const fixtures = [
    valid,
    { ...valid, name: prefix + 'Bánh kem 50% ngon', category: 'CAKE' },
    { ...valid, name: prefix + 'Snack_đậu phộng', category: 'SNACK' },
    { ...valid, name: prefix + 'Bánh kem 50X ngon', category: 'CAKE' },
    { ...valid, name: prefix + 'SnackXđậu phộng', category: 'SNACK' },
    {
      ...valid,
      name: prefix + 'Giá lớn chính xác',
      sellingPrice: 9007199254740991,
    },
  ];
  const products = [];
  for (const [index, body] of fixtures.entries()) {
    const response = await test({
      id: `C0${index + 1}`,
      group: 'Tạo món',
      purpose: `Tạo dữ liệu ${body.category}: ${body.name}`,
      method: 'POST',
      body,
      status: 201,
      expected: '201; dữ liệu đúng, trạng thái AVAILABLE',
      image: index === 0 ? '05-create-vietnamese-product-201.png' : undefined,
      check: ({ data }) => {
        requireCondition(
          data.name === body.name &&
            data.description === body.description &&
            data.sellingPrice === body.sellingPrice &&
            data.category === body.category &&
            data.status === 'AVAILABLE',
          'Created product differs from request',
        );
        const createdAt = Date.parse(data.createdAt);
        requireCondition(
          Math.abs(Date.now() - createdAt) < 60000 &&
            Date.parse(data.updatedAt) >= createdAt,
          'Implausible product timestamps',
        );
      },
    });
    products.push(response.data);
  }
  const product = products[0];
  const missingField = { ...valid };
  delete missingField.sellingPrice;
  const invalid = [
    ['V01', missingField, 'Thiếu trường giá'],
    ['V02', { ...valid, sellingPrice: 0 }, 'Giá bằng 0'],
    ['V03', { ...valid, sellingPrice: 3.5 }, 'Giá thập phân'],
    ['V04', { ...valid, category: 'FOOD' }, 'Danh mục không hợp lệ'],
    ['V05', { ...valid, name: '' }, 'Tên rỗng'],
    [
      'V06',
      { ...valid, name: prefix + 'a'.repeat(151) },
      'Tên dài hơn 150 ký tự',
    ],
    [
      'V07',
      { ...valid, sellingPrice: 9007199254740992 },
      'Giá vượt số nguyên an toàn',
    ],
    ['V08', { ...valid, extra: true }, 'Trường không được khai báo'],
  ];
  for (const [id, body, purpose] of invalid)
    await test({
      id,
      group: 'Dữ liệu không hợp lệ',
      purpose,
      method: 'POST',
      body,
      status: 400,
      code: 'VALIDATION_ERROR',
      expected: '400 VALIDATION_ERROR; không tạo món',
      image: id === 'V02' ? '06-zero-price-validation-400.png' : undefined,
    });
  const all = await test({
    id: 'L01',
    group: 'Danh sách và tìm kiếm',
    purpose: 'Nhiều món, thứ tự mới nhất trước',
    path: query({ search: prefix, limit: '100' }),
    expected: '6 món; createdAt giảm dần, UUID giảm dần nếu cùng thời điểm',
    check: ({ data, meta }) => {
      requireCondition(
        meta.total === fixtures.length && data.length === fixtures.length,
        'Wrong fixture count',
      );
      requireCondition(
        data.every(
          (item, index) =>
            index === 0 ||
            Date.parse(data[index - 1].createdAt) >
              Date.parse(item.createdAt) ||
            (data[index - 1].createdAt === item.createdAt &&
              data[index - 1].id >= item.id),
        ),
        'Products are not newest first',
      );
    },
  });
  for (const [id, search, target] of [
    ['L02', prefix.toLowerCase() + 'cÀ PHÊ', product.id],
    ['L03', prefix + 'Bánh kem 50%', products[1].id],
    ['L04', prefix + 'Snack_', products[2].id],
  ])
    await test({
      id,
      group: 'Danh sách và tìm kiếm',
      purpose:
        id === 'L02'
          ? 'Tìm một phần, không phân biệt hoa/thường'
          : `Tìm ký tự thường ${id === 'L03' ? '%' : '_'}`,
      path: query({ search }),
      expected: 'Chỉ đúng 1 món; không khớp món đối chứng',
      check: ({ data, meta }) =>
        requireCondition(
          meta.total === 1 && data[0]?.id === target,
          'Literal/case-insensitive search mismatch',
        ),
    });
  for (const category of ['DRINK', 'CAKE', 'SNACK'])
    await test({
      id: `L05-${category}`,
      group: 'Danh sách và tìm kiếm',
      purpose: `Lọc danh mục ${category}`,
      path: query({ search: prefix, category }),
      expected: '2 món đúng danh mục',
      check: ({ data, meta }) =>
        requireCondition(
          meta.total === 2 && data.every((p) => p.category === category),
          'Wrong category filter',
        ),
    });
  const firstPage = await test({
    id: 'L06',
    group: 'Danh sách và tìm kiếm',
    purpose: 'Phân trang trang 1',
    path: query({ search: prefix, page: '1', limit: '2' }),
    expected: '2 món đầu; total 6, page 1, limit 2',
    check: ({ data, meta }) =>
      requireCondition(
        JSON.stringify(data.map((p) => p.id)) ===
          JSON.stringify(all.data.slice(0, 2).map((p) => p.id)) &&
          meta.total === 6 &&
          meta.page === 1 &&
          meta.limit === 2,
        'Wrong first page',
      ),
  });
  await test({
    id: 'L07',
    group: 'Danh sách và tìm kiếm',
    purpose: 'Phân trang trang 2',
    path: query({ search: prefix, page: '2', limit: '2' }),
    expected: '2 món tiếp theo; không lặp trang 1',
    check: ({ data, meta }) =>
      requireCondition(
        JSON.stringify(data.map((p) => p.id)) ===
          JSON.stringify(all.data.slice(2, 4).map((p) => p.id)) &&
          data.every((p) => !firstPage.data.some((q) => q.id === p.id)) &&
          meta.page === 2 &&
          meta.total === 6,
        'Wrong second page',
      ),
  });
  await test({
    id: 'L08',
    group: 'Danh sách và tìm kiếm',
    purpose: 'Từ chối limit lớn hơn 100',
    path: query({ limit: '101' }),
    status: 400,
    code: 'VALIDATION_ERROR',
    expected: '400 VALIDATION_ERROR',
  });
  for (const actor of ['manager', 'staff'])
    await test({
      id: `D01-${actor}`,
      group: 'Chi tiết',
      purpose: `${actor} đọc được món đã lưu, tiếng Việt và giá số`,
      path: `/api/products/${product.id}`,
      actor,
      expected: '200; tên/mô tả tiếng Việt, giá là số nguyên đúng',
      image: actor === 'manager' ? '07-product-detail-200.png' : undefined,
      check: ({ data }) =>
        requireCondition(
          JSON.stringify(data) === JSON.stringify(product),
          'Read-back differs from created product',
        ),
    });
  await test({
    id: 'D02',
    group: 'Chi tiết',
    purpose: 'Món không tồn tại',
    path: `/api/products/${randomUUID()}`,
    status: 404,
    code: 'PRODUCT_NOT_FOUND',
    expected: '404 PRODUCT_NOT_FOUND',
    image: '08-product-not-found-404.png',
  });
  await test({
    id: 'D03',
    group: 'Chi tiết',
    purpose: 'UUID không hợp lệ',
    path: '/api/products/invalid-uuid',
    status: 400,
    code: 'VALIDATION_ERROR',
    expected: '400 VALIDATION_ERROR',
  });
  const changes = {
    name: prefix + 'Cà phê sữa đậm đà (đã sửa)',
    sellingPrice: 42000,
    description: 'Tiếng Việt: ă â đ ê ô ơ ư; ít đá',
  };
  const updated = await test({
    id: 'P01',
    group: 'Cập nhật',
    purpose: 'Sửa tên, giá và mô tả',
    method: 'PATCH',
    path: `/api/products/${product.id}`,
    body: changes,
    expected: '200; đúng dữ liệu mới; createdAt giữ nguyên, updatedAt tăng',
    image: '09-update-product-200.png',
    check: ({ data }) =>
      requireCondition(
        Object.entries(changes).every(([key, value]) => data[key] === value) &&
          data.createdAt === product.createdAt &&
          Date.parse(data.updatedAt) > Date.parse(product.updatedAt),
        'Update values/timestamps mismatch',
      ),
  });
  for (const [id, body, purpose] of [
    ['P02', {}, 'Body PATCH rỗng'],
    ['P03', { unknown: 'x' }, 'PATCH trường lạ'],
    ['P04', { status: 'UNAVAILABLE' }, 'Không đổi status qua API thông tin'],
  ])
    await test({
      id,
      group: 'Cập nhật',
      purpose,
      method: 'PATCH',
      path: `/api/products/${product.id}`,
      body,
      status: 400,
      code: 'VALIDATION_ERROR',
      expected: '400 VALIDATION_ERROR',
    });
  for (const [id, path, body] of [
    ['A08', `/api/products/${product.id}`, { sellingPrice: 1 }],
    ['A09', `/api/products/${product.id}/status`, { status: 'UNAVAILABLE' }],
  ])
    await test({
      id,
      group: 'Bảo mật',
      purpose: `STAFF không được PATCH ${id === 'A08' ? 'thông tin' : 'trạng thái'}`,
      method: 'PATCH',
      path,
      body,
      actor: 'staff',
      status: 403,
      code: 'FORBIDDEN',
      expected: '403 FORBIDDEN',
    });
  await test({
    id: 'P05',
    group: 'Cập nhật',
    purpose: 'Đọc lại từ DB; request bị từ chối không làm thay đổi món',
    path: `/api/products/${product.id}`,
    expected: 'Dữ liệu vẫn đúng như lần sửa hợp lệ',
    check: ({ data }) =>
      requireCondition(
        JSON.stringify(data) === JSON.stringify(updated.data),
        'Rejected update altered product',
      ),
  });
  await test({
    id: 'D04',
    group: 'Dữ liệu thật',
    purpose: 'BIGINT lớn nhất được đọc lại thành số chính xác',
    path: `/api/products/${products[5].id}`,
    expected: 'sellingPrice là number 9007199254740991',
    check: ({ data }) =>
      requireCondition(
        typeof data.sellingPrice === 'number' &&
          data.sellingPrice === 9007199254740991,
        'BIGINT round-trip lost precision',
      ),
  });
  const statusPath = `/api/products/${product.id}/status`;
  await test({
    id: 'S01',
    group: 'Trạng thái bán',
    purpose: 'Ngừng bán',
    method: 'PATCH',
    path: statusPath,
    body: { status: 'UNAVAILABLE' },
    expected: '200; status UNAVAILABLE',
    image: '10-disable-product-200.png',
    check: ({ data }) =>
      requireCondition(data.status === 'UNAVAILABLE', 'Disable failed'),
  });
  await test({
    id: 'L09',
    group: 'Danh sách và tìm kiếm',
    purpose: 'Lọc món ngừng bán',
    path: query({ search: prefix, status: 'UNAVAILABLE' }),
    expected: 'Đúng 1 món UNAVAILABLE',
    check: ({ data, meta }) =>
      requireCondition(
        meta.total === 1 &&
          data[0]?.id === product.id &&
          data[0].status === 'UNAVAILABLE',
        'Unavailable filter mismatch',
      ),
  });
  await test({
    id: 'L10',
    group: 'Danh sách và tìm kiếm',
    purpose: 'Lọc món đang bán',
    path: query({ search: prefix, status: 'AVAILABLE' }),
    expected: '5 món AVAILABLE',
    check: ({ data, meta }) =>
      requireCondition(
        meta.total === 5 && data.every((p) => p.status === 'AVAILABLE'),
        'Available filter mismatch',
      ),
  });
  await test({
    id: 'L11',
    group: 'Danh sách và tìm kiếm',
    purpose: 'Không truyền status vẫn gồm cả hai trạng thái',
    path: query({ search: prefix }),
    expected: '6 món, có AVAILABLE và UNAVAILABLE',
    check: ({ data, meta }) =>
      requireCondition(
        meta.total === 6 && new Set(data.map((p) => p.status)).size === 2,
        'Default list lost unavailable products',
      ),
  });
  const internal = `/internal/products/${product.id}`;
  await test({
    id: 'I01',
    group: 'API nội bộ',
    purpose: 'Order đọc món UNAVAILABLE bằng token đúng',
    path: internal,
    actor: 'internal',
    expected: '200; chỉ id/name/sellingPrice/status; giá hiện tại 42000',
    image: '11-internal-unavailable-200.png',
    check: ({ data }) =>
      requireCondition(
        data.status === 'UNAVAILABLE' &&
          data.sellingPrice === 42000 &&
          data.name === changes.name,
        'Internal unavailable/current price mismatch',
      ),
  });
  for (const [id, actor, status, code, purpose] of [
    ['I02', 'internal-missing', 401, 'UNAUTHORIZED', 'Thiếu xác thực nội bộ'],
    ['I03', 'internal-wrong', 401, 'UNAUTHORIZED', 'Sai token nội bộ'],
    ['I04', 'internal-caller', 403, 'FORBIDDEN', 'Caller khác order'],
  ])
    await test({
      id,
      group: 'API nội bộ',
      purpose,
      path: internal,
      actor,
      status,
      code,
      expected: `${status} ${code}`,
    });
  await test({
    id: 'S02',
    group: 'Trạng thái bán',
    purpose: 'Mở bán lại',
    method: 'PATCH',
    path: statusPath,
    body: { status: 'AVAILABLE' },
    expected: '200; status AVAILABLE',
    check: ({ data }) =>
      requireCondition(data.status === 'AVAILABLE', 'Enable failed'),
  });
  await test({
    id: 'S03',
    group: 'Trạng thái bán',
    purpose: 'Trạng thái không hợp lệ',
    method: 'PATCH',
    path: statusPath,
    body: { status: 'HIDDEN' },
    status: 400,
    code: 'VALIDATION_ERROR',
    expected: '400 VALIDATION_ERROR',
  });
  await test({
    id: 'I05',
    group: 'API nội bộ',
    purpose: 'Order đọc món AVAILABLE',
    path: internal,
    actor: 'internal',
    expected: '200; status AVAILABLE',
    check: ({ data }) =>
      requireCondition(
        data.status === 'AVAILABLE',
        'Internal available mismatch',
      ),
  });
  await test({
    id: 'L12',
    group: 'Dữ liệu thật',
    purpose: 'Tổng số món sau các request không hợp lệ',
    expected: 'Tổng ban đầu + đúng 6 món; mặc định page 1 limit 20',
    check: ({ meta }) => {
      results.finalCount = meta.total;
      requireCondition(
        meta.total === results.initialCount + fixtures.length &&
          meta.page === 1 &&
          meta.limit === 20,
        'Unexpected catalog count change (possibly concurrent writes)',
      );
    },
  });
  const swagger = await globalThis
    .fetch(base + '/docs-json')
    .then((response) => response.json());
  const expected = Object.entries(contract.paths).flatMap(
    ([path, operations]) =>
      Object.keys(operations)
        .filter((method) => ['get', 'post', 'patch'].includes(method))
        .map((method) => `${method.toUpperCase()} ${path}`),
  );
  const actual = Object.entries(swagger.paths).flatMap(([path, operations]) =>
    Object.keys(operations)
      .filter((method) =>
        ['get', 'post', 'patch', 'delete', 'put'].includes(method),
      )
      .map((method) => `${method.toUpperCase()} ${path}`),
  );
  requireCondition(
    JSON.stringify(actual.sort()) ===
      JSON.stringify([...expected, 'GET /health'].sort()),
    'Runtime Swagger endpoint list differs from implementation contract',
  );
  results.runtimeSwagger = {
    operations: actual,
    informationPatchMinProperties:
      swagger.components.schemas.UpdateProductRequestDto.minProperties,
    informationPatchAdditionalProperties:
      swagger.components.schemas.UpdateProductRequestDto.additionalProperties,
  };
}

async function cleanup() {
  if (!app || app.exitCode !== null || !credentials) return;
  // Discover even a POST that committed but whose HTTP response was lost.
  try {
    const response = await fetchJson(
      'GET',
      query({ search: prefix, limit: '100' }),
      undefined,
      { Authorization: `Bearer ${credentials.manager}` },
    );
    if (response.status === 200)
      for (const product of response.body.data)
        if (product.name.startsWith(prefix))
          created.set(product.id, product.name);
  } catch {
    results.cleanupDiscovery =
      'Failed; unknown committed POST may require manual search by prefix';
  }
  results.created = [...created].map(([id, name]) => ({ id, name }));
  for (const [id] of created) {
    const record = { id, result: 'FAIL' };
    results.cleanup = results.cleanup.filter((item) => item.id !== id);
    results.cleanup.push(record);
    try {
      const headers = { Authorization: `Bearer ${credentials.manager}` };
      const before = await fetchJson(
        'GET',
        `/api/products/${id}`,
        undefined,
        headers,
      );
      requireCondition(
        before.status === 200 && before.body.data.name.startsWith(prefix),
        'Cleanup prefix check failed',
      );
      const changed = await fetchJson(
        'PATCH',
        `/api/products/${id}/status`,
        { status: 'UNAVAILABLE' },
        headers,
      );
      const after = await fetchJson(
        'GET',
        `/api/products/${id}`,
        undefined,
        headers,
      );
      requireCondition(
        changed.status === 200 &&
          after.status === 200 &&
          after.body.data.status === 'UNAVAILABLE',
        'Cleanup failed',
      );
      record.result = 'PASS';
      record.status = 'UNAVAILABLE';
      record.name = after.body.data.name;
    } catch {
      record.reason = 'Could not verify UNAVAILABLE; manual action required';
    }
    save();
  }
}

async function runEvidence() {
  requireCondition(
    Boolean(page),
    'Swagger browser required in evidence-only mode',
  );
  const productId = results.created[0].id;
  const path = `/api/products/${productId}`;
  const definitions = [
    {
      id: 'E01',
      purpose: 'Swagger: sức khỏe',
      path: '/health',
      actor: 'none',
      image: '01-health-200.png',
    },
    {
      id: 'E02',
      purpose: 'Swagger: thiếu JWT',
      actor: 'none',
      status: 401,
      code: 'UNAUTHORIZED',
      image: '02-missing-token-401.png',
    },
    {
      id: 'E03',
      purpose: 'Swagger: tài khoản khóa',
      actor: 'locked',
      status: 403,
      code: 'ACCOUNT_LOCKED',
      image: '03-locked-account-403.png',
    },
    {
      id: 'E04',
      purpose: 'Swagger: STAFF tạo món bị từ chối',
      method: 'POST',
      body: valid,
      actor: 'staff',
      status: 403,
      code: 'FORBIDDEN',
      image: '04-staff-create-forbidden-403.png',
    },
    {
      id: 'E05',
      purpose: 'Swagger: tạo món có tiếng Việt',
      method: 'POST',
      body: { ...valid, name: prefix + 'Bằng chứng Swagger' },
      status: 201,
      image: '05-create-vietnamese-product-201.png',
    },
    {
      id: 'E06',
      purpose: 'Swagger: giá 0 bị từ chối',
      method: 'POST',
      body: { ...valid, sellingPrice: 0 },
      status: 400,
      code: 'VALIDATION_ERROR',
      image: '06-zero-price-validation-400.png',
    },
    {
      id: 'E07',
      purpose: 'Swagger: đọc món thật trên Neon',
      path,
      image: '07-product-detail-200.png',
    },
    {
      id: 'E08',
      purpose: 'Swagger: món không tồn tại',
      path: `/api/products/${randomUUID()}`,
      status: 404,
      code: 'PRODUCT_NOT_FOUND',
      image: '08-product-not-found-404.png',
    },
    {
      id: 'E09',
      purpose: 'Swagger: sửa mô tả món test',
      method: 'PATCH',
      path,
      body: {
        description: 'Tiếng Việt: ă â đ ê ô ơ ư; ít đá; bằng chứng Swagger',
      },
      image: '09-update-product-200.png',
    },
    {
      id: 'E10',
      purpose: 'Swagger: ngừng bán món test',
      method: 'PATCH',
      path: path + '/status',
      body: { status: 'UNAVAILABLE' },
      image: '10-disable-product-200.png',
    },
    {
      id: 'E11',
      purpose: 'Swagger: Order đọc món đã ngừng bán',
      path: `/internal/products/${productId}`,
      actor: 'internal',
      image: '11-internal-unavailable-200.png',
    },
    {
      id: 'E13',
      purpose: 'Swagger: danh sách món test đã ngừng bán',
      path: query({ search: prefix, status: 'UNAVAILABLE', limit: '100' }),
      image: '12-products-list-200.png',
      check: ({ data, meta }) =>
        requireCondition(
          meta.total === results.created.length &&
            data.every((product) => product.status === 'UNAVAILABLE'),
          'Final list contains an available or missing test product',
        ),
    },
  ];
  results.evidenceInitialCount ??= (
    await fetchJson('GET', '/api/products', undefined, {
      Authorization: `Bearer ${credentials.manager}`,
    })
  ).body.meta.total;
  for (const definition of definitions.filter(
    (definition) =>
      !results.cases.some(
        (item) => item.id === definition.id && item.result === 'PASS',
      ),
  ))
    await test({
      group: 'Bằng chứng Swagger',
      expected: `${definition.status ?? 200}${definition.code ? ' ' + definition.code : '; response đúng schema OpenAPI'}`,
      ...definition,
    });
  if (
    !results.cases.some((item) => item.id === 'E12' && item.result === 'PASS')
  )
    await test({
      id: 'E12',
      group: 'Bằng chứng Swagger',
      purpose: 'Kiểm tra tổng món sau lượt chụp ảnh',
      expected:
        'Tổng trước bằng chứng + 1 món; không có bản ghi do request bị từ chối',
      check: ({ meta }) => {
        results.evidenceFinalCount = meta.total;
        requireCondition(
          meta.total === results.evidenceInitialCount + 1,
          'Unexpected count after Swagger evidence',
        );
      },
    });
}

save();
try {
  await preflight();
  if (evidenceOnly) await runEvidence();
  else await run();
  results.outcome = 'COMPLETED';
  delete results.stopReason;
} catch {
  results.outcome = results.cases.some((item) => item.result === 'FAIL')
    ? 'STOPPED_ON_FAILURE'
    : 'BLOCKED';
  results.stopReason =
    results.outcome === 'BLOCKED'
      ? 'Preflight/startup/runtime verification failed; raw exception suppressed to protect secrets'
      : 'Stopped at the first failed scenario, as requested';
  process.exitCode = 1;
} finally {
  await cleanup();
  await browser?.close();
  if (app && app.exitCode === null) {
    app.kill();
    await new Promise((accept) => app.once('exit', accept));
  }
  results.finishedAt = new Date().toISOString();
  save();
  console.log(
    JSON.stringify({
      outcome: results.outcome,
      passed: results.cases.filter((item) => item.result === 'PASS').length,
      failed: results.cases.filter((item) => item.result === 'FAIL').length,
      createdIds: [...created.keys()],
      cleanup: results.cleanup.map(({ id, result }) => ({ id, result })),
    }),
  );
}
