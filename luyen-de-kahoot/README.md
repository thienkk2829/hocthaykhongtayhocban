# QuizPop — Luyện Đề & Ôn Tập Kiểu Kahoot

Ứng dụng web soạn thảo mã đề (có đánh số dòng & tô màu cú pháp kiểu Azota) và luyện đề trắc nghiệm kiểu Kahoot, được tổ chức theo cấu trúc thư mục mô-đun ES Modules (không cần bước build).

## Cấu trúc thư mục

```text
luyen-de-kahoot/
├── index.html                  # Khung HTML chính, nạp CSS và ES Module entrypoint
├── assets/
│   └── favicon.svg             # Biểu tượng ứng dụng
├── styles/
│   ├── base.css                # Giao diện nền, nút 3D, nút gạt toggle, thanh cuộn
│   ├── editor.css              # Khung nhập mã có số dòng kiểu Azota & màu cú pháp hồng/đen
│   └── arena.css               # Các ô đáp án 4 màu kiểu Kahoot, hiệu ứng & canvas pháo giấy
└── src/
    ├── main.js                 # Điểm khởi chạy ứng dụng & gắn sự kiện toàn cục
    ├── config/
    │   ├── constants.js        # Khóa lưu trữ, cài đặt mặc định, biểu tượng hình học Kahoot
    │   └── sampleExam.js       # Bộ đề mẫu (Phần I & Phần II)
    ├── state/
    │   └── store.js            # Quản lý trạng thái chung & lưu trữ localStorage
    ├── core/
    │   ├── parser.js           # Bộ phân tích cú pháp đề (Phần I/II, Câu, A-H, *A.)
    │   ├── highlighter.js      # Bộ tô màu cú pháp (lệnh hồng, nội dung đen) & đánh số dòng
    │   └── media.js            # Nén ảnh tự động, thoát HTML, xáo trộn & định dạng đồng hồ
    ├── effects/
    │   ├── sound.js            # Hiệu ứng âm thanh Web Audio API
    │   └── confetti.js         # Hiệu ứng pháo giấy chúc mừng trên Canvas
    └── ui/
        ├── dom.js              # Tham chiếu DOM, thông báo toast & hộp phóng to ảnh (lightbox)
        ├── examSettings.js     # Giao diện cài đặt chung cho cả đề (thời gian, tự chuyển câu...)
        ├── editorView.js       # Khung nhập mã, xem trước cấu trúc & quản lý từng câu
        ├── questionModal.js    # Hộp thoại cài đặt riêng & thêm ảnh (tải file / Ctrl+V / URL) cho từng câu
        ├── lobbyView.js        # Màn hình chọn Phần & chuẩn bị luyện đề
        ├── arenaView.js        # Màn hình làm bài kiểu Kahoot, đếm giờ & bảng Danh sách câu
        ├── resultsView.js      # Màn hình tổng kết, thống kê theo Phần & xem lại chi tiết
        └── libraryView.js      # Kho lưu trữ nhiều bộ đề
```

## Cách sử dụng

Bạn chỉ cần giải nén thư mục `luyen-de-kahoot` và **nhấp đúp trực tiếp vào file `index.html`** để mở bằng Chrome, Edge, Firefox hoặc Safari (không cần cài đặt thêm hay chạy server).

Hoặc nếu muốn chạy qua local server:

```bash
python -m http.server 8000
```
