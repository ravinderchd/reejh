import { api } from './api.js';
import { store } from './store.js';
import { toast, toastErr } from './ui.js';

/** Photo types on a lead. design / fabric / lace are what the customer finalised. */
export const PHOTO_KINDS = {
  design: { label: 'Final design', hint: 'Design / style the customer approved', chip: 'gold' },
  fabric: { label: 'Final fabric', hint: 'Fabric or colour the customer approved', chip: 'rose' },
  lace: { label: 'Final lace', hint: 'Lace, border, latkan or piping the customer approved', chip: 'green' },
  finished: { label: 'Finished look', hint: 'Photo of the completed, stitched outfit', chip: 'amber' },
  reference: { label: 'Reference', hint: 'Inspiration, screenshots, progress photos', chip: '' },
};

export const maxUploadMb = () => +store.meta.upload_max_mb || 8;

/** Upload files to a lead one by one. Returns how many succeeded. */
export async function uploadPhotos(leadId, files, kind = 'reference', caption = '') {
  const maxMb = maxUploadMb();
  let ok = 0;
  for (const original of files) {
    if (!/^image\//.test(original.type) && original.type !== 'application/pdf') { toast(`${original.name}: only photos or PDF files`, 'err'); continue; }
    const file = await shrinkImage(original);
    if (file.size > maxMb * 1024 * 1024) { toast(`${original.name} is too large (max ${maxMb} MB)`, 'err'); continue; }
    const fd = new FormData();
    fd.append('file', file, file.name);
    fd.append('kind', kind);
    if (caption) fd.append('caption', caption);
    try { await api('POST', `/leads/${leadId}/attachments`, fd); ok++; } catch (err) { toastErr(err); }
  }
  return ok;
}

/** Phone photos are often 4–12 MB: resize to at most 2400px and re-encode as JPEG before upload. */
export async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.2 * 1024 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // PNG transparency → white
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}
