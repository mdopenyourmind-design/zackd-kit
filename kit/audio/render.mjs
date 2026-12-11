// kit/audio/render.mjs — M15 Zack D (viết mới). Một hàm dùng chung cho tools/audio_render.mjs và tools/qa_audio.mjs (cổng tất định):
// đọc + kiểm audio.json -> độ dài phim từ MP4 trong out/ -> buildMix -> Buffer WAV (mix + 3 stem). Không ghi file nào trừ file tạm đo
// true peak (trong _work/audio/, xoá ngay).
import fs from 'fs';
import path from 'path';
import { AudioError, EXIT, findVideo, videoInfo, readJson, relRoot, sha256 } from './util.mjs';
import { validate, formatIssues } from './schema.mjs';
import { buildMix, voiceDuration } from './mix.mjs';
import { wavBuffer } from './wav.mjs';
import { ebur128 } from './meter.mjs';

/** đọc + kiểm audio.json của dự án p (từ projectOf) -> { cfg, warnings, video } ; lỗi -> AudioError mã 23 */
export function loadConfig(p) {
  if (!fs.existsSync(p.audioJson)) throw new AudioError(`Không có ${relRoot(p.audioJson)}.`, 'Tạo audio.json theo mẫu trong kit/audio/README.md (mục "Định dạng audio.json").', EXIT.MISSING);
  let raw;
  try { raw = readJson(p.audioJson); } catch (e) { throw new AudioError(`A01 ${relRoot(p.audioJson)}: JSON sai cú pháp (${e.message}).`, 'Sửa cú pháp JSON (dấu phẩy, ngoặc).', EXIT.BAD_AUDIO_JSON); }
  const vfile = findVideo(p), video = vfile ? videoInfo(vfile) : null;
  const res = validate(raw, { projectDir: p.dir, videoDuration: video ? video.duration : null, voiceDur: voiceDuration });
  if (!res.ok) throw new AudioError(`audio.json không hợp lệ (${res.errors.length} lỗi):\n${formatIssues(res)}`, 'Sửa các mục có mã A.. ở trên (bảng mã: kit/audio/README.md).', EXIT.BAD_AUDIO_JSON);
  return { cfg: res.cfg, warnings: res.warnings, video };
}

/** dựng toàn bộ -> { cfg, warnings, video, buffers: { mix, music, sfx, voice }, sha, info } */
export function renderProject(p, { noVoice = false, log = null } = {}) {
  const { cfg, warnings, video } = loadConfig(p);
  fs.mkdirSync(p.work, { recursive: true });
  const tmp = path.join(p.work, `_tp_${process.pid}.wav`);
  const measureTp = (st) => { fs.writeFileSync(tmp, wavBuffer(st)); try { return ebur128(tmp).TP; } finally { fs.rmSync(tmp, { force: true }); } };
  const { mix, stems, info } = buildMix(cfg, { useVoice: !noVoice, measureTp, log });
  const buffers = { mix: wavBuffer(mix), music: wavBuffer(stems.music), sfx: wavBuffer(stems.sfx), voice: wavBuffer(stems.voice) };
  return { cfg, warnings, video, buffers, sha: sha256(buffers.mix), info };
}
