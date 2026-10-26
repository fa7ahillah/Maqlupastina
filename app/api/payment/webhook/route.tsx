import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

// Supabase Admin Client dengan Service Role Key untuk bypass RLS
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      order_id,
      status_code,
      gross_amount,
      signature_key,
      transaction_status,
    } = body;

    // Validasi Signature Key dari Midtrans
    const serverKey = process.env.MIDTRANS_SERVER_KEY!;
    const hash = crypto
      .createHash("sha512")
      .update(order_id + status_code + gross_amount + serverKey)
      .digest("hex");

    if (signature_key !== hash) {
      return NextResponse.json({ error: "Invalid Signature" }, { status: 403 });
    }

    // Jika pembayaran sukses
    if (
      transaction_status === "settlement" ||
      transaction_status === "capture"
    ) {
      await supabaseAdmin
        .from("orders")
        .update({ status: "paid" })
        .eq("id", order_id);
    }

    return NextResponse.json({ message: "OK" });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
