import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { csv, type ExportKind, type Report } from '../../api/reconciliation';

export async function shareReport(report: Report, kind: ExportKind, active: () => boolean) {
	if (!await Sharing.isAvailableAsync()) throw new Error('Sharing unavailable');
	if (!active()) return;
	const file = new File(Paths.cache, 'LockTalk-' + kind + '-' + randomUUID() + '.csv');
	file.create();
	try {
		file.write(csv(report, kind));
		await Sharing.shareAsync(file.uri, {
			mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Share season ' + kind,
		});
	} finally {
		if (file.exists) file.delete();
	}
}
