const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatPrice = (value: number) => money.format(value);

export const formatDate = (value: string | number | Date) =>
	new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
