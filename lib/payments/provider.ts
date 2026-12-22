import { getPaymentProviderName } from "@/config/environment";
import { MockPaymentProvider } from "@/lib/payments/mock-provider";
import { MacropayProvider } from "@/lib/payments/macropay-provider";
import type { PaymentProvider } from "@/features/payments/types/provider";

let macropayProvider: PaymentProvider | undefined;
let mockProvider: PaymentProvider | undefined;

export function getPaymentProvider(): PaymentProvider {
  return getPaymentProviderName() === "mock"
    ? (mockProvider ??= new MockPaymentProvider())
    : (macropayProvider ??= new MacropayProvider());
}
