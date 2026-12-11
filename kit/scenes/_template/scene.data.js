// scene.data.js — DỮ LIỆU của cảnh mẫu, tách khỏi mã. Dựng cảnh mới: chép thư mục _template, sửa file này là chính.
// Đơn vị: giây cho thời gian, mét (tùy cảnh) cho không gian, độ cho góc. Màu: tên token trong core/tokens.js (COLOR).
export default {
  id: '_template',
  duration: 2.5,                       // giây

  // vật thể: mỗi dòng một vật. kind: 'sphere' | 'box'
  objects: [
    { name: 'chu_the', kind: 'sphere', size: 0.8, color: 'skinMid', roughness: 0.5, pos: [0, 0.8, 0] },
    { name: 'khoi_phu', kind: 'box', size: 0.6, color: 'steel', metalness: 1, roughness: 0.35, pos: [1.3, 0.3, -0.5] },
  ],

  // chuyển động của chủ thể: các mốc [t, y] nội suy đơn điệu
  bob: [[0, 0.8], [1.25, 1.05], [2.5, 0.8]],

  // camera: các mốc [t, [x, y, z]] cho vị trí và một điểm nhìn cố định
  camera: {
    fovY: 30,
    keys: [[0, [0.6, 1.6, 7.2]], [2.5, [-0.3, 1.4, 6.2]]],   // đẩy máy chậm vào chủ thể
    lookAt: [0, 0.75, 0],
  },

  // vùng bóng cho đèn (lõi mặc định hoặc M2)
  lights: { target: [0, 0.5, 0], radius: 2.6 },
};
