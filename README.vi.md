<div align="center">

# behance-mcp

**Cho trợ lý AI của bạn đôi mắt nhìn vào Behance.**

Máy chủ [Model Context Protocol](https://modelcontextprotocol.io/) do cộng đồng xây dựng, biến các dự án và hồ sơ công khai trên [Behance](https://www.behance.net/) thành dữ liệu có cấu trúc.
Chỉ đọc · không cần API key · không đăng nhập · lịch sự theo thiết kế.

[![CI](https://github.com/datnpq/behance-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/datnpq/behance-mcp/actions/workflows/ci.yml)
[![GitHub stars](https://img.shields.io/github/stars/datnpq/behance-mcp?style=flat&logo=github)](https://github.com/datnpq/behance-mcp/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](package.json)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[English](README.md) · [Bắt đầu nhanh](#bắt-đầu-nhanh) · [Công cụ](#công-cụ) · [Lộ trình](#lộ-trình) · [Cùng xây dựng](#cùng-xây-dựng) · [Kiến trúc](docs/ARCHITECTURE.md)

</div>

> [!NOTE]
> **Không chính thức.** Không liên kết với Adobe hay Behance.

> [!IMPORTANT]
> **Cần biết trước khi cài.** Behance được ghi nhận là từ chối request tự động thông thường, nên backend mặc định nhiều khả năng trả `BLOCKED`. Trên thực tế, trang đến được server này là nhờ **trình duyệt trên máy bạn**: hoặc backend `browser` (thử nghiệm), hoặc trang bạn tự lưu. Xem [Khi Behance từ chối](#khi-behance-từ-chối).
>
> Vậy MCP để làm gì? **MCP là cách trợ lý gọi công cụ; trình duyệt chỉ là cách lấy trang về.** Phần việc của server này là mọi thứ sau khi có trang: biến trang Behance thành JSON có cấu trúc, đã kiểm tra, với nhịp độ lịch sự. Nếu trợ lý của bạn đã có sẵn công cụ trình duyệt và bạn chỉ cần xem nhanh một trang, có thể bạn không cần dự án này. Nếu bạn cần cùng một bộ trường dữ liệu sạch mỗi lần, đây là thứ dành cho bạn.

## Vì sao có dự án này

Designer để những tác phẩm tốt nhất trên Behance, nhưng Behance không còn API công khai cho nhà phát triển mới và cũng không có MCP chính thức. Trợ lý AI chỉ còn cách đoán từ một đường link.

`behance-mcp` là câu trả lời của cộng đồng: một máy chủ nhỏ, có test đầy đủ, nói thẳng về giới hạn của mình, ai cũng đọc, chạy và mở rộng được.

- **Dữ liệu có cấu trúc.** Đọc phần dữ liệu Behance nhúng sẵn trong trang, trả JSON ổn định được kiểm bằng zod, không dựa vào CSS selector dễ vỡ.
- **Lịch sự mặc định.** Mỗi lần một request, cách nhau 2 giây, có cache, kiểm tra `robots.txt` trước mỗi request.
- **Không mánh khoé.** Không giải challenge, không giả vân tay trình duyệt, không tự tạo token, không đăng nhập. Bị từ chối thì báo `BLOCKED` rõ ràng kèm hai lối đi đàng hoàng.
- **Sinh ra để được mở rộng.** Parser thuần, transport thay được, 58 test, và tool `inspect_page_state` làm riêng cho người đóng góp khảo sát loại trang mới.

## Công cụ

| Tool | Kết quả | Mạng |
|------|---------|------|
| `get_project` | Tiêu đề, tác giả, mô tả, lĩnh vực, tag, công cụ, số liệu, ảnh bìa, màu, giấy phép và các module nội dung (URL ảnh, văn bản, embed) | 1 request |
| `get_profile` | Tên, nghề nghiệp, công ty, địa điểm, website, số liệu, avatar, trạng thái nhận việc | 1 request |
| `parse_page` | Dữ liệu tương tự, từ HTML bạn đã có sẵn (dán vào hoặc file đã lưu) | không |
| `inspect_page_state` | *Cấu trúc* dữ liệu nhúng trong trang (tên khoá và kiểu, không có giá trị). Dùng để sửa parser và khảo sát loại trang mới | 0–1 request |
| `resolve_url` | Link Behance trỏ tới đâu, id hoặc username, URL chuẩn | không |

Kèm một prompt `study_project`: phân tích một dự án như tài liệu tham khảo thiết kế, có ghi công tác giả.

**Chưa có:** tìm kiếm, việc làm, moodboard, danh sách dự án của một hồ sơ. Chúng nằm trong [lộ trình](#lộ-trình), đang chờ người nhận.

## Bắt đầu nhanh

Cần Node.js 20 trở lên. Gói chưa có trên npm, nên chạy từ mã nguồn:

```bash
git clone https://github.com/datnpq/behance-mcp.git
cd behance-mcp
npm install
npm run build
npm run smoke   # kiểm tra offline
```

Sau đó chọn cách đưa trang vào: đặt `BEHANCE_MCP_HTML_DIR` trỏ tới thư mục chứa trang đã lưu, hoặc `BEHANCE_MCP_BACKEND=browser` (cần `npm install playwright-core`). Không chọn cách nào thì nhiều khả năng gặp `BLOCKED`. Chi tiết ở [Khi Behance từ chối](#khi-behance-từ-chối).

Claude Code:

```bash
claude mcp add --transport stdio behance -- node /duong/dan/tuyet/doi/behance-mcp/dist/index.js
```

Claude Desktop và client khác: thêm vào cấu hình MCP

```json
{
  "mcpServers": {
    "behance": { "command": "node", "args": ["/duong/dan/tuyet/doi/behance-mcp/dist/index.js"] }
  }
}
```

Các biến môi trường cấu hình và bảng mã lỗi nằm trong [README tiếng Anh](README.md#configuration).

## Tình trạng dự án

Còn mới, và nói thẳng.

- Parser, xử lý URL, giới hạn tốc độ, robots.txt và tầng MCP có 58 test tự động (5 trong số đó là test tuỳ chọn cho backend trình duyệt). CI chạy trên Linux và Windows.
- Fixture test là **dữ liệu tổng hợp** (viết tay theo cấu trúc trang mà các dự án mã nguồn mở khác đã mô tả).
- **Chưa được thử với Behance thật.** Trong quá trình xây dựng v0.1 không có request nào gửi tới Behance.
- Behance được ghi nhận là từ chối phần lớn client không phải trình duyệt, nên với backend mặc định bạn nhiều khả năng sẽ gặp lỗi `BLOCKED`.

## Khi Behance từ chối

Máy chủ này **không tìm cách lách**. Khi bị từ chối, tool trả lỗi `BLOCKED` và nói rõ. Hai cách xử lý đàng hoàng:

1. **Tự mang trang tới.** Mở dự án trong trình duyệt, lưu trang (`Ctrl+S`, "Webpage, HTML only") vào một thư mục, chạy server với `BEHANCE_MCP_HTML_DIR` trỏ tới thư mục đó, rồi bảo trợ lý dùng `parse_page` với tên file.
2. **Dùng backend trình duyệt** (thử nghiệm). `npm install playwright-core`, đặt `BEHANCE_MCP_BACKEND=browser`. Trang được mở bằng Chrome/Edge thật trên máy bạn, cửa sổ mới không cookie, không đăng nhập, cùng tốc độ chậm và cùng kiểm tra robots.txt. Trang bị từ chối vẫn được báo là `BLOCKED`. Khác với backend thường, trình duyệt còn chạy script của trang và tự gửi thêm request mà server này không kiểm soát. Mới chỉ được test với máy chủ cục bộ.

## Lộ trình

| Giai đoạn | Mục tiêu | Trạng thái |
|-----------|----------|------------|
| **v0.1** | Dự án, hồ sơ, parse offline, công cụ soi cấu trúc trang, chính sách truy cập, test, CI | ✅ Đã xong |
| **1. Dữ liệu thật** | Báo cáo sử dụng thực tế, fixture thật đã ẩn danh, xác nhận đường dẫn trường | 🙋 Cần người |
| **2. Trang đầy đủ hơn** | Vai trò đồng tác giả, bio và link hồ sơ, chú thích và alt text | 🙋 Cần người |
| **3. Loại trang mới** | Moodboard, tìm kiếm, việc làm, gallery tuyển chọn | 🔭 Cần fixture trước |
| **4. Phân phối** | npm, MCP Registry, gói `.mcpb`, hướng dẫn cho từng client | 📦 Dự kiến |
| **5. Thêm thắt** | MCP resources, cache trên đĩa, backend API v2 cũ | 💡 Mời góp ý |

Danh sách chi tiết: [docs/ROADMAP.md](docs/ROADMAP.md).

## Cùng xây dựng

Dự án này được mở ra để cộng đồng làm chủ. Bạn không cần xin phép: chọn một việc, mở issue báo là bạn nhận, rồi gửi pull request.

**Không cần viết code (10 phút):**

- 🧪 **Chạy thử và kể lại.** Backend nào, tool nào, kết quả ra sao. [Mở field report](https://github.com/datnpq/behance-mcp/issues/new/choose).
- 🐛 **Thấy trường sai hoặc thiếu?** [Báo parser hỏng](https://github.com/datnpq/behance-mcp/issues/new/choose).
- ⭐ **Star repo** để designer và developer khác tìm thấy.

**Pull request đầu tiên (một buổi tối):**

- 📄 **Thêm fixture thật đã ẩn danh.** Lưu một trang, chạy `npm run capture-fixture`, commit kết quả.
- 🔌 **Kiểm chứng cấu hình cho một client** (Cursor, VS Code, Codex CLI, Gemini CLI, Windsurf) và thêm vào README.
- 🌍 **Dịch README** sang ngôn ngữ khác.

**Việc lớn hơn (làm chủ một tính năng):**

- 🗺️ **Khảo sát loại trang mới.** Chạy `inspect_page_state` trên trang moodboard, tìm kiếm hoặc việc làm, đính kèm outline vào issue, rồi viết parser.
- 📦 **Dẫn dắt phần phân phối**: npm, MCP Registry, gói cho Claude Desktop.
- 💡 **Đề xuất tool mới** bằng mẫu issue "new capability".

Bắt đầu từ [CONTRIBUTING.md](CONTRIBUTING.md). Câu hỏi và ý tưởng xin gửi vào [Discussions](https://github.com/datnpq/behance-mcp/discussions).

Có một nguyên tắc không thương lượng: **không lách rào**. Không giải challenge, không giả mạo, không tự tạo token, không tool tải hàng loạt. Nhờ vậy dự án an toàn để dùng và an toàn để đóng góp.

[![Contributors](https://contrib.rocks/image?repo=datnpq/behance-mcp)](https://github.com/datnpq/behance-mcp/graphs/contributors)

## Lịch sử star

[![Star History Chart](https://api.star-history.com/svg?repos=datnpq/behance-mcp&type=Date)](https://www.star-history.com/#datnpq/behance-mcp&Date)

Biểu đồ tự cập nhật. Nếu dự án có ích với bạn, một star giúp người tiếp theo tìm thấy nó.

## Dùng có trách nhiệm

- **Tác phẩm thuộc về tác giả.** Ghi công và dẫn link. Trường giấy phép trống không có nghĩa là "dùng tự do".
- **Điều khoản của Adobe áp dụng cho bạn.** [Điều khoản sử dụng chung của Adobe](https://www.adobe.com/legal/terms.html) hạn chế thu thập dữ liệu tự động và việc dùng nội dung để huấn luyện mô hình học máy. Hãy tự đọc và tự quyết định.
- **Đây là công cụ tra cứu, không phải crawler.** Mỗi lần một request, cách nhau 2 giây, có cache, không có tool tải hàng loạt. Xin giữ nguyên tinh thần đó khi fork.

## Giấy phép

[MIT](LICENSE). Behance là nhãn hiệu của Adobe Inc.
