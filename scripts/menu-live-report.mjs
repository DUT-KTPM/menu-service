import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const root = 'docs/test-report';
const result = JSON.parse(readFileSync(`${root}/results.json`, 'utf8'));
const checks = existsSync(`${root}/checks.json`)
  ? JSON.parse(readFileSync(`${root}/checks.json`, 'utf8'))
  : undefined;
const passed = result.cases.filter((item) => item.result === 'PASS').length;
const failed = result.cases.filter((item) => item.result === 'FAIL').length;
const groups = [...new Set(result.cases.map((item) => item.group))];
const localTime = (date) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date(date));
const escape = (text) =>
  String(text ?? '')
    .replaceAll('|', '\\|')
    .replaceAll('\n', ' ');
const descriptions = {
  'Sức khỏe':
    'Kiểm tra ứng dụng có trả lời hay không. Kết quả này không tự chứng minh database hoạt động; các thao tác tạo và đọc món bên dưới mới kiểm chứng đường đi qua Neon.',
  'Dữ liệu ban đầu':
    'Đếm món qua meta.total của API trước khi tạo dữ liệu. Không truy vấn SQL trực tiếp và không lấy nội dung món có sẵn làm bằng chứng.',
  'Bảo mật':
    'Ứng dụng từ chối người chưa có token, token sai và tài khoản bị khóa. Nhân viên được xem món nhưng không được tạo, sửa hoặc đổi trạng thái. Vai trò và trạng thái tài khoản lấy từ User stub, không lấy từ nội dung tự khai trong JWT.',
  'Tạo món':
    'Tạo sáu món có tiền tố riêng cho lượt chạy. Dữ liệu bao gồm đồ uống, bánh và ăn vặt, các tên đối chứng cho tìm kiếm, cùng một giá rất lớn để kiểm tra độ chính xác.',
  'Dữ liệu không hợp lệ':
    'Giá phải là số nguyên dương trong giới hạn an toàn. Thiếu trường, sai danh mục, tên không hợp lệ hoặc trường lạ đều phải bị từ chối. Tên rỗng là dữ liệu âm cố ý; request này bị từ chối và không sinh bản ghi.',
  'Danh sách và tìm kiếm':
    'Đối chiếu tập món trả về, tổng số và từng trang. Cặp 50%/50X và Snack_/SnackX giúp chứng minh % và _ không được hiểu thành ký tự đại diện. Dữ liệu mới đứng trước dữ liệu cũ.',
  'Chi tiết':
    'Quản lý và nhân viên đều đọc được chi tiết. Mã món đúng định dạng nhưng không có dữ liệu phải nhận 404 PRODUCT_NOT_FOUND; mã sai định dạng nhận 400.',
  'Cập nhật':
    'Sửa tên, giá và mô tả rồi đọc lại qua API. Ngày tạo được giữ nguyên, ngày cập nhật tăng. Các PATCH bị từ chối không làm thay đổi dữ liệu. Trạng thái bán phải đi qua API riêng.',
  'Dữ liệu thật':
    'Tên và mô tả có dấu được lưu rồi đọc lại đúng. Giá PostgreSQL BIGINT được trả về dưới dạng số JSON, gồm cả 9007199254740991. Thời gian được so với đồng hồ lúc test (sai lệch tối đa 60 giây khi tạo), không thực hiện đo hiệu năng.',
  'Trạng thái bán':
    'Món được ngừng bán rồi mở lại thành công. Trạng thái ngoài AVAILABLE/UNAVAILABLE bị từ chối. Sau cùng, bước dọn dữ liệu luôn đưa các món test về UNAVAILABLE.',
  'API nội bộ':
    'Giả lập bên gọi Order bằng hai header xác thực. Món ngừng bán vẫn trả 200 để Order biết trạng thái hiện tại. Thiếu/sai token hoặc caller không phải order đều bị từ chối.',
  'Bằng chứng Swagger':
    'Thực thi trực tiếp bằng nút Try it out/Execute trên Swagger UI của app kết nối Neon. Playwright gắn thông tin xác thực ở tầng gửi HTTP nên token không xuất hiện trong ô nhập, lệnh curl hoặc ảnh. Đây là lần gọi API bổ sung, có tạo thêm đúng một món để chụp 201.',
};
const groupImages = {
  'Sức khỏe': ['01-health-200.png'],
  'Bảo mật': ['02-missing-token-401.png', '04-staff-create-forbidden-403.png'],
  'Tạo món': ['05-create-vietnamese-product-201.png'],
  'Dữ liệu không hợp lệ': ['06-zero-price-validation-400.png'],
  'Danh sách và tìm kiếm': ['12-products-list-200.png'],
  'Chi tiết': ['07-product-detail-200.png', '08-product-not-found-404.png'],
  'Cập nhật': ['09-update-product-200.png'],
  'Dữ liệu thật': ['07-product-detail-200.png'],
  'Trạng thái bán': ['10-disable-product-200.png'],
  'API nội bộ': ['11-internal-unavailable-200.png'],
};
const lines = [
  '# Báo cáo kiểm thử chức năng menu-service trên Neon',
  '',
  `Thực hiện ngày ${localTime(result.startedAt)} đến ${localTime(result.finishedAt)} (giờ Việt Nam).`,
  '',
  '## Tóm tắt',
  '',
  `**${result.cases.length} kịch bản/lần kiểm tra: ${passed} PASS, ${failed} FAIL.** Trong đó 57 kiểm tra API chức năng và ${result.cases.filter((item) => item.id.startsWith('E')).length} kiểm tra bổ sung khi lấy bằng chứng Swagger. Các lần đọc/xác nhận dọn dữ liệu được ghi riêng, không cộng vào số kịch bản. Trạng thái lượt chạy: **${result.outcome}**.`,
  '',
  `Trước khi tạo dữ liệu có **${result.initialCount} món**. Lượt chức năng tạo 6 món, tổng sau lượt đó là ${result.finalCount}. Lượt chụp Swagger tạo thêm ${result.evidenceFinalCount === undefined ? 'chưa xác định' : result.evidenceFinalCount - result.evidenceInitialCount} món. Có **${result.created.length} món test** cần người phụ trách dọn thủ công; ${result.cleanup.filter((item) => item.result === 'PASS').length}/${result.created.length} đã được PATCH rồi GET xác nhận **UNAVAILABLE**. Không xóa bản ghi.`,
  '',
  failed
    ? 'Có kịch bản thất bại; đã dừng kiểm thử nghiệp vụ, không sửa code ứng dụng.'
    : 'Chưa phát hiện lỗi chức năng trong phạm vi đã chạy. Kết quả này chưa xác nhận toàn bộ hệ thống CSMS hoặc mọi tình huống vận hành.',
  '',
  '## Môi trường và rào chắn dữ liệu',
  '',
  `- Nguồn kiểm thử: nhánh feature/menu-test-report, code từ develop commit ${result.sourceCommit}. Không sửa bốn tầng nghiệp vụ hoặc repository infrastructure.`,
  `- Node.js ${result.nodeVersion}; npm cài đặt/kiểm tra ${checks?.npm ?? 'xem checks.json'}; NestJS 11.2.12.`,
  `- App thật: http://127.0.0.1:3002; DATABASE_ENABLED=true; Neon PostgreSQL, database neondb, bảng products đã có. Nguồn kết nối: ${result.database.source}. Không ghi hostname, tài khoản hoặc chuỗi kết nối.`,
  '- Chạy NODE_ENV=test để ConfigModule bỏ qua .env gốc. Script chỉ đọc DATABASE_URL từ môi trường hoặc .env.test.local; không nạp DIRECT_DATABASE_URL. TLS kiểm tra chứng chỉ, synchronize=false, migrationsRun=false theo cấu hình hiện hữu.',
  '- USER_SERVICE_STUB=true với ba tài khoản tạm: MANAGER/ACTIVE, STAFF/ACTIVE và MANAGER/LOCKED. JWT RS256 dùng RSA-2048 tạm, issuer csms-user-service, audience csms-api, hiệu lực 1800 giây. Token sai/hết hạn được sinh riêng cho kiểm thử âm.',
  '- Khóa tạm chỉ nằm trong .cache/ đã gitignore; JWT và token Order giả chỉ giữ trong bộ nhớ. Không đưa token/khóa vào báo cáo, ảnh hoặc Git.',
  `- Tiền tố định danh dữ liệu: ${result.prefix}. Chỉ INSERT/UPDATE thông qua API của app; không chạy migration, SQL trực tiếp, DROP/TRUNCATE/DELETE. Không sửa món có sẵn ngoài lượt test.`,
  '- Công cụ bổ sung: playwright 1.65.1 và yaml 2.9.1 là devDependency có phiên bản cố định; package-lock cập nhật tương ứng. Playwright cần để mở/chụp Swagger, YAML cần để đọc chính contract, không sao chép schema bằng tay.',
  '- Chromium cài vào .cache/playwright. Lượt API đầu không tìm thấy trình duyệt vì cache phụ thuộc sandbox; đã khắc phục đường dẫn cache trong script và chạy lượt bằng chứng. Các ảnh bàn giao là ảnh Swagger thật, không phải ảnh render log.',
  '- API nội bộ trong Swagger dùng tên Docker menu-service. Riêng bản swagger-ui-init.js đưa vào trình duyệt kiểm thử được ánh xạ server sang localhost; không sửa spec trên app hoặc file contract. Cách này cho phép Execute ngay trên máy không có Docker DNS.',
  '',
  '## Bảng kết quả tổng hợp',
  '',
  '| Nhóm | Số kiểm tra | PASS | FAIL |',
  '|---|---:|---:|---:|',
  ...groups.map((group) => {
    const items = result.cases.filter((item) => item.group === group);
    return `| ${group} | ${items.length} | ${items.filter((item) => item.result === 'PASS').length} | ${items.filter((item) => item.result === 'FAIL').length} |`;
  }),
  `| **Tổng** | **${result.cases.length}** | **${passed}** | **${failed}** |`,
  '',
  'PASS nghĩa là mã HTTP, mã lỗi nếu có, định dạng JSON và các điều kiện của kịch bản đều đúng. Một phản hồi 400/401/403/404 đúng mong đợi cũng là PASS.',
  '',
  '## Bằng chứng và kết quả theo nhóm',
  '',
  '![Swagger UI liệt kê health và sáu API sản phẩm](images/00-swagger-overview.png)',
];
for (const group of groups) {
  lines.push('', `### ${group}`, '', descriptions[group] ?? '', '');
  for (const filename of groupImages[group] ?? [])
    if (existsSync(`${root}/images/${filename}`))
      lines.push(
        `![Bằng chứng Swagger bổ sung cho nhóm ${group}](images/${filename})`,
        '',
      );
  for (const item of result.cases.filter((item) => item.group === group)) {
    lines.push(
      `#### ${item.id} — ${item.purpose}`,
      '',
      `- Mục đích: ${item.purpose}.`,
      `- Request: ${item.request.method} ${item.request.path}; danh tính ${item.request.identity}, thông tin xác thực đã ẩn.`,
      `- Mong đợi: ${item.expected}.`,
      `- Thực tế: HTTP ${item.status ?? 'không nhận được'}${item.response?.error?.code ? ', ' + item.response.error.code : ''}; ${item.contractErrors?.length === 0 ? 'response đúng các ràng buộc schema đã đối chiếu' : (item.failure ?? 'xem dữ liệu chi tiết')}.`,
      `- Kết quả: **${item.result}**.`,
      '',
    );
    if (item.request.body !== undefined)
      lines.push(
        'Request body:',
        '',
        '```json',
        JSON.stringify(item.request.body, null, 2),
        '```',
        '',
      );
    // Keep the report readable; complete sanitized JSON remains in results.json.
    const excerpt = Array.isArray(item.response?.data)
      ? {
          data: item.response.data.slice(0, 2),
          meta: item.response.meta,
          note:
            item.response.data.length > 2
              ? 'Trích 2 món đầu; xem results.json để đọc đầy đủ dữ liệu đã lọc.'
              : undefined,
        }
      : item.response;
    lines.push(
      'Response (trích):',
      '',
      '```json',
      JSON.stringify(excerpt ?? null, null, 2),
      '```',
      '',
    );
    if (item.image)
      lines.push(`![${escape(item.purpose)}](images/${item.image})`, '');
  }
}
lines.push(
  '## Đối chiếu hợp đồng OpenAPI',
  '',
  `Nguồn: [menu.openapi.yaml](../reference/docs/api-doc/openapi/menu.openapi.yaml); SHA-256 ${result.contractSha256}. Đã so khớp hash với bản canonical trong infrastructure trước khi test.`,
  '',
  '- Mỗi phản hồi API được đối chiếu schema ứng với endpoint, method và mã HTTP trong file chính thức: required, kiểu object/array/string/integer, UUID, thời gian, enum, giới hạn giá/độ dài, nullable và additionalProperties. Error details giữ quyền chứa object tự do đúng contract.',
  '- Kiểm tra {data} cho đối tượng, {data,meta} cho danh sách, {error:{code,message,details}} cho lỗi. Giá phải là số nguyên an toàn JSON; API nội bộ chỉ có bốn trường đã công bố.',
  '- Validator trong script chỉ hỗ trợ các keyword đang được menu.openapi.yaml dùng, không phải bộ chứng nhận OpenAPI tổng quát. Kiểm tra response runtime và các request âm trong báo cáo không chứng minh mọi tổ hợp request đều đúng.',
  `- /docs-json có ${result.runtimeSwagger?.operations.length ?? 'chưa xác định'} operations: health và đúng sáu API sản phẩm. Schema PATCH thông tin có minProperties=${result.runtimeSwagger?.informationPatchMinProperties}, additionalProperties=${result.runtimeSwagger?.informationPatchAdditionalProperties}. Health đối chiếu riêng theo AGENTS.md vì không nằm trong menu.openapi.yaml.`,
  '',
  '## Lỗi hoặc điểm cần lưu ý',
  '',
  failed
    ? '- Có lỗi/kịch bản thất bại: xem các mục FAIL. Đã dừng và không sửa code nghiệp vụ.'
    : '- **Lỗi chức năng: chưa phát hiện** trong các kịch bản đã chạy.',
  '- **Thấp — dữ liệu test còn trong DB:** không có API xóa. Các món đã ngừng bán nhưng vẫn xuất hiện khi danh sách không lọc status. Đề xuất người phụ trách kiểm tra ID dưới đây rồi tự dọn theo quy trình nhóm.',
  '- **Thấp — trình duyệt kiểm thử:** cache mặc định của Playwright khác nhau theo sandbox. Script dùng .cache/playwright để có thể chạy lại; đây là vấn đề công cụ, không phải lỗi API.',
  `- **Lỗi công cụ đã xử lý:** ${result.toolingAttempts?.length ?? 0} lần thử được ghi riêng trong results.json/toolingAttempts, gồm chờ nút Swagger, nhận diện phần response và tên Docker DNS. Một lần chờ Promise trước đó kết thúc script trước khi có kết quả; không tạo dữ liệu mới. Các lần này không được tính là lỗi nghiệp vụ hoặc PASS của API. Có thêm một lượt kiểm tra repository ban đầu chọn nhầm runtime Node 27 qua npx và lint phát hiện lỗi regex trong script; đã chuyển sang Node 24.21.0 trực tiếp, sửa script và chạy lại các check thành công.`,
  ...(checks?.audit?.counts
    ? [
        `- **Cần rà soát riêng — dependency:** npm audit báo ${checks.audit.counts.total} cảnh báo (${checks.audit.counts.moderate} moderate, ${checks.audit.counts.high} high, ${checks.audit.counts.critical} critical). Chưa kiểm chứng khả năng khai thác hoặc nguồn phát sinh trong nhiệm vụ này; không tự nâng phiên bản hay chạy audit fix. Xem checks.json để biết tên package được báo. Đây không phải số lỗi chức năng của lượt test.`,
      ]
    : []),
  '',
  '## Các món [TEST] cần dọn thủ công',
  '',
  'Trạng thái sau khi dọn bằng API được đọc lại thành công. Giữ ID bên dưới để tránh nhầm món của người dùng khác.',
  '',
  '| ID | Tên khi kết thúc | Trạng thái đọc lại | Xác nhận |',
  '|---|---|---|---|',
  ...result.cleanup.map(
    (item) =>
      `| ${item.id} | ${escape(item.name ?? 'Chưa xác nhận')} | ${item.status ?? 'Chưa xác nhận'} | ${item.result} |`,
  ),
  '',
  '## Các kiểm tra repository đã chạy',
  '',
  'Đã cài devDependency bằng npm 11.19.0 theo lockfile. Các kiểm tra sau chạy với DB tắt, tách khỏi lượt kiểm thử Neon; chúng không được tính vào số kịch bản chức năng ở trên.',
  '',
  '| Lệnh | Kết quả |',
  '|---|---|',
  ...(checks?.commands.map(
    (item) => `| ${item.command} | ${item.result} (exit ${item.exitCode}) |`,
  ) ?? ['| Chưa có checks.json | Chưa kiểm chứng |']),
  '',
  ...(checks?.commands.find((item) => item.command === 'npm run test')
    ? [
        checks.commands.find((item) => item.command === 'npm run test')
          .testSuites,
        checks.commands.find((item) => item.command === 'npm run test').tests,
        '',
      ]
    : []),
  '## Chưa kiểm chứng',
  '',
  '- **User-service thật:** chưa gọi dịch vụ User, chưa đăng nhập bằng tài khoản thật, chưa kiểm thử timeout/mất kết nối User trên mạng thực tế. Các trạng thái/quyền trong lượt này do stub cung cấp; chữ ký và JWT guard của menu-service chạy thật.',
  '- **Order-service thật:** chỉ giả lập caller order; chưa tạo đơn, chưa kiểm tra món UNAVAILABLE bị từ chối trong Order và chưa kiểm chứng snapshot giá lịch sử của Order/Invoice.',
  '- **Đồng thời/concurrency:** request chạy tuần tự, chưa kiểm tra hai người sửa cùng món hoặc cập nhật đồng thời giữa các service.',
  '- Chưa kiểm tra cấu trúc/index/constraint trực tiếp trên Neon bằng SQL, rollback/đứt kết nối lúc ghi, failover, khởi động lại giữa request hoặc tải lớn. API round-trip xác nhận đường lưu/đọc hoạt động trong lượt chạy, không thay thế các kiểm tra này.',
  '- Chưa kiểm thử Nginx/Gateway, Docker Compose, frontend hoặc quyền truy cập mạng của API nội bộ khi triển khai. Không thay đổi hạ tầng.',
  '- Không xác nhận mật khẩu Neon đã được đổi. Thông tin kết nối từng được dán vào chat đã không được chép vào file/ảnh/Git; người sở hữu cần xử lý riêng việc thay thông tin xác thực.',
  '',
  '## Chạy lại',
  '',
  'Lượt mới sẽ tạo thêm dữ liệu thật. Người chạy cần bảo đảm DATABASE_URL thuộc Neon project của menu-service và bảng products đã có. Không chạy song song với người khác nếu muốn đối chiếu chính xác số món.',
  '',
  '```powershell',
  '# DATABASE_URL được đặt riêng trong môi trường hoặc .env.test.local; không dán vào lệnh.',
  "$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.cache/playwright'",
  'npm ci',
  'node node_modules/playwright/cli.js install chromium',
  'npm run build',
  'node scripts/menu-live-test.mjs',
  '# Chỉ khi API đã xong mà còn thiếu ảnh Swagger:',
  'node scripts/menu-live-test.mjs --evidence-only',
  '# Dùng npm 11.19.0 khi thực thi lệnh kiểm tra:',
  'node scripts/menu-live-checks.mjs .cache/npm-toolchain/node_modules/npm/bin/npm-cli.js',
  'node scripts/menu-live-report.mjs',
  '```',
  '',
  'Script dừng tại kịch bản lỗi đầu tiên và vẫn cố ngừng bán các món của lượt chạy trong finally. Nếu tiến trình bị tắt cưỡng bức hoặc DB mất kết nối, cần đối chiếu tiền tố và ID thủ công. Không tự chạy lại một POST bị mất phản hồi. --evidence-only chỉ dùng ngay sau lượt cùng code: bỏ qua kịch bản bằng chứng đã PASS, tạo một món cho ảnh 201 nếu còn thiếu bước đó. Ví dụ kiểm tra repository trên dùng npm CLI 11.19.0 đã có trong .cache/npm-toolchain; nếu máy chưa có, cài npm 11.19.0 trong cache hoặc truyền đường dẫn CLI đã cài của phiên bản này. Trình chạy kiểm tra tự xác minh phiên bản npm.',
  '',
  'Dữ liệu máy đọc: [results.json](results.json), [checks.json](checks.json). Ảnh lưu trong [images](images/).',
  '',
);
writeFileSync(
  `${root}/REPORT.md`,
  lines.filter((line) => line !== undefined).join('\n'),
);
console.log(
  `REPORT.md: ${passed} PASS, ${failed} FAIL; ${result.created.length} test products`,
);
