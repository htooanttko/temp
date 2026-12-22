import { NextResponse } from "next/server";
import { ensureCurrentUser } from "@/features/users/services/ensure-current-user";
import { disableQrCode, getQrCode } from "@/features/qr-codes/services/qr-code-service";

export async function GET(_request: Request, { params }: RouteContext<"/api/qr/[qrId]">) {
  try {
    const user = await ensureCurrentUser();
    const { qrId } = await params;
    const qrCode = await getQrCode(user.id, qrId);
    return qrCode ? NextResponse.json({ data: qrCode }) : NextResponse.json({ error: "QR code not found." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Could not load QR code." }, { status: 401 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext<"/api/qr/[qrId]">) {
  try {
    const user = await ensureCurrentUser();
    const { qrId } = await params;
    const disabled = await disableQrCode(user.id, qrId);
    return disabled ? NextResponse.json({ data: { status: "DISABLED" } }) : NextResponse.json({ error: "QR code not found or already disabled." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Could not disable QR code." }, { status: 401 });
  }
}
