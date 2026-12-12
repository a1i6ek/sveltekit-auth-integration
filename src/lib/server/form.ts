/** A text field of a submitted form, trimmed; '' when missing or a file. */
export function text(data: FormData, name: string) {
	const value = data.get(name);
	return typeof value === 'string' ? value.trim() : '';
}
