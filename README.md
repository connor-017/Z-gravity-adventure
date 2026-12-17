# Gravity Flight

Game bay tàu vũ trụ 3D chạy trên trình duyệt, làm bằng [Three.js](https://threejs.org). Lái phi thuyền qua 42 cổng trong sáu tinh vực, xuyên hố giun, né hố đen và mượn lực hấp dẫn để bứt tốc.

**Chơi:** mở `index.html` bằng trình duyệt, hoặc qua GitHub Pages của repo này.

## Điều khiển

| Phím | Tác dụng |
|---|---|
| A / D hoặc ← / → | Lái trái / phải |
| W / S hoặc ↑ / ↓ | Độ cao |
| Shift | Tăng tốc |
| Space | Xoay vòng (phá thiên thạch) |
| V | Đổi tàu |
| B | Đổi skin (tàu Coyote) |
| F | Bay tự do (bất tử) |
| P / Esc | Tạm dừng |
| R | Chơi lại |
| M / Q | Tắt tiếng / chất lượng đồ hoạ |

Trên điện thoại có cần điều khiển ảo.

## Phát triển

```bash
npm install
npm run build   # tạo lại index.html từ src/
```

- `src/game.js` — toàn bộ logic game, mô hình, shader, âm thanh
- `src/template.html` — HTML/CSS giao diện
- `build.mjs` — bundle bằng esbuild và nhúng vào một file `index.html` duy nhất (chạy offline, không cần server)

`index.html` là file đã build, được commit sẵn để GitHub Pages phục vụ trực tiếp.

## Bật GitHub Pages

Settings → Pages → Source: **Deploy from a branch** → Branch: **main** / **(root)** → Save.
