import '@shopify/ui-extensions';

//@ts-ignore
declare module './src/MenuItem.jsx' {
  const shopify: import('@shopify/ui-extensions/pos.order-details.action.menu-item.render').Api;
  const globalThis: { shopify: typeof shopify };
}

//@ts-ignore
declare module './src/Modal.jsx' {
  const shopify: import('@shopify/ui-extensions/pos.order-details.action.render').Api;
  const globalThis: { shopify: typeof shopify };
}
