// What the store API answers: shared by server code and components.

export type Product = {
	id: string;
	name: string;
	description: string;
	category: string;
	price: number;
	emoji: string;
	stock: number;
};

export type ShippingAddress = {
	fullName: string;
	line1: string;
	city: string;
	postalCode: string;
	country: string;
	phone: string;
};

export type Order = {
	id: string;
	userId: string;
	items: {
		productId: string;
		name: string;
		emoji: string;
		unitPrice: number;
		quantity: number;
		subtotal: number;
	}[];
	total: number;
	status: 'PLACED' | 'CANCELLED';
	shipTo: ShippingAddress;
	createdAt: string;
	placedBy: string;
};

export type StoreProfile = { shippingAddress: ShippingAddress | null; newsletter: boolean };
