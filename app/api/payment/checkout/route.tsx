import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const { orderId, grossAmount, customerName, customerPhone } =
      await request.json();

    if (!orderId || !grossAmount) {
      return NextResponse.json(
        { error: "Data transaksi tidak lengkap" },
        { status: 400 },
      );
    }

    // Auth Header Midtrans Server Key
    const authHeader = Buffer.from(
      `${process.env.MIDTRANS_SERVER_KEY}:`,
    ).toString("base64");

    // Endpoint Midtrans Core API Charge (Khusus QRIS/ShopeePay/GoPay)
    const response = await fetch("https://api.sandbox.midtrans.com/v2/charge", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        payment_type: "qris",
        transaction_details: {
          order_id: orderId,
          gross_amount: Math.round(grossAmount),
        },
        customer_details: {
          first_name: customerName,
          phone: customerPhone,
        },
        qris: {
          acquirer: "gopay", // Bisa di-scan oleh ShopeePay, BCA, BRImo, DANA, dll.
        },
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json({ error: data.status_message }, { status: 500 });
    }

    // Ambisi String QRIS Dinamis dari respons Midtrans
    const qrString =
      data.qr_string ||
      data.actions?.find((a: any) => a.name === "generate-qr-code")?.url;

    return NextResponse.json({
      qrString,
      transactionId: data.transaction_id,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
