/**
 * Menghitung sisa kuota porsi batch yang tersedia.
 * Pesanan dengan status 'dibatalkan' dan QRIS 'pending' tanpa bukti transfer diabaikan dari kuota terpakai.
 */
export function calculateRemainingQuota(
  totalBatchPortions: number,
  orders: Array<{ status: string; quantity: number; payment_method?: string }>,
): number {
  const activeOrders = orders.filter((order) => {
    // 1. Abaikan pesanan yang dibatalkan
    if (order.status === "dibatalkan") return false;

    // 2. Abaikan pesanan QRIS yang belum bayar/upload bukti (masih pending murni) jika diperlukan
    if (order.payment_method === "qris" && order.status === "pending") {
      return false;
    }

    return true;
  });

  const totalUsedPortions = activeOrders.reduce(
    (sum, order) => sum + (order.quantity || 0),
    0,
  );

  return Math.max(0, totalBatchPortions - totalUsedPortions);
}
