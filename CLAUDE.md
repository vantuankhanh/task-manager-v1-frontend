# CLAUDE.md – Task Manager v1 frontend (task-manager-v1-frontend)

Cập nhật lần cuối: 2026-12-14 (M17 của VTK IAM đã lên production, commit `912f247`; chủ dự án thử trên trình duyệt đạt; các ghi chú "chưa triển khai" cũ hơn trong dòng này là lịch sử). Trước đó cùng ngày (vá `pnpm audit`, D101 (a) của VTK IAM: React Router 7, Vite 6, Vitest 4, ESLint 9, audit 0 lỗ hổng, 88 test đạt; đã commit và push). Trước đó cùng ngày (M17 bước 4 của VTK IAM: hộp thông báo dữ liệu và hộp bản mới, `version.json`, bỏ tự tải lại khi chunk lỗi, thông báo `/privacy` phiên bản `2026-12-14`; 88 test đạt; đã commit 2026-12-14, chưa push). Trước đó: 2026-11-29 (D57 (a) của VTK IAM: hết trang trắng khi tải chậm hoặc khi một chunk lỗi; commit `eaf905d`, `f998c16`; lên production 17:03 cùng ngày, `d618f49`; chủ dự án thấy chữ Loading trên production). Trước đó 2026-11-23 (D49 (c) của VTK IAM xong trong working tree, chưa commit: trang `/privacy` sửa dòng nhật ký máy chủ (chỉ ghi mẫu đường dẫn, nhật ký ứng dụng không ghi IP, nginx có ghi IP) và thêm mục giữ nhật ký tối đa 14 ngày, phiên bản `2026-11-22` giữ nguyên vì chưa triển khai; trước đó: ADR-020 của VTK IAM: trang công khai `/privacy` nằm ngoài `AuthenticationGate` nên đọc được cả khi API ngừng, liên kết ở chân trang, menu tài khoản và trang đăng nhập, nút "Read the notice" ở `/auth/access?reason=access_denied`, thêm test; chưa commit).

## 1. Quy tắc

- Theo quy tắc chung của chủ dự án (Van Tuan Khanh) trong `~/.claude/CLAUDE.md`: trả lời bằng tiếng Việt; mã, comment, lệnh và commit bằng tiếng Anh; không dùng em dash, dùng en dash "–"; tên biến đầy đủ, không viết tắt (trừ `id`, `url`, `http`, `json`, `db`, `ui`, `api`); comment là câu đầy đủ, nói vì sao và dẫn yêu cầu (ví dụ `FR-AUTHZ-10`, `ADR-020`).
- Git: chỉ commit, merge, push khi được yêu cầu trong lượt đó; "commit" là tạo nhánh từ `main`, commit bằng skill `git-commit`, fast-forward vào `main`, xóa nhánh local, không push. Conventional Commits, tiêu đề tối đa 72 ký tự, không có dòng co-author. Giữ nguyên thay đổi chưa commit của chủ dự án.
- Không log token, mã, cookie hay header `Authorization`; không bao giờ kết nối máy chủ production. `package.json`: không thêm trường `packageManager`.
- Repo này không có script `dev:iam`. Không chạy `pnpm dev` khi `.env` chưa trỏ tới backend local; chạy local theo "Rehearsing locally" trong `docs/IAM-MIGRATION.md` của repo backend: `VITE_BASE_URL=http://localhost:8000/api` trong môi trường của `vite --port 5174 --strictPort`.
- React + Vite + TypeScript + PrimeReact/PrimeFlex + Redux Toolkit: theo cấu trúc sẵn có (`src/pages`, `src/auth`, `src/layout`, `src/routes`).
- `/privacy` phải đứng ngoài `AuthenticationGate` (`src/routes/routes.tsx`), không gọi `/me` hay `/auth/refresh`. Sửa nội dung ở `src/pages/privacy/privacyNoticeText.ts` thì tăng `privacyNoticeVersion` (`privacyNoticeLocation.ts`), triển khai, rồi đổi phiên bản ở console IAM.

## 2. Tổng quan

Giao diện Task Manager v1 (`https://taskmanagerv1.vantuankhanh.com`): người dùng, dự án, công việc, bảng điều khiển. Đăng nhập qua backend và VTK IAM (cookie httpOnly, trình duyệt không giữ token); mô tả ở `README.md`.

Lệnh: `pnpm test` (vitest, hiện 88 test), `npx tsc --noEmit`, `pnpm build`, `pnpm lint` (ESLint 9, cấu hình ở `eslint.config.js`; hiện còn 6 lỗi và 2 cảnh báo cũ ở file không liên quan: `layoutcontext.tsx`, `menucontext.tsx`, `TaskChart.tsx`, `UserChart.tsx`, `UserRoleDashboardChart.tsx`, `AdminSection.tsx`).

## 3. Tiến độ

- Xong: đăng nhập chỉ qua VTK IAM (2026-10-16), trang `/auth/access`.
- Đang làm (2026-11-22, chưa commit): ADR-020 của VTK IAM, phần ứng dụng: trang `/privacy` (tiếng Việt, `?lang=en` cho tiếng Anh, phiên bản `2026-11-22`), liên kết ở chân trang, menu tài khoản và trang đăng nhập, "Read the notice" khi `access_denied`.
- Xong (2026-11-29, commit `eaf905d`, `f998c16`, lên production 17:03 cùng ngày với `d618f49`; chủ dự án thấy chữ Loading và đăng nhập được): D57 (a) của VTK IAM: chữ "Loading..." tĩnh trong `index.html`; plugin trong `vite.config.ts` chuyển thẻ CSS xuống cuối `<body>` để chữ đó hiện ngay; `ApplicationErrorBoundary` bọc cả ứng dụng; `chunkLoadRecovery.ts` tải lại trang đúng một lần khi `vite:preloadError`, không ghi gì vào localStorage, sessionStorage hay cookie (thông báo `/privacy` hứa vậy).
- Sau khi triển khai: chủ dự án đặt URL và phiên bản `2026-11-22` cho `taskmanager-v1` ở console IAM.
- Xong (2026-12-14, đã commit, lên production 2026-12-14): M17 bước 4 của VTK IAM (ADR-021). Hai hộp trong `src/components/UpdateNotices.tsx`; `chunkLoadRecovery.ts` thay bằng `chunkLoadFailure.ts` (hỏi trước khi tải lại); trang `/privacy` nêu `sessionStorage` và việc hỏi trong ứng dụng. Chỉ đổi phiên bản `2026-12-14` ở console IAM sau khi backend và frontend đã lên production.
- Xong (2026-12-14, đã commit và push, lên production 2026-12-14): vá `pnpm audit` (D101 (a) của VTK IAM, bảng TODO 20.6), từ 101 xuống 0. `react-router-dom` 7 vì bản 6 không có bản vá; `BrowserRouter` đặt `useTransitions={false}` để chữ Loading vẫn hiện khi chuyển trang (D57). `pnpm-workspace.yaml` ép `minimatch` 11 cho tới khi `typescript-eslint` tự dùng bản đã vá.
