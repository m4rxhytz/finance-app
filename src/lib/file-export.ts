'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';

interface FileExportNative {
  saveFile(options: {
    filename: string;
    content: string;
    mimeType?: string;
  }): Promise<{ saved: boolean; location: string; uri?: string }>;
  shareFile(options: {
    filename: string;
    content: string;
    mimeType?: string;
    title?: string;
  }): Promise<{ shared: boolean }>;
}

const FileExport = registerPlugin<FileExportNative>('FileExport');

export async function saveTextFile(
  filename: string,
  content: string,
  mimeType = 'text/csv;charset=utf-8'
): Promise<{ location: string }> {
  if (Capacitor.isNativePlatform()) {
    const cleanMime = mimeType.split(';')[0].trim() || 'text/csv';
    const res = await FileExport.saveFile({ filename, content, mimeType: cleanMime });
    return { location: res.location };
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { location: filename };
}

export async function shareTextFile(
  filename: string,
  content: string,
  mimeType = 'text/csv',
  title = 'Exportar movimientos'
): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const cleanMime = mimeType.split(';')[0].trim() || 'text/csv';
    await FileExport.shareFile({ filename, content, mimeType: cleanMime, title });
    return;
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([content], filename, { type: mimeType });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title });
        return;
      }
    } catch {
      // Fallback to download
    }
  }

  await saveTextFile(filename, content, `${mimeType};charset=utf-8`);
}
