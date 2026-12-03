import { StructureBuilder } from 'sanity/desk'

const PRODUCT_TYPES = ['attribute', 'product']

export const structure = (S: StructureBuilder) => S.list()
	.title('Content')
	.items([
		...S.documentTypeListItems().filter(
			listItem => !['media.tag', ...PRODUCT_TYPES].includes(listItem.getId() ?? '')
		),
		S.divider(),
		S.listItem()
			.id('products-beta')
			.title('Products (beta)')
			.child(
				S.list()
					.id('products-beta')
					.title('Products (beta)')
					.items(PRODUCT_TYPES.map(type => S.documentTypeListItem(type)))
			),
	])