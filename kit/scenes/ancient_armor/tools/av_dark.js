// ảnh duyệt tài sản — look 'dark' (xem asset_view.js)
import { LOOK } from '../common.js';
export * from './asset_view.js';
export const config = { ...LOOK('dark'), camera: 'drift' };
