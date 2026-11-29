# Báo cáo kiểm thử chức năng menu-service trên Neon

Thực hiện ngày 15:07:30 29/11/26 đến 15:22:47 29/11/26 (giờ Việt Nam).

## Tóm tắt

**70 kịch bản/lần kiểm tra: 70 PASS, 0 FAIL.** Trong đó 57 kiểm tra API chức năng và 13 kiểm tra bổ sung khi lấy bằng chứng Swagger. Các lần đọc/xác nhận dọn dữ liệu được ghi riêng, không cộng vào số kịch bản. Trạng thái lượt chạy: **COMPLETED**.

Trước khi tạo dữ liệu có **0 món**. Lượt chức năng tạo 6 món, tổng sau lượt đó là 6. Lượt chụp Swagger tạo thêm 1 món. Có **7 món test** cần người phụ trách dọn thủ công; 7/7 đã được PATCH rồi GET xác nhận **UNAVAILABLE**. Không xóa bản ghi.

Chưa phát hiện lỗi chức năng trong phạm vi đã chạy. Kết quả này chưa xác nhận toàn bộ hệ thống CSMS hoặc mọi tình huống vận hành.

## Môi trường và rào chắn dữ liệu

- Nguồn kiểm thử: nhánh feature/menu-test-report, code từ develop commit 386c4e84e764aab9c6c031ec359d515465403891. Không sửa bốn tầng nghiệp vụ hoặc repository infrastructure.
- Node.js v24.21.0; npm cài đặt/kiểm tra 11.19.0; NestJS 11.2.12.
- App thật: http://127.0.0.1:3002; DATABASE_ENABLED=true; Neon PostgreSQL, database neondb, bảng products đã có. Nguồn kết nối: .env.test.local. Không ghi hostname, tài khoản hoặc chuỗi kết nối.
- Chạy NODE_ENV=test để ConfigModule bỏ qua .env gốc. Script chỉ đọc DATABASE_URL từ môi trường hoặc .env.test.local; không nạp DIRECT_DATABASE_URL. TLS kiểm tra chứng chỉ, synchronize=false, migrationsRun=false theo cấu hình hiện hữu.
- USER_SERVICE_STUB=true với ba tài khoản tạm: MANAGER/ACTIVE, STAFF/ACTIVE và MANAGER/LOCKED. JWT RS256 dùng RSA-2048 tạm, issuer csms-user-service, audience csms-api, hiệu lực 1800 giây. Token sai/hết hạn được sinh riêng cho kiểm thử âm.
- Khóa tạm chỉ nằm trong .cache/ đã gitignore; JWT và token Order giả chỉ giữ trong bộ nhớ. Không đưa token/khóa vào báo cáo, ảnh hoặc Git.
- Tiền tố định danh dữ liệu: [TEST] 20261129080730 . Chỉ INSERT/UPDATE thông qua API của app; không chạy migration, SQL trực tiếp, DROP/TRUNCATE/DELETE. Không sửa món có sẵn ngoài lượt test.
- Công cụ bổ sung: playwright 1.65.1 và yaml 2.9.1 là devDependency có phiên bản cố định; package-lock cập nhật tương ứng. Playwright cần để mở/chụp Swagger, YAML cần để đọc chính contract, không sao chép schema bằng tay.
- Chromium cài vào .cache/playwright. Lượt API đầu không tìm thấy trình duyệt vì cache phụ thuộc sandbox; đã khắc phục đường dẫn cache trong script và chạy lượt bằng chứng. Các ảnh bàn giao là ảnh Swagger thật, không phải ảnh render log.
- API nội bộ trong Swagger dùng tên Docker menu-service. Riêng bản swagger-ui-init.js đưa vào trình duyệt kiểm thử được ánh xạ server sang localhost; không sửa spec trên app hoặc file contract. Cách này cho phép Execute ngay trên máy không có Docker DNS.

## Bảng kết quả tổng hợp

| Nhóm | Số kiểm tra | PASS | FAIL |
|---|---:|---:|---:|
| Sức khỏe | 1 | 1 | 0 |
| Dữ liệu ban đầu | 1 | 1 | 0 |
| Bảo mật | 9 | 9 | 0 |
| Tạo món | 6 | 6 | 0 |
| Dữ liệu không hợp lệ | 8 | 8 | 0 |
| Danh sách và tìm kiếm | 13 | 13 | 0 |
| Chi tiết | 4 | 4 | 0 |
| Cập nhật | 5 | 5 | 0 |
| Dữ liệu thật | 2 | 2 | 0 |
| Trạng thái bán | 3 | 3 | 0 |
| API nội bộ | 5 | 5 | 0 |
| Bằng chứng Swagger | 13 | 13 | 0 |
| **Tổng** | **70** | **70** | **0** |

PASS nghĩa là mã HTTP, mã lỗi nếu có, định dạng JSON và các điều kiện của kịch bản đều đúng. Một phản hồi 400/401/403/404 đúng mong đợi cũng là PASS.

## Bằng chứng và kết quả theo nhóm

![Swagger UI liệt kê health và sáu API sản phẩm](images/00-swagger-overview.png)

### Sức khỏe

Kiểm tra ứng dụng có trả lời hay không. Kết quả này không tự chứng minh database hoạt động; các thao tác tạo và đọc món bên dưới mới kiểm chứng đường đi qua Neon.

![Bằng chứng Swagger bổ sung cho nhóm Sức khỏe](images/01-health-200.png)

#### H01 — Ứng dụng đang chạy

- Mục đích: Ứng dụng đang chạy.
- Request: GET /health; danh tính none, thông tin xác thực đã ẩn.
- Mong đợi: 200; status ok và service menu-service.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "status": "ok",
    "service": "menu-service"
  }
}
```


### Dữ liệu ban đầu

Đếm món qua meta.total của API trước khi tạo dữ liệu. Không truy vấn SQL trực tiếp và không lấy nội dung món có sẵn làm bằng chứng.

#### L00 — Ghi số món trước khi tạo dữ liệu

- Mục đích: Ghi số món trước khi tạo dữ liệu.
- Request: GET /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 200; meta.total là số món hiện có.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0
  }
}
```


### Bảo mật

Ứng dụng từ chối người chưa có token, token sai và tài khoản bị khóa. Nhân viên được xem món nhưng không được tạo, sửa hoặc đổi trạng thái. Vai trò và trạng thái tài khoản lấy từ User stub, không lấy từ nội dung tự khai trong JWT.

![Bằng chứng Swagger bổ sung cho nhóm Bảo mật](images/02-missing-token-401.png)

![Bằng chứng Swagger bổ sung cho nhóm Bảo mật](images/04-staff-create-forbidden-403.png)

#### A01 — Thiếu JWT

- Mục đích: Thiếu JWT.
- Request: GET /api/products; danh tính none, thông tin xác thực đã ẩn.
- Mong đợi: 401 UNAUTHORIZED.
- Thực tế: HTTP 401, UNAUTHORIZED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "An authenticated identity is required",
    "details": null
  }
}
```

#### A02 — JWT hết hạn

- Mục đích: JWT hết hạn.
- Request: GET /api/products; danh tính expired, thông tin xác thực đã ẩn.
- Mong đợi: 401 UNAUTHORIZED.
- Thực tế: HTTP 401, UNAUTHORIZED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "An authenticated identity is required",
    "details": null
  }
}
```

#### A03 — JWT sai issuer

- Mục đích: JWT sai issuer.
- Request: GET /api/products; danh tính issuer, thông tin xác thực đã ẩn.
- Mong đợi: 401 UNAUTHORIZED.
- Thực tế: HTTP 401, UNAUTHORIZED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "An authenticated identity is required",
    "details": null
  }
}
```

#### A04 — JWT sai audience

- Mục đích: JWT sai audience.
- Request: GET /api/products; danh tính audience, thông tin xác thực đã ẩn.
- Mong đợi: 401 UNAUTHORIZED.
- Thực tế: HTTP 401, UNAUTHORIZED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "An authenticated identity is required",
    "details": null
  }
}
```

#### A05 — Tài khoản bị khóa

- Mục đích: Tài khoản bị khóa.
- Request: GET /api/products; danh tính locked, thông tin xác thực đã ẩn.
- Mong đợi: 403 ACCOUNT_LOCKED.
- Thực tế: HTTP 403, ACCOUNT_LOCKED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "ACCOUNT_LOCKED",
    "message": "The account is locked",
    "details": null
  }
}
```

#### A06 — Tài khoản không có trong User stub

- Mục đích: Tài khoản không có trong User stub.
- Request: GET /api/products; danh tính unknown, thông tin xác thực đã ẩn.
- Mong đợi: 401 UNAUTHORIZED.
- Thực tế: HTTP 401, UNAUTHORIZED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "An authenticated identity is required",
    "details": null
  }
}
```

#### A07 — STAFF không được tạo món

- Mục đích: STAFF không được tạo món.
- Request: POST /api/products; danh tính staff, thông tin xác thực đã ẩn.
- Mong đợi: 403 FORBIDDEN; không tạo món.
- Thực tế: HTTP 403, FORBIDDEN; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "sellingPrice": 35000,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "The actor is not allowed to perform this operation",
    "details": null
  }
}
```

#### A08 — STAFF không được PATCH thông tin

- Mục đích: STAFF không được PATCH thông tin.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính staff, thông tin xác thực đã ẩn.
- Mong đợi: 403 FORBIDDEN.
- Thực tế: HTTP 403, FORBIDDEN; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "sellingPrice": 1
}
```

Response (trích):

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "The actor is not allowed to perform this operation",
    "details": null
  }
}
```

#### A09 — STAFF không được PATCH trạng thái

- Mục đích: STAFF không được PATCH trạng thái.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a/status; danh tính staff, thông tin xác thực đã ẩn.
- Mong đợi: 403 FORBIDDEN.
- Thực tế: HTTP 403, FORBIDDEN; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "status": "UNAVAILABLE"
}
```

Response (trích):

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "The actor is not allowed to perform this operation",
    "details": null
  }
}
```


### Tạo món

Tạo sáu món có tiền tố riêng cho lượt chạy. Dữ liệu bao gồm đồ uống, bánh và ăn vặt, các tên đối chứng cho tìm kiếm, cùng một giá rất lớn để kiểm tra độ chính xác.

![Bằng chứng Swagger bổ sung cho nhóm Tạo món](images/05-create-vietnamese-product-201.png)

#### C01 — Tạo dữ liệu DRINK: [TEST] 20261129080730 Cà phê sữa đá

- Mục đích: Tạo dữ liệu DRINK: [TEST] 20261129080730 Cà phê sữa đá.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 201; dữ liệu đúng, trạng thái AVAILABLE.
- Thực tế: HTTP 201; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "sellingPrice": 35000,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đá",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 35000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:07:38.988Z"
  }
}
```

#### C02 — Tạo dữ liệu CAKE: [TEST] 20261129080730 Bánh kem 50% ngon

- Mục đích: Tạo dữ liệu CAKE: [TEST] 20261129080730 Bánh kem 50% ngon.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 201; dữ liệu đúng, trạng thái AVAILABLE.
- Thực tế: HTTP 201; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Bánh kem 50% ngon",
  "sellingPrice": 35000,
  "category": "CAKE",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "data": {
    "id": "e3605179-c721-47a4-bcd7-1b87a886919d",
    "name": "[TEST] 20261129080730 Bánh kem 50% ngon",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 35000,
    "category": "CAKE",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:39.290Z",
    "updatedAt": "2026-11-29T08:07:39.290Z"
  }
}
```

#### C03 — Tạo dữ liệu SNACK: [TEST] 20261129080730 Snack_đậu phộng

- Mục đích: Tạo dữ liệu SNACK: [TEST] 20261129080730 Snack_đậu phộng.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 201; dữ liệu đúng, trạng thái AVAILABLE.
- Thực tế: HTTP 201; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Snack_đậu phộng",
  "sellingPrice": 35000,
  "category": "SNACK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "data": {
    "id": "9b9c5e70-3f21-44b8-ae8f-e7a80004e6f8",
    "name": "[TEST] 20261129080730 Snack_đậu phộng",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 35000,
    "category": "SNACK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:39.522Z",
    "updatedAt": "2026-11-29T08:07:39.522Z"
  }
}
```

#### C04 — Tạo dữ liệu CAKE: [TEST] 20261129080730 Bánh kem 50X ngon

- Mục đích: Tạo dữ liệu CAKE: [TEST] 20261129080730 Bánh kem 50X ngon.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 201; dữ liệu đúng, trạng thái AVAILABLE.
- Thực tế: HTTP 201; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Bánh kem 50X ngon",
  "sellingPrice": 35000,
  "category": "CAKE",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "data": {
    "id": "d8bf67df-e7bf-4719-aa1b-83ed4fd40762",
    "name": "[TEST] 20261129080730 Bánh kem 50X ngon",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 35000,
    "category": "CAKE",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:39.745Z",
    "updatedAt": "2026-11-29T08:07:39.745Z"
  }
}
```

#### C05 — Tạo dữ liệu SNACK: [TEST] 20261129080730 SnackXđậu phộng

- Mục đích: Tạo dữ liệu SNACK: [TEST] 20261129080730 SnackXđậu phộng.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 201; dữ liệu đúng, trạng thái AVAILABLE.
- Thực tế: HTTP 201; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 SnackXđậu phộng",
  "sellingPrice": 35000,
  "category": "SNACK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "data": {
    "id": "3a9e8b77-5b75-4660-b7f4-fd3b4295b019",
    "name": "[TEST] 20261129080730 SnackXđậu phộng",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 35000,
    "category": "SNACK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:39.965Z",
    "updatedAt": "2026-11-29T08:07:39.965Z"
  }
}
```

#### C06 — Tạo dữ liệu DRINK: [TEST] 20261129080730 Giá lớn chính xác

- Mục đích: Tạo dữ liệu DRINK: [TEST] 20261129080730 Giá lớn chính xác.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 201; dữ liệu đúng, trạng thái AVAILABLE.
- Thực tế: HTTP 201; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Giá lớn chính xác",
  "sellingPrice": 9007199254740991,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "data": {
    "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
    "name": "[TEST] 20261129080730 Giá lớn chính xác",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 9007199254740991,
    "category": "DRINK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:40.189Z",
    "updatedAt": "2026-11-29T08:07:40.189Z"
  }
}
```


### Dữ liệu không hợp lệ

Giá phải là số nguyên dương trong giới hạn an toàn. Thiếu trường, sai danh mục, tên không hợp lệ hoặc trường lạ đều phải bị từ chối. Tên rỗng là dữ liệu âm cố ý; request này bị từ chối và không sinh bản ghi.

![Bằng chứng Swagger bổ sung cho nhóm Dữ liệu không hợp lệ](images/06-zero-price-validation-400.png)

#### V01 — Thiếu trường giá

- Mục đích: Thiếu trường giá.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR; không tạo món.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "sellingPrice must not be greater than 9007199254740991",
        "sellingPrice must not be less than 1",
        "sellingPrice must be an integer number"
      ]
    }
  }
}
```

#### V02 — Giá bằng 0

- Mục đích: Giá bằng 0.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR; không tạo món.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "sellingPrice": 0,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "sellingPrice must not be less than 1"
      ]
    }
  }
}
```

#### V03 — Giá thập phân

- Mục đích: Giá thập phân.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR; không tạo món.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "sellingPrice": 3.5,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "sellingPrice must be an integer number"
      ]
    }
  }
}
```

#### V04 — Danh mục không hợp lệ

- Mục đích: Danh mục không hợp lệ.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR; không tạo món.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "sellingPrice": 35000,
  "category": "FOOD",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "category must be one of the following values: DRINK, CAKE, SNACK"
      ]
    }
  }
}
```

#### V05 — Tên rỗng

- Mục đích: Tên rỗng.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR; không tạo món.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "",
  "sellingPrice": 35000,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "name must contain 1 to 150 Unicode characters"
      ]
    }
  }
}
```

#### V06 — Tên dài hơn 150 ký tự

- Mục đích: Tên dài hơn 150 ký tự.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR; không tạo món.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "sellingPrice": 35000,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "name must contain 1 to 150 Unicode characters"
      ]
    }
  }
}
```

#### V07 — Giá vượt số nguyên an toàn

- Mục đích: Giá vượt số nguyên an toàn.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR; không tạo món.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "sellingPrice": 9007199254740992,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "sellingPrice must not be greater than 9007199254740991"
      ]
    }
  }
}
```

#### V08 — Trường không được khai báo

- Mục đích: Trường không được khai báo.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR; không tạo món.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "sellingPrice": 35000,
  "category": "DRINK",
  "description": "Đậm đà, ít đường",
  "extra": true
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "property extra should not exist"
      ]
    }
  }
}
```


### Danh sách và tìm kiếm

Đối chiếu tập món trả về, tổng số và từng trang. Cặp 50%/50X và Snack_/SnackX giúp chứng minh % và _ không được hiểu thành ký tự đại diện. Dữ liệu mới đứng trước dữ liệu cũ.

![Bằng chứng Swagger bổ sung cho nhóm Danh sách và tìm kiếm](images/12-products-list-200.png)

#### L01 — Nhiều món, thứ tự mới nhất trước

- Mục đích: Nhiều món, thứ tự mới nhất trước.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+&limit=100; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 6 món; createdAt giảm dần, UUID giảm dần nếu cùng thời điểm.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
      "name": "[TEST] 20261129080730 Giá lớn chính xác",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 9007199254740991,
      "category": "DRINK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:40.189Z",
      "updatedAt": "2026-11-29T08:07:40.189Z"
    },
    {
      "id": "3a9e8b77-5b75-4660-b7f4-fd3b4295b019",
      "name": "[TEST] 20261129080730 SnackXđậu phộng",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "SNACK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.965Z",
      "updatedAt": "2026-11-29T08:07:39.965Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 100,
    "total": 6
  },
  "note": "Trích 2 món đầu; xem results.json để đọc đầy đủ dữ liệu đã lọc."
}
```

#### L02 — Tìm một phần, không phân biệt hoa/thường

- Mục đích: Tìm một phần, không phân biệt hoa/thường.
- Request: GET /api/products?search=%5Btest%5D+20261129080730+c%C3%80+PH%C3%8A; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: Chỉ đúng 1 món; không khớp món đối chứng.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
      "name": "[TEST] 20261129080730 Cà phê sữa đá",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "DRINK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:38.988Z",
      "updatedAt": "2026-11-29T08:07:38.988Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1
  }
}
```

#### L03 — Tìm ký tự thường %

- Mục đích: Tìm ký tự thường %.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+B%C3%A1nh+kem+50%25; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: Chỉ đúng 1 món; không khớp món đối chứng.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "e3605179-c721-47a4-bcd7-1b87a886919d",
      "name": "[TEST] 20261129080730 Bánh kem 50% ngon",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "CAKE",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.290Z",
      "updatedAt": "2026-11-29T08:07:39.290Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1
  }
}
```

#### L04 — Tìm ký tự thường _

- Mục đích: Tìm ký tự thường _.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+Snack_; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: Chỉ đúng 1 món; không khớp món đối chứng.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "9b9c5e70-3f21-44b8-ae8f-e7a80004e6f8",
      "name": "[TEST] 20261129080730 Snack_đậu phộng",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "SNACK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.522Z",
      "updatedAt": "2026-11-29T08:07:39.522Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1
  }
}
```

#### L05-DRINK — Lọc danh mục DRINK

- Mục đích: Lọc danh mục DRINK.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+&category=DRINK; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 2 món đúng danh mục.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
      "name": "[TEST] 20261129080730 Giá lớn chính xác",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 9007199254740991,
      "category": "DRINK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:40.189Z",
      "updatedAt": "2026-11-29T08:07:40.189Z"
    },
    {
      "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
      "name": "[TEST] 20261129080730 Cà phê sữa đá",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "DRINK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:38.988Z",
      "updatedAt": "2026-11-29T08:07:38.988Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 2
  }
}
```

#### L05-CAKE — Lọc danh mục CAKE

- Mục đích: Lọc danh mục CAKE.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+&category=CAKE; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 2 món đúng danh mục.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "d8bf67df-e7bf-4719-aa1b-83ed4fd40762",
      "name": "[TEST] 20261129080730 Bánh kem 50X ngon",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "CAKE",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.745Z",
      "updatedAt": "2026-11-29T08:07:39.745Z"
    },
    {
      "id": "e3605179-c721-47a4-bcd7-1b87a886919d",
      "name": "[TEST] 20261129080730 Bánh kem 50% ngon",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "CAKE",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.290Z",
      "updatedAt": "2026-11-29T08:07:39.290Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 2
  }
}
```

#### L05-SNACK — Lọc danh mục SNACK

- Mục đích: Lọc danh mục SNACK.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+&category=SNACK; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 2 món đúng danh mục.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "3a9e8b77-5b75-4660-b7f4-fd3b4295b019",
      "name": "[TEST] 20261129080730 SnackXđậu phộng",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "SNACK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.965Z",
      "updatedAt": "2026-11-29T08:07:39.965Z"
    },
    {
      "id": "9b9c5e70-3f21-44b8-ae8f-e7a80004e6f8",
      "name": "[TEST] 20261129080730 Snack_đậu phộng",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "SNACK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.522Z",
      "updatedAt": "2026-11-29T08:07:39.522Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 2
  }
}
```

#### L06 — Phân trang trang 1

- Mục đích: Phân trang trang 1.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+&page=1&limit=2; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 2 món đầu; total 6, page 1, limit 2.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
      "name": "[TEST] 20261129080730 Giá lớn chính xác",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 9007199254740991,
      "category": "DRINK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:40.189Z",
      "updatedAt": "2026-11-29T08:07:40.189Z"
    },
    {
      "id": "3a9e8b77-5b75-4660-b7f4-fd3b4295b019",
      "name": "[TEST] 20261129080730 SnackXđậu phộng",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "SNACK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.965Z",
      "updatedAt": "2026-11-29T08:07:39.965Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 2,
    "total": 6
  }
}
```

#### L07 — Phân trang trang 2

- Mục đích: Phân trang trang 2.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+&page=2&limit=2; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 2 món tiếp theo; không lặp trang 1.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "d8bf67df-e7bf-4719-aa1b-83ed4fd40762",
      "name": "[TEST] 20261129080730 Bánh kem 50X ngon",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "CAKE",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.745Z",
      "updatedAt": "2026-11-29T08:07:39.745Z"
    },
    {
      "id": "9b9c5e70-3f21-44b8-ae8f-e7a80004e6f8",
      "name": "[TEST] 20261129080730 Snack_đậu phộng",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "SNACK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.522Z",
      "updatedAt": "2026-11-29T08:07:39.522Z"
    }
  ],
  "meta": {
    "page": 2,
    "limit": 2,
    "total": 6
  }
}
```

#### L08 — Từ chối limit lớn hơn 100

- Mục đích: Từ chối limit lớn hơn 100.
- Request: GET /api/products?limit=101; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "limit must not be greater than 100"
      ]
    }
  }
}
```

#### L09 — Lọc món ngừng bán

- Mục đích: Lọc món ngừng bán.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+&status=UNAVAILABLE; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: Đúng 1 món UNAVAILABLE.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
      "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
      "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá",
      "sellingPrice": 42000,
      "category": "DRINK",
      "imageUrl": null,
      "status": "UNAVAILABLE",
      "createdAt": "2026-11-29T08:07:38.988Z",
      "updatedAt": "2026-11-29T08:07:42.355Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1
  }
}
```

#### L10 — Lọc món đang bán

- Mục đích: Lọc món đang bán.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+&status=AVAILABLE; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 5 món AVAILABLE.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
      "name": "[TEST] 20261129080730 Giá lớn chính xác",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 9007199254740991,
      "category": "DRINK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:40.189Z",
      "updatedAt": "2026-11-29T08:07:40.189Z"
    },
    {
      "id": "3a9e8b77-5b75-4660-b7f4-fd3b4295b019",
      "name": "[TEST] 20261129080730 SnackXđậu phộng",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "SNACK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.965Z",
      "updatedAt": "2026-11-29T08:07:39.965Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 5
  },
  "note": "Trích 2 món đầu; xem results.json để đọc đầy đủ dữ liệu đã lọc."
}
```

#### L11 — Không truyền status vẫn gồm cả hai trạng thái

- Mục đích: Không truyền status vẫn gồm cả hai trạng thái.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 6 món, có AVAILABLE và UNAVAILABLE.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
      "name": "[TEST] 20261129080730 Giá lớn chính xác",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 9007199254740991,
      "category": "DRINK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:40.189Z",
      "updatedAt": "2026-11-29T08:07:40.189Z"
    },
    {
      "id": "3a9e8b77-5b75-4660-b7f4-fd3b4295b019",
      "name": "[TEST] 20261129080730 SnackXđậu phộng",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "SNACK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.965Z",
      "updatedAt": "2026-11-29T08:07:39.965Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 6
  },
  "note": "Trích 2 món đầu; xem results.json để đọc đầy đủ dữ liệu đã lọc."
}
```


### Chi tiết

Quản lý và nhân viên đều đọc được chi tiết. Mã món đúng định dạng nhưng không có dữ liệu phải nhận 404 PRODUCT_NOT_FOUND; mã sai định dạng nhận 400.

![Bằng chứng Swagger bổ sung cho nhóm Chi tiết](images/07-product-detail-200.png)

![Bằng chứng Swagger bổ sung cho nhóm Chi tiết](images/08-product-not-found-404.png)

#### D01-manager — manager đọc được món đã lưu, tiếng Việt và giá số

- Mục đích: manager đọc được món đã lưu, tiếng Việt và giá số.
- Request: GET /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 200; tên/mô tả tiếng Việt, giá là số nguyên đúng.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đá",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 35000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:07:38.988Z"
  }
}
```

#### D01-staff — staff đọc được món đã lưu, tiếng Việt và giá số

- Mục đích: staff đọc được món đã lưu, tiếng Việt và giá số.
- Request: GET /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính staff, thông tin xác thực đã ẩn.
- Mong đợi: 200; tên/mô tả tiếng Việt, giá là số nguyên đúng.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đá",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 35000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:07:38.988Z"
  }
}
```

#### D02 — Món không tồn tại

- Mục đích: Món không tồn tại.
- Request: GET /api/products/04fea2f2-7cd2-4877-ad1c-897ab7d3833c; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 404 PRODUCT_NOT_FOUND.
- Thực tế: HTTP 404, PRODUCT_NOT_FOUND; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "PRODUCT_NOT_FOUND",
    "message": "Product was not found",
    "details": null
  }
}
```

#### D03 — UUID không hợp lệ

- Mục đích: UUID không hợp lệ.
- Request: GET /api/products/invalid-uuid; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "id must be a UUID"
      ]
    }
  }
}
```


### Cập nhật

Sửa tên, giá và mô tả rồi đọc lại qua API. Ngày tạo được giữ nguyên, ngày cập nhật tăng. Các PATCH bị từ chối không làm thay đổi dữ liệu. Trạng thái bán phải đi qua API riêng.

![Bằng chứng Swagger bổ sung cho nhóm Cập nhật](images/09-update-product-200.png)

#### P01 — Sửa tên, giá và mô tả

- Mục đích: Sửa tên, giá và mô tả.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 200; đúng dữ liệu mới; createdAt giữ nguyên, updatedAt tăng.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
  "sellingPrice": 42000,
  "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá"
}
```

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá",
    "sellingPrice": 42000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:07:41.786Z"
  }
}
```

#### P02 — Body PATCH rỗng

- Mục đích: Body PATCH rỗng.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Provide at least one product information or price field",
    "details": null
  }
}
```

#### P03 — PATCH trường lạ

- Mục đích: PATCH trường lạ.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "unknown": "x"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "property unknown should not exist"
      ]
    }
  }
}
```

#### P04 — Không đổi status qua API thông tin

- Mục đích: Không đổi status qua API thông tin.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "status": "UNAVAILABLE"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "property status should not exist"
      ]
    }
  }
}
```

#### P05 — Đọc lại từ DB; request bị từ chối không làm thay đổi món

- Mục đích: Đọc lại từ DB; request bị từ chối không làm thay đổi món.
- Request: GET /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: Dữ liệu vẫn đúng như lần sửa hợp lệ.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá",
    "sellingPrice": 42000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:07:41.786Z"
  }
}
```


### Dữ liệu thật

Tên và mô tả có dấu được lưu rồi đọc lại đúng. Giá PostgreSQL BIGINT được trả về dưới dạng số JSON, gồm cả 9007199254740991. Thời gian được so với đồng hồ lúc test (sai lệch tối đa 60 giây khi tạo), không thực hiện đo hiệu năng.

![Bằng chứng Swagger bổ sung cho nhóm Dữ liệu thật](images/07-product-detail-200.png)

#### D04 — BIGINT lớn nhất được đọc lại thành số chính xác

- Mục đích: BIGINT lớn nhất được đọc lại thành số chính xác.
- Request: GET /api/products/c292510a-b0ab-4a19-83b0-6bb30c57ab6e; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: sellingPrice là number 9007199254740991.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
    "name": "[TEST] 20261129080730 Giá lớn chính xác",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 9007199254740991,
    "category": "DRINK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:40.189Z",
    "updatedAt": "2026-11-29T08:07:40.189Z"
  }
}
```

#### L12 — Tổng số món sau các request không hợp lệ

- Mục đích: Tổng số món sau các request không hợp lệ.
- Request: GET /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: Tổng ban đầu + đúng 6 món; mặc định page 1 limit 20.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
      "name": "[TEST] 20261129080730 Giá lớn chính xác",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 9007199254740991,
      "category": "DRINK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:40.189Z",
      "updatedAt": "2026-11-29T08:07:40.189Z"
    },
    {
      "id": "3a9e8b77-5b75-4660-b7f4-fd3b4295b019",
      "name": "[TEST] 20261129080730 SnackXđậu phộng",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "SNACK",
      "imageUrl": null,
      "status": "AVAILABLE",
      "createdAt": "2026-11-29T08:07:39.965Z",
      "updatedAt": "2026-11-29T08:07:39.965Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 6
  },
  "note": "Trích 2 món đầu; xem results.json để đọc đầy đủ dữ liệu đã lọc."
}
```


### Trạng thái bán

Món được ngừng bán rồi mở lại thành công. Trạng thái ngoài AVAILABLE/UNAVAILABLE bị từ chối. Sau cùng, bước dọn dữ liệu luôn đưa các món test về UNAVAILABLE.

![Bằng chứng Swagger bổ sung cho nhóm Trạng thái bán](images/10-disable-product-200.png)

#### S01 — Ngừng bán

- Mục đích: Ngừng bán.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a/status; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 200; status UNAVAILABLE.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "status": "UNAVAILABLE"
}
```

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá",
    "sellingPrice": 42000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "UNAVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:07:42.355Z"
  }
}
```

#### S02 — Mở bán lại

- Mục đích: Mở bán lại.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a/status; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 200; status AVAILABLE.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "status": "AVAILABLE"
}
```

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá",
    "sellingPrice": 42000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:07:42.968Z"
  }
}
```

#### S03 — Trạng thái không hợp lệ

- Mục đích: Trạng thái không hợp lệ.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a/status; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "status": "HIDDEN"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "status must be one of the following values: AVAILABLE, UNAVAILABLE"
      ]
    }
  }
}
```


### API nội bộ

Giả lập bên gọi Order bằng hai header xác thực. Món ngừng bán vẫn trả 200 để Order biết trạng thái hiện tại. Thiếu/sai token hoặc caller không phải order đều bị từ chối.

![Bằng chứng Swagger bổ sung cho nhóm API nội bộ](images/11-internal-unavailable-200.png)

#### I01 — Order đọc món UNAVAILABLE bằng token đúng

- Mục đích: Order đọc món UNAVAILABLE bằng token đúng.
- Request: GET /internal/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính internal, thông tin xác thực đã ẩn.
- Mong đợi: 200; chỉ id/name/sellingPrice/status; giá hiện tại 42000.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "sellingPrice": 42000,
    "status": "UNAVAILABLE"
  }
}
```

#### I02 — Thiếu xác thực nội bộ

- Mục đích: Thiếu xác thực nội bộ.
- Request: GET /internal/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính internal-missing, thông tin xác thực đã ẩn.
- Mong đợi: 401 UNAUTHORIZED.
- Thực tế: HTTP 401, UNAUTHORIZED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "An authenticated identity is required",
    "details": null
  }
}
```

#### I03 — Sai token nội bộ

- Mục đích: Sai token nội bộ.
- Request: GET /internal/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính internal-wrong, thông tin xác thực đã ẩn.
- Mong đợi: 401 UNAUTHORIZED.
- Thực tế: HTTP 401, UNAUTHORIZED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "An authenticated identity is required",
    "details": null
  }
}
```

#### I04 — Caller khác order

- Mục đích: Caller khác order.
- Request: GET /internal/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính internal-caller, thông tin xác thực đã ẩn.
- Mong đợi: 403 FORBIDDEN.
- Thực tế: HTTP 403, FORBIDDEN; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "The actor is not allowed to perform this operation",
    "details": null
  }
}
```

#### I05 — Order đọc món AVAILABLE

- Mục đích: Order đọc món AVAILABLE.
- Request: GET /internal/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính internal, thông tin xác thực đã ẩn.
- Mong đợi: 200; status AVAILABLE.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "sellingPrice": 42000,
    "status": "AVAILABLE"
  }
}
```


### Bằng chứng Swagger

Thực thi trực tiếp bằng nút Try it out/Execute trên Swagger UI của app kết nối Neon. Playwright gắn thông tin xác thực ở tầng gửi HTTP nên token không xuất hiện trong ô nhập, lệnh curl hoặc ảnh. Đây là lần gọi API bổ sung, có tạo thêm đúng một món để chụp 201.

#### E01 — Swagger: sức khỏe

- Mục đích: Swagger: sức khỏe.
- Request: GET /health; danh tính none, thông tin xác thực đã ẩn.
- Mong đợi: 200; response đúng schema OpenAPI.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "status": "ok",
    "service": "menu-service"
  }
}
```

![Swagger: sức khỏe](images/01-health-200.png)

#### E02 — Swagger: thiếu JWT

- Mục đích: Swagger: thiếu JWT.
- Request: GET /api/products; danh tính none, thông tin xác thực đã ẩn.
- Mong đợi: 401 UNAUTHORIZED.
- Thực tế: HTTP 401, UNAUTHORIZED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "An authenticated identity is required",
    "details": null
  }
}
```

![Swagger: thiếu JWT](images/02-missing-token-401.png)

#### E03 — Swagger: tài khoản khóa

- Mục đích: Swagger: tài khoản khóa.
- Request: GET /api/products; danh tính locked, thông tin xác thực đã ẩn.
- Mong đợi: 403 ACCOUNT_LOCKED.
- Thực tế: HTTP 403, ACCOUNT_LOCKED; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "ACCOUNT_LOCKED",
    "message": "The account is locked",
    "details": null
  }
}
```

![Swagger: tài khoản khóa](images/03-locked-account-403.png)

#### E04 — Swagger: STAFF tạo món bị từ chối

- Mục đích: Swagger: STAFF tạo món bị từ chối.
- Request: POST /api/products; danh tính staff, thông tin xác thực đã ẩn.
- Mong đợi: 403 FORBIDDEN.
- Thực tế: HTTP 403, FORBIDDEN; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "sellingPrice": 35000,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "The actor is not allowed to perform this operation",
    "details": null
  }
}
```

![Swagger: STAFF tạo món bị từ chối](images/04-staff-create-forbidden-403.png)

#### E05 — Swagger: tạo món có tiếng Việt

- Mục đích: Swagger: tạo món có tiếng Việt.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 201; response đúng schema OpenAPI.
- Thực tế: HTTP 201; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Bằng chứng Swagger",
  "sellingPrice": 35000,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "data": {
    "id": "6fbb1f99-595b-46db-89a7-e01267f2d9f6",
    "name": "[TEST] 20261129080730 Bằng chứng Swagger",
    "description": "Đậm đà, ít đường",
    "sellingPrice": 35000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "AVAILABLE",
    "createdAt": "2026-11-29T08:18:23.852Z",
    "updatedAt": "2026-11-29T08:18:23.852Z"
  }
}
```

![Swagger: tạo món có tiếng Việt](images/05-create-vietnamese-product-201.png)

#### E06 — Swagger: giá 0 bị từ chối

- Mục đích: Swagger: giá 0 bị từ chối.
- Request: POST /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 400 VALIDATION_ERROR.
- Thực tế: HTTP 400, VALIDATION_ERROR; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "name": "[TEST] 20261129080730 Cà phê sữa đá",
  "sellingPrice": 0,
  "category": "DRINK",
  "description": "Đậm đà, ít đường"
}
```

Response (trích):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": {
      "messages": [
        "sellingPrice must not be less than 1"
      ]
    }
  }
}
```

![Swagger: giá 0 bị từ chối](images/06-zero-price-validation-400.png)

#### E07 — Swagger: đọc món thật trên Neon

- Mục đích: Swagger: đọc món thật trên Neon.
- Request: GET /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 200; response đúng schema OpenAPI.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá",
    "sellingPrice": 42000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "UNAVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:07:43.523Z"
  }
}
```

![Swagger: đọc món thật trên Neon](images/07-product-detail-200.png)

#### E08 — Swagger: món không tồn tại

- Mục đích: Swagger: món không tồn tại.
- Request: GET /api/products/fe068211-6e19-4ea4-9ad3-448e2850377a; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 404 PRODUCT_NOT_FOUND.
- Thực tế: HTTP 404, PRODUCT_NOT_FOUND; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "error": {
    "code": "PRODUCT_NOT_FOUND",
    "message": "Product was not found",
    "details": null
  }
}
```

![Swagger: món không tồn tại](images/08-product-not-found-404.png)

#### E09 — Swagger: sửa mô tả món test

- Mục đích: Swagger: sửa mô tả món test.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 200; response đúng schema OpenAPI.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá; bằng chứng Swagger"
}
```

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá; bằng chứng Swagger",
    "sellingPrice": 42000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "UNAVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:18:28.717Z"
  }
}
```

![Swagger: sửa mô tả món test](images/09-update-product-200.png)

#### E10 — Swagger: ngừng bán món test

- Mục đích: Swagger: ngừng bán món test.
- Request: PATCH /api/products/b53da9b6-0615-4d18-b20f-75ad03c8062a/status; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 200; response đúng schema OpenAPI.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Request body:

```json
{
  "status": "UNAVAILABLE"
}
```

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "description": "Tiếng Việt: ă â đ ê ô ơ ư; ít đá; bằng chứng Swagger",
    "sellingPrice": 42000,
    "category": "DRINK",
    "imageUrl": null,
    "status": "UNAVAILABLE",
    "createdAt": "2026-11-29T08:07:38.988Z",
    "updatedAt": "2026-11-29T08:18:28.717Z"
  }
}
```

![Swagger: ngừng bán món test](images/10-disable-product-200.png)

#### E11 — Swagger: Order đọc món đã ngừng bán

- Mục đích: Swagger: Order đọc món đã ngừng bán.
- Request: GET /internal/products/b53da9b6-0615-4d18-b20f-75ad03c8062a; danh tính internal, thông tin xác thực đã ẩn.
- Mong đợi: 200; response đúng schema OpenAPI.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": {
    "id": "b53da9b6-0615-4d18-b20f-75ad03c8062a",
    "name": "[TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa)",
    "sellingPrice": 42000,
    "status": "UNAVAILABLE"
  }
}
```

![Swagger: Order đọc món đã ngừng bán](images/11-internal-unavailable-200.png)

#### E12 — Kiểm tra tổng món sau lượt chụp ảnh

- Mục đích: Kiểm tra tổng món sau lượt chụp ảnh.
- Request: GET /api/products; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: Tổng trước bằng chứng + 1 món; không có bản ghi do request bị từ chối.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "6fbb1f99-595b-46db-89a7-e01267f2d9f6",
      "name": "[TEST] 20261129080730 Bằng chứng Swagger",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "DRINK",
      "imageUrl": null,
      "status": "UNAVAILABLE",
      "createdAt": "2026-11-29T08:18:23.852Z",
      "updatedAt": "2026-11-29T08:19:00.163Z"
    },
    {
      "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
      "name": "[TEST] 20261129080730 Giá lớn chính xác",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 9007199254740991,
      "category": "DRINK",
      "imageUrl": null,
      "status": "UNAVAILABLE",
      "createdAt": "2026-11-29T08:07:40.189Z",
      "updatedAt": "2026-11-29T08:07:45.799Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 7
  },
  "note": "Trích 2 món đầu; xem results.json để đọc đầy đủ dữ liệu đã lọc."
}
```

#### E13 — Swagger: danh sách món test đã ngừng bán

- Mục đích: Swagger: danh sách món test đã ngừng bán.
- Request: GET /api/products?search=%5BTEST%5D+20261129080730+&status=UNAVAILABLE&limit=100; danh tính manager, thông tin xác thực đã ẩn.
- Mong đợi: 200; response đúng schema OpenAPI.
- Thực tế: HTTP 200; response đúng các ràng buộc schema đã đối chiếu.
- Kết quả: **PASS**.

Response (trích):

```json
{
  "data": [
    {
      "id": "6fbb1f99-595b-46db-89a7-e01267f2d9f6",
      "name": "[TEST] 20261129080730 Bằng chứng Swagger",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 35000,
      "category": "DRINK",
      "imageUrl": null,
      "status": "UNAVAILABLE",
      "createdAt": "2026-11-29T08:18:23.852Z",
      "updatedAt": "2026-11-29T08:19:00.163Z"
    },
    {
      "id": "c292510a-b0ab-4a19-83b0-6bb30c57ab6e",
      "name": "[TEST] 20261129080730 Giá lớn chính xác",
      "description": "Đậm đà, ít đường",
      "sellingPrice": 9007199254740991,
      "category": "DRINK",
      "imageUrl": null,
      "status": "UNAVAILABLE",
      "createdAt": "2026-11-29T08:07:40.189Z",
      "updatedAt": "2026-11-29T08:07:45.799Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 100,
    "total": 7
  },
  "note": "Trích 2 món đầu; xem results.json để đọc đầy đủ dữ liệu đã lọc."
}
```

![Swagger: danh sách món test đã ngừng bán](images/12-products-list-200.png)

## Đối chiếu hợp đồng OpenAPI

Nguồn: [menu.openapi.yaml](../reference/docs/api-doc/openapi/menu.openapi.yaml); SHA-256 e8c8026a7972ef9cf06960685f8031050802a400c23d538ec42981535f372519. Đã so khớp hash với bản canonical trong infrastructure trước khi test.

- Mỗi phản hồi API được đối chiếu schema ứng với endpoint, method và mã HTTP trong file chính thức: required, kiểu object/array/string/integer, UUID, thời gian, enum, giới hạn giá/độ dài, nullable và additionalProperties. Error details giữ quyền chứa object tự do đúng contract.
- Kiểm tra {data} cho đối tượng, {data,meta} cho danh sách, {error:{code,message,details}} cho lỗi. Giá phải là số nguyên an toàn JSON; API nội bộ chỉ có bốn trường đã công bố.
- Validator trong script chỉ hỗ trợ các keyword đang được menu.openapi.yaml dùng, không phải bộ chứng nhận OpenAPI tổng quát. Kiểm tra response runtime và các request âm trong báo cáo không chứng minh mọi tổ hợp request đều đúng.
- /docs-json có 7 operations: health và đúng sáu API sản phẩm. Schema PATCH thông tin có minProperties=1, additionalProperties=false. Health đối chiếu riêng theo AGENTS.md vì không nằm trong menu.openapi.yaml.

## Lỗi hoặc điểm cần lưu ý

- **Lỗi chức năng: chưa phát hiện** trong các kịch bản đã chạy.
- **Thấp — dữ liệu test còn trong DB:** không có API xóa. Các món đã ngừng bán nhưng vẫn xuất hiện khi danh sách không lọc status. Đề xuất người phụ trách kiểm tra ID dưới đây rồi tự dọn theo quy trình nhóm.
- **Thấp — trình duyệt kiểm thử:** cache mặc định của Playwright khác nhau theo sandbox. Script dùng .cache/playwright để có thể chạy lại; đây là vấn đề công cụ, không phải lỗi API.
- **Lỗi công cụ đã xử lý:** 4 lần thử được ghi riêng trong results.json/toolingAttempts, gồm chờ nút Swagger, nhận diện phần response và tên Docker DNS. Một lần chờ Promise trước đó kết thúc script trước khi có kết quả; không tạo dữ liệu mới. Các lần này không được tính là lỗi nghiệp vụ hoặc PASS của API. Có thêm một lượt kiểm tra repository ban đầu chọn nhầm runtime Node 27 qua npx và lint phát hiện lỗi regex trong script; đã chuyển sang Node 24.21.0 trực tiếp, sửa script và chạy lại các check thành công.
- **Cần rà soát riêng — dependency:** npm audit báo 20 cảnh báo (20 moderate, 0 high, 0 critical). Chưa kiểm chứng khả năng khai thác hoặc nguồn phát sinh trong nhiệm vụ này; không tự nâng phiên bản hay chạy audit fix. Xem checks.json để biết tên package được báo. Đây không phải số lỗi chức năng của lượt test.

## Các món [TEST] cần dọn thủ công

Trạng thái sau khi dọn bằng API được đọc lại thành công. Giữ ID bên dưới để tránh nhầm món của người dùng khác.

| ID | Tên khi kết thúc | Trạng thái đọc lại | Xác nhận |
|---|---|---|---|
| b53da9b6-0615-4d18-b20f-75ad03c8062a | [TEST] 20261129080730 Cà phê sữa đậm đà (đã sửa) | UNAVAILABLE | PASS |
| e3605179-c721-47a4-bcd7-1b87a886919d | [TEST] 20261129080730 Bánh kem 50% ngon | UNAVAILABLE | PASS |
| 9b9c5e70-3f21-44b8-ae8f-e7a80004e6f8 | [TEST] 20261129080730 Snack_đậu phộng | UNAVAILABLE | PASS |
| d8bf67df-e7bf-4719-aa1b-83ed4fd40762 | [TEST] 20261129080730 Bánh kem 50X ngon | UNAVAILABLE | PASS |
| 3a9e8b77-5b75-4660-b7f4-fd3b4295b019 | [TEST] 20261129080730 SnackXđậu phộng | UNAVAILABLE | PASS |
| c292510a-b0ab-4a19-83b0-6bb30c57ab6e | [TEST] 20261129080730 Giá lớn chính xác | UNAVAILABLE | PASS |
| 6fbb1f99-595b-46db-89a7-e01267f2d9f6 | [TEST] 20261129080730 Bằng chứng Swagger | UNAVAILABLE | PASS |

## Các kiểm tra repository đã chạy

Đã cài devDependency bằng npm 11.19.0 theo lockfile. Các kiểm tra sau chạy với DB tắt, tách khỏi lượt kiểm thử Neon; chúng không được tính vào số kịch bản chức năng ở trên.

| Lệnh | Kết quả |
|---|---|
| npm run build | PASS (exit 0) |
| npm run lint | PASS (exit 0) |
| npm run format:check | PASS (exit 0) |
| npm run test | PASS (exit 0) |

Test Suites: 16 passed, 16 total
Tests:       436 passed, 436 total

## Chưa kiểm chứng

- **User-service thật:** chưa gọi dịch vụ User, chưa đăng nhập bằng tài khoản thật, chưa kiểm thử timeout/mất kết nối User trên mạng thực tế. Các trạng thái/quyền trong lượt này do stub cung cấp; chữ ký và JWT guard của menu-service chạy thật.
- **Order-service thật:** chỉ giả lập caller order; chưa tạo đơn, chưa kiểm tra món UNAVAILABLE bị từ chối trong Order và chưa kiểm chứng snapshot giá lịch sử của Order/Invoice.
- **Đồng thời/concurrency:** request chạy tuần tự, chưa kiểm tra hai người sửa cùng món hoặc cập nhật đồng thời giữa các service.
- Chưa kiểm tra cấu trúc/index/constraint trực tiếp trên Neon bằng SQL, rollback/đứt kết nối lúc ghi, failover, khởi động lại giữa request hoặc tải lớn. API round-trip xác nhận đường lưu/đọc hoạt động trong lượt chạy, không thay thế các kiểm tra này.
- Chưa kiểm thử Nginx/Gateway, Docker Compose, frontend hoặc quyền truy cập mạng của API nội bộ khi triển khai. Không thay đổi hạ tầng.
- Không xác nhận mật khẩu Neon đã được đổi. Thông tin kết nối từng được dán vào chat đã không được chép vào file/ảnh/Git; người sở hữu cần xử lý riêng việc thay thông tin xác thực.

## Chạy lại

Lượt mới sẽ tạo thêm dữ liệu thật. Người chạy cần bảo đảm DATABASE_URL thuộc Neon project của menu-service và bảng products đã có. Không chạy song song với người khác nếu muốn đối chiếu chính xác số món.

```powershell
# DATABASE_URL được đặt riêng trong môi trường hoặc .env.test.local; không dán vào lệnh.
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.cache/playwright'
npm ci
node node_modules/playwright/cli.js install chromium
npm run build
node scripts/menu-live-test.mjs
# Chỉ khi API đã xong mà còn thiếu ảnh Swagger:
node scripts/menu-live-test.mjs --evidence-only
# Dùng npm 11.19.0 khi thực thi lệnh kiểm tra:
node scripts/menu-live-checks.mjs .cache/npm-toolchain/node_modules/npm/bin/npm-cli.js
node scripts/menu-live-report.mjs
```

Script dừng tại kịch bản lỗi đầu tiên và vẫn cố ngừng bán các món của lượt chạy trong finally. Nếu tiến trình bị tắt cưỡng bức hoặc DB mất kết nối, cần đối chiếu tiền tố và ID thủ công. Không tự chạy lại một POST bị mất phản hồi. --evidence-only chỉ dùng ngay sau lượt cùng code: bỏ qua kịch bản bằng chứng đã PASS, tạo một món cho ảnh 201 nếu còn thiếu bước đó. Ví dụ kiểm tra repository trên dùng npm CLI 11.19.0 đã có trong .cache/npm-toolchain; nếu máy chưa có, cài npm 11.19.0 trong cache hoặc truyền đường dẫn CLI đã cài của phiên bản này. Trình chạy kiểm tra tự xác minh phiên bản npm.

Dữ liệu máy đọc: [results.json](results.json), [checks.json](checks.json). Ảnh lưu trong [images](images/).
