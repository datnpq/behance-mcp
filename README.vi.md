# behance-mcp

Máy chủ [Model Context Protocol](https://modelcontextprotocol.io/) do cộng đồng xây dựng, giúp trợ lý AI đọc các trang công khai trên [Behance](https://www.behance.net/) (dự án và hồ sơ) dưới dạng dữ liệu có cấu trúc.

**Không chính thức.** Không liên kết với Adobe hay Behance. Chỉ đọc. Không cần API key, không đăng nhập.

[English](README.md) · [Kiến trúc](docs/ARCHITECTURE.md) · [Lộ trình](docs/ROADMAP.md) · [Đóng góp](CONTRIBUTING.md) · [Ghi chú nghiên cứu](docs/RESEARCH.md)

## Tình trạng: mới, và nói thẳng

- Parser, xử lý URL, giới hạn tốc độ, robots.txt và tầng MCP có 58 test tự động (5 trong số đó là test tuỳ chọn cho backend trình duyệt).
- Fixture test là **dữ liệu tổng hợp** (viết tay theo cấu trúc trang mà các dự án mã nguồn mở khác đã mô tả).
- **Chưa được thử với Behance thật.** Trong quá trình xây dựng v0.1 không có request nào gửi tới Behance.
- Behance được ghi nhận là từ chối phần lớn client không phải trình duyệt, nên với backend mặc định bạn nhiều khả năng sẽ gặp lỗi `BLOCKED`. Xem mục [Khi Behance từ chối](#khi-behance-từ-chối).

Nếu bạn thử với trang thật, hãy mở issue kể lại kết quả. Báo cáo thực tế và fixture đã ẩn danh là đóng góp giá trị nhất lúc này.

## Công cụ

| Tool | Kết quả | Mạng |
|------|---------|------|
| `get_project` | Tiêu đề, tác giả, mô tả, lĩnh vực, tag, công cụ, số liệu, ảnh bìa, màu, giấy phép và các module nội dung (URL ảnh, văn bản, embed) | 1 request |
| `get_profile` | Tên, nghề nghiệp, công ty, địa điểm, website, số liệu, avatar, trạng thái nhận việc | 1 request |
| `parse_page` | Dữ liệu tương tự, từ HTML bạn đã có sẵn (dán vào hoặc file đã lưu) | không |
| `inspect_page_state` | *Cấu trúc* dữ liệu nhúng trong trang (tên khoá và kiểu, không có giá trị). Dùng để sửa parser và khảo sát loại trang mới | 0–1 request |
| `resolve_url` | Link Behance trỏ tới đâu, id hoặc username, URL chuẩn | không |

Kèm một prompt `study_project`: phân tích một dự án như tài liệu tham khảo thiết kế, có ghi công tác giả.

**Chưa có:** tìm kiếm, việc làm, moodboard, danh sách dự án của một hồ sơ. Lý do và cách tham gia nằm trong [lộ trình](docs/ROADMAP.md).

## Cài đặt

Cần Node.js 20 trở lên. Gói chưa có trên npm, nên chạy từ mã nguồn:

```bash
git clone https://github.com/datnpq/behance-mcp.git
cd behance-mcp
npm install
npm run build
npm run smoke   # kiểm tra offline
```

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

Các biến môi trường cấu hình được liệt kê trong [README tiếng Anh](README.md#configuration).

## Khi Behance từ chối

Behance không còn API công khai cho nhà phát triển mới và thường từ chối request không đến từ trình duyệt. Máy chủ này **không tìm cách lách**: không giải challenge, không giả vân tay trình duyệt, không tự tạo token, không đăng nhập. Khi bị từ chối, tool trả lỗi `BLOCKED` và nói rõ.

Hai cách xử lý đàng hoàng:

1. **Tự mang trang tới.** Mở dự án trong trình duyệt, lưu trang (`Ctrl+S`, "Webpage, HTML only") vào một thư mục, chạy server với `BEHANCE_MCP_HTML_DIR` trỏ tới thư mục đó, rồi bảo trợ lý dùng `parse_page` với tên file.
2. **Dùng backend trình duyệt** (thử nghiệm). `npm install playwright-core`, đặt `BEHANCE_MCP_BACKEND=browser`. Trang được mở bằng Chrome/Edge thật trên máy bạn, cửa sổ mới không cookie, không đăng nhập, cùng tốc độ chậm và cùng kiểm tra robots.txt. Trang bị từ chối vẫn được báo là `BLOCKED`. Khác với backend thường, trình duyệt còn chạy script của trang và tự gửi thêm request mà server này không kiểm soát. Mới chỉ được test với máy chủ cục bộ.

## Dùng có trách nhiệm

- **Tác phẩm thuộc về tác giả.** Ghi công và dẫn link. Trường giấy phép trống không có nghĩa là "dùng tự do".
- **Điều khoản của Adobe áp dụng cho bạn.** [Điều khoản sử dụng chung của Adobe](https://www.adobe.com/legal/terms.html) hạn chế thu thập dữ liệu tự động và việc dùng nội dung để huấn luyện mô hình học máy. Hãy tự đọc và tự quyết định.
- **Đây là công cụ tra cứu, không phải crawler.** Mỗi lần một request, cách nhau 2 giây, có cache, không có tool tải hàng loạt. Xin giữ nguyên tinh thần đó khi fork.

## Giấy phép

[MIT](LICENSE). Behance là nhãn hiệu của Adobe Inc.
