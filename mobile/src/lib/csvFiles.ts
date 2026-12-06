// Picking a CSV to import and saving / sharing an exported one, on web and on the phone.
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getText } from '@/api/client';
import { timeZone } from '@/api/hooks';
import { isoDate } from './format';

export interface PickedCsv {
  name: string;
  text: string;
}

/** Opens the file picker. Returns null if the user cancels. */
export async function pickCsv(): Promise<PickedCsv | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const text = asset.file ? await asset.file.text() : await new File(asset.uri).text();
  return { name: asset.name, text };
}

/** Downloads all entries as CSV: a file download on web, the share sheet on the phone. */
export async function exportCsv(): Promise<void> {
  const body = await getText(`/api/export?tz=${encodeURIComponent(timeZone())}`);
  // Keep the BOM so Excel shows emoji and ₹ correctly.
  const csv = body.startsWith('﻿') ? body : '﻿' + body;
  const name = `tracker-expenses-${isoDate(new Date())}.csv`;

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(csv);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export expenses', UTI: 'public.comma-separated-values-text' });
}
