# Gravity Flight

Game bay tàu vũ trụ 3D chạy trên trình duyệt, làm bằng [Three.js](https://threejs.org). Toàn bộ game (mô hình, texture, nhạc, hiệu ứng âm thanh) nằm trong một file `index.html` duy nhất, chạy offline.

**Chơi:** qua GitHub Pages của repo này, hoặc chạy local bằng `npx serve .` rồi mở `http://localhost:3000`.

Mở thẳng file `index.html` (double-click) vẫn chơi được, nhưng trình duyệt chặn ảnh nền và texture hành tinh khi chạy từ `file://`, nên game sẽ dùng bầu trời vẽ bằng shader.

## Màn chơi

| Màn | Bối cảnh | Điểm nhấn |
|---|---|---|
| 1 · Hố Đen | 6 tinh vực, 42 cổng | Hố giun, hố đen khổng lồ, hai hố đen kép xoay quanh nhau |
| 2 · Tinh Vân | 4 tinh vực, 28 cổng | Cột Trụ Sáng Tạo, lò sao Orion, tia pulsar ở Tinh vân Con Cua, xuyên Mắt Helix |
| 3 · Hệ Mặt Trời | 6 tinh vực, 42 cổng | Bay sát Mặt Trời, qua Sao Thủy, Sao Kim, Trái Đất và Mặt Trăng, Sao Hỏa, vành đai tiểu hành tinh, Sao Mộc, Sao Thổ |
| 4 · Đa Vũ Trụ | 4 tinh vực, 28 cổng | Pha lê trôi nổi, biển lượng tử, siêu khối bốn chiều, lỗ trắng đẩy tàu ra xa |

## Tàu

Comet X-1 · Nebula Wing · Titan Hauler · **Coyote** (mặc định, 4 skin) · **Agile Starfighter** (4 skin, cánh mở khi tăng tốc)

## Điều khiển

| Phím | Tác dụng |
|---|---|
| A / D hoặc ← / → | Lái trái / phải |
| W / S hoặc ↑ / ↓ | Độ cao |
| Shift | Tăng tốc |
| Space | Xoay vòng (phá thiên thạch, siêu khối) |
| V / B | Đổi tàu / đổi skin |
| [ / ] | Đổi màn (ở menu) |
| F | Bay tự do (bất tử) |
| P / Esc | Tạm dừng |
| R | Chơi lại |
| M / N / Q | Tắt tiếng / nhạc nền / chất lượng đồ hoạ |

Trên điện thoại có cần điều khiển ảo.

## Phát triển

```bash
npm install
npm run build   # tạo lại index.html từ src/
```

- `src/game.js`: logic game, màn chơi, shader
- `src/audio.js`: nhạc nền và hiệu ứng âm thanh tạo bằng Web Audio (không dùng file âm thanh)
- `src/template.html`: giao diện
- `src/coyote_assets.js`, `src/starfighter_asset.js`: mô hình và texture tàu, nhúng dạng base64
- `assets/`: ảnh nền 360° (4096×2048) và texture hành tinh, tải theo từng màn
- `build.mjs`: bundle bằng esbuild vào một file `index.html`

## Ghi công

- **Agile Starfighter** by [Polyfork](https://polyfork.dev/asset/agile-starfighter-89805f), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Đã chuyển thể: đổi màu (skin), thêm hiệu ứng động cơ và chuyển động cánh.
- **Coyote**: mô hình và texture do chủ repo cung cấp.
- **Bầu trời sao** (`assets/sky_stars.jpg`, `assets/sky_elsewhere.jpg`): NASA/Goddard Space Flight Center Scientific Visualization Studio — *Deep Star Maps 2020* và *An Elsewhere Starfield* (đã chuyển sang ảnh LDR và thu nhỏ).
- **Toàn cảnh Ngân Hà** (`assets/sky_milkyway.jpg`): ESO/S. Brunier, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) — https://www.eso.org/public/images/eso0932a/ (đã thu nhỏ).
- **Texture Mặt Trời, Sao Thủy, Sao Kim, Trái Đất, Mặt Trăng** (`assets/tex_*.jpg`): [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (đã thu nhỏ).
- [Three.js](https://threejs.org) (MIT).
