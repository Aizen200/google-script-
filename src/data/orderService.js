/**
 * Bulk order submission. Currently simulated; replace the body with a call to
 * your backend / Apps Script web app / Sheets append when ready.
 *
 * @param {{ customer: object, lines: Array, totals: object }} order
 * @returns {Promise<{ orderId: string, submittedAt: string }>}
 */
export async function submitOrder(order) {
  await new Promise((r) => setTimeout(r, 900));
  if (!order.lines?.length) throw new Error('Cart is empty.');
  const stamp = new Date();
  const orderId = `PO-${stamp.toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(
    1000 + Math.random() * 9000,
  )}`;
  return { orderId, submittedAt: stamp.toISOString() };
}
