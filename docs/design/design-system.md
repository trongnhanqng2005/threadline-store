# Threadline — Design System storefront V1

**Phạm vi:** Home, product listing và product detail của Lát cắt 1.
**Trạng thái:** Design Reviewer độc lập đã duyệt PASS trước khi triển khai giao diện.
**Nguồn:** `docs/specs/slice-1-catalog.md`, `CONSTRAINTS.md` và brief Lát cắt 1.

## 1. Hướng thương hiệu

Threadline là cửa hàng thời trang hiện đại, chọn lọc, dành cho việc mặc hằng ngày. Giao diện dùng nhịp **editorial fashion**: bố cục tạp chí bất đối xứng có kiểm soát, khoảng trống rộng, headline serif lớn, nhãn sans gọn và hình sản phẩm là điểm nhìn chính. Cảm giác cần đạt là chỉn chu, tự tin, gần gũi và có chất liệu; tránh hiệu ứng trang trí làm giảm độ rõ của sản phẩm.

### Art direction

- **Hero:** một headline ngắn ở cột trái, một minh họa trang phục lớn ở cột phải; tỉ lệ và đường căn lề tạo cảm giác trang bìa thời trang. Dùng nền chalk, mảng cream/stone và một điểm nhấn rust hoặc navy. Giữ CTA duy nhất, rõ tương phản, vùng nội dung quan trọng nằm trong vùng an toàn trung tâm.
- **Tài sản:** minh họa vector SVG nguyên bản, nét viền ink và mảng màu phẳng theo palette. Ảnh hero có thể ghép một silhouette trang phục lớn với nhãn biên tập nhỏ; ảnh sản phẩm dùng một sản phẩm làm trọng tâm, nền sạch, crop dọc 4:5. Không dùng ảnh từ xa.
- **Catalog:** ảnh chiếm ưu thế; tên, giá và lựa chọn màu nằm trong cấu trúc gọn. Dùng grid rõ ràng và khoảng cách nhất quán, không đóng khung mọi thông tin thành card nổi.
- **Chi tiết:** gallery lớn, khu chọn màu/size và facts SKU/giá/tồn kho được xếp thành một luồng đọc rõ; đổi màu làm đổi ảnh phù hợp với dữ liệu API.
- **Biểu tượng:** Lucide nét mảnh, dùng cùng kích thước/stroke; không dùng emoji làm icon. Biểu tượng trang trí được ẩn khỏi screen reader.

### Giọng nội dung

Giọng Threadline ngắn gọn, bình tĩnh, cụ thể và không phô trương. Ưu tiên tiếng Việt tự nhiên, tên chất liệu/fit rõ ràng và CTA bằng động từ trực tiếp. Ví dụ: “Khám phá sản phẩm”, “Chọn màu”, “Chọn kích cỡ”, “Tạm hết hàng”. Tránh viết hoa toàn câu, sáo ngữ giảm giá và cam kết chưa có trong API.

## 2. Palette và tương phản

| Primitive | Giá trị | Dùng cho |
|---|---:|---|
| Ink | `#20211F` | Chữ chính, nhãn trên bề mặt sáng, nét minh họa |
| Chalk | `#F3F0E8` | Nền trang, chữ trên nút tối |
| Navy | `#24334F` | CTA chính, link, focus ring, nhấn điều hướng |
| Sky | `#9AB3C6` | Mảng minh họa, swatch trang phục, trang trí |
| Olive | `#596451` | Chữ phụ trên chalk, viền input và trạng thái thành công |
| Stone | `#C9C1B3` | Đường chia trang trí, nền skeleton phụ |
| Rust | `#A34E35` | Điểm nhấn biên tập, lỗi hoặc cảnh báo trên chalk |
| Cream | `#E9D9BB` | Bề mặt card, nền chip phụ, minh họa |

| Cặp chữ / nền | Tỉ lệ xấp xỉ | Kết luận |
|---|---:|---|
| Ink trên chalk | 14.20:1 | WCAG AA/AAA |
| Navy trên chalk | 11.10:1 | WCAG AA/AAA |
| Olive trên chalk | 5.48:1 | WCAG AA |
| Rust trên chalk | 4.99:1 | WCAG AA |
| Ink trên cream | 11.63:1 | WCAG AA/AAA |
| Navy trên cream | 9.09:1 | WCAG AA/AAA |
| Olive trên cream | 4.49:1 | Không dùng cho chữ thường |
| Rust trên cream | 4.08:1 | Không dùng cho chữ thường |
| Sky trên chalk | 1.91:1 | Chỉ mảng màu/trang trí, không dùng làm chữ hoặc focus |

Chữ thường cần tối thiểu 4.5:1; chữ lớn tối thiểu 3:1. `--border` và `--input` dùng olive để đường bao điều khiển nhìn rõ trên chalk. Stone chỉ dùng cho phân cách không tương tác. Trên cream, chữ chính dùng ink hoặc navy. Màu rust không dùng làm chữ trên cream. Swatch màu phải có tên truy cập được và trạng thái chọn riêng; không truyền nghĩa chỉ bằng màu sắc.

## 3. Typography

Hai họ chữ, không tải font bên ngoài để giữ trang hoạt động offline và ổn định trong CI. Georgia/Palatino và system UI đều có fallback cho dấu tiếng Việt.

| Vai trò | Token | Quy tắc |
|---|---|---|
| Display/hero | `--threadline-display`, `--type-hero` | Serif, 52–112px responsive, line-height 1.04, tracking -0.045em; tối đa vài dòng ngắn |
| Heading | `--threadline-display`, `--type-display` / `--type-3xl` | Serif 32–80px; dùng phân cấp H1/H2, không dùng cho đoạn dài |
| Body | `--threadline-body`, `--type-base` | Sans 16px, line-height 1.5; nội dung dài giữ khoảng 65–75 ký tự mỗi dòng |
| Supporting | `--threadline-body`, `--type-sm` | Sans 14px cho giá phụ, mô tả ngắn, metadata |
| Label | `--threadline-body`, `--type-xs` | Sans 12px, uppercase có tracking; chỉ metadata ngắn, không dùng cho hướng dẫn quan trọng |

Không đưa body text xuống dưới 14px; nhãn 12px chỉ cho nội dung phụ. Headline tiếng Việt phải kiểm tra dấu ở cả desktop và mobile, không cắt phần dấu khi đặt line-height.

## 4. Layout và nhịp không gian

- Lấy 4px làm đơn vị spacing cơ sở. Ưu tiên `--space-2`, `--space-4`, `--space-6`, `--space-8`, `--space-12`, `--space-16` và `--space-24` thay vì giá trị tùy tiện.
- Lề trang dùng `--page-gutter`; nội dung tối đa `--content-width` (80rem). Nhịp giữa section dùng `--section-space`.
- Breakpoint mobile-first theo Tailwind: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px. Kiểm tra bố cục tại 375, 768, 1024 và 1440px; không có cuộn ngang.
- Desktop: hero và product detail dùng bố cục hai vùng bất đối xứng; catalog bắt đầu 3 cột và có thể lên 4 cột khi chiều rộng nội dung cho phép. Giữ lề và nhịp section rộng.
- Mobile: hero xếp dọc, headline vẫn là điểm vào; gallery/product card giữ crop 4:5; filter mở thành panel dễ dùng bằng touch; không ép các control quan trọng vào hàng hẹp.
- Nút, input, chip và swatch có vùng chạm tối thiểu 44×44px; nhóm điều khiển cách nhau ít nhất 8px.

## 5. Hình dạng, đường viền và độ sâu

Góc card/field nhỏ (`--radius-sm` hoặc `--radius-md`); ảnh thời trang thường vuông góc. `--radius-lg` dành cho panel lớn, còn `--radius-pill` chỉ dùng cho chip/pill. Viền tương phản hơn dùng cho control; border stone chỉ chia section. Dùng `--shadow-sm` cho card tương tác và `--shadow-md` cho popover/panel nổi; hero và product image không cần shadow dày.

## 6. Component và trạng thái

| Component | Default | Hover/active | Focus | Disabled / empty |
|---|---|---|---|---|
| Primary button | Navy/chalk, cao tối thiểu 44px | Hover đổi nền sang ink; active giữ tương phản và không dịch layout | Ring navy 2px, offset 3px | Nền chalk, chữ ink, viền olive; `disabled`/`aria-disabled` thật, không chỉ giảm opacity |
| Secondary button / link | Nền cream hoặc trong suốt; chữ ink/navy | Đổi nền nhẹ hoặc underline rõ | Cùng ring nhìn thấy được | Thể hiện disabled bằng nhãn và control state, không chỉ màu |
| Search/input/select | Nền chalk, chữ ink, viền olive | Viền/navy nhấn nhẹ | Ring navy 2px và giữ viền | Lỗi dùng rust kèm thông báo văn bản; label luôn hiển thị, không dùng placeholder thay label |
| Product card | Ảnh 4:5, tên và giá đọc được; card không dựng thành khối nặng | Ảnh phóng nhẹ tối đa 1.02 trong 200–240ms; có chỉ báo link | Toàn bộ link/control có focus-visible rõ | Loading dùng skeleton giữ đúng tỉ lệ ảnh; empty/error có nội dung và hành động tiếp theo |
| Color swatch | Hình tròn vuông góc theo màu thực; tên màu có accessible label | Viền ngoài nổi rõ | Ring ngoài 2px, không đổi layout | Không khả dụng có gạch chéo và trạng thái văn bản/semantics |
| Size option | Chip cream/chalk, chữ ink | Navy/ink làm nền khi chọn | Ring ngoài rõ | Size hết hàng có gạch chéo và `Hết hàng`; không thể chọn mua |
| Stock/status | Văn bản trạng thái cạnh SKU/tồn | — | — | Stock 0 hiển thị “Tạm hết hàng”; khóa hành động mua. Không dùng màu đơn lẻ để diễn đạt trạng thái |
| Skeleton | Chalk/cream, giữ nguyên kích thước vùng sắp tải | Shimmer nhẹ nếu motion được phép | Không nhận focus | `aria-hidden` cho khối trang trí; trang thông báo loading có semantics riêng |

State ưu tiên: disabled → loading → active → focus → hover → default. Loading, empty, error và success cần thông báo bằng văn bản có ngữ nghĩa phù hợp; không chỉ hiện spinner/icon. Focus hoạt động với bàn phím và không bị che bởi sticky header/panel.

## 7. Motion và accessibility

- Chuyển màu/viền dùng 150ms; chuyển ảnh/trạng thái dùng 200–240ms với easing `--motion-ease`. Không dùng parallax, autoplay hoặc chuyển động gây cản trở đọc sản phẩm.
- Trong `prefers-reduced-motion: reduce`, bỏ shimmer/scroll animation và rút transition về gần như tức thì; nội dung phải hiện đầy đủ ngay.
- Dùng HTML semantic, label cho form, tên truy cập cho swatch/icon button, keyboard order tự nhiên và focus-visible rõ. Control phải có trạng thái disabled semantic khi không mua được.
- Giữ chữ thường đạt AA, icon/đường bao điều khiển đạt tối thiểu 3:1 so với vùng kề; không đặt chữ trên swatch sky.

## 8. Map token

`frontend/src/styles/tokens.css` là nguồn token CSS; `globals.css` map semantic token vào Tailwind v4 `@theme inline`. Dùng utility semantic (`bg-background`, `text-foreground`, `bg-primary`, `text-muted-foreground`, `border-input`, `ring-ring`) trong component; chỉ dùng primitive khi vẽ asset hoặc mục đích trang trí. Không ghi màu hex tùy tiện trong component.

## 9. Quyết định và review

### Đã xác nhận cho lát cắt

- Storefront khách vãng lai responsive gồm Home, listing và detail; dữ liệu sản phẩm/giá/ảnh/tồn kho lấy từ API thật.
- Hero và hình demo dùng asset cục bộ; UI cần focus/keyboard, WCAG AA và trạng thái tồn kho không phụ thuộc màu.
- Stack là React, TypeScript, Tailwind CSS v4 và shadcn/ui.

### Biên bản duyệt Design System V1 ngày 29/12/2026

- Hướng editorial fashion tối giản sang trọng, bảng màu 8 màu ở trên, serif display + sans system stack, icon Lucide và ảnh/minh họa SVG 4:5.
- Reviewer đã tính lại tương phản của các token. Chữ mực trên nền phấn đạt 14,20:1 và navy trên nền phấn đạt 11,10:1. Tránh olive và đỏ gạch trên kem cho chữ thường vì chỉ đạt 4,49:1 và 4,08:1.

### Câu hỏi còn mở

- Không có vướng mắc cho storefront. Khi làm Admin, cần bổ sung quy cách bảng dữ liệu mật độ cao.
