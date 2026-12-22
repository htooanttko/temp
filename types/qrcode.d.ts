declare module "qrcode" {
  interface QRCodeOptions {
    errorCorrectionLevel?: "L" | "M" | "Q" | "H";
    margin?: number;
    width?: number;
    color?: { dark?: string; light?: string };
  }

  const QRCode: {
    toDataURL(text: string, options?: QRCodeOptions): Promise<string>;
    toString(text: string, options: QRCodeOptions & { type: "svg" }): Promise<string>;
  };

  export default QRCode;
}
