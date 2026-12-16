import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { readStoredLanguage } from '../../i18n/language';
import { translate } from '../../i18n/LanguageContext';

export async function shareBackupFile(text: string): Promise<void> {
  const filename = `connect-your-dots-${new Date().toISOString().slice(0, 10)}.json`;
  const language = readStoredLanguage();
  const shareTitle = translate(language, 'backup.shareTitle');
  const shareDialogTitle = translate(language, 'backup.shareDialogTitle');
  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({ path: filename, data: text, directory: Directory.Cache, recursive: true });
    await Share.share({ title: shareTitle, dialogTitle: shareDialogTitle, files: [saved.uri] });
    return;
  }
  const file = new File([text], filename, { type: 'application/json' });
  const browserNavigator = navigator as Navigator & { canShare?: (data: ShareData) => boolean; share?: (data: ShareData) => Promise<void> };
  if (browserNavigator.share && browserNavigator.canShare?.({ files: [file] })) {
    await browserNavigator.share({ title: shareTitle, files: [file] });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.style.display = 'none';
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
