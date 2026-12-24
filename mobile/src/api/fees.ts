// Keep minor units as integers throughout the API. Accept decimal keyboards in both locales.
export function cents(value: string): number | undefined {
	const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());
	if (!match) return undefined;
	const amount = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
	return Number.isSafeInteger(amount) && amount <= 99999999 ? amount : undefined;
}

export function money(amount: number, currency: string) {
	return currency + ' ' + (amount / 100).toFixed(2);
}
