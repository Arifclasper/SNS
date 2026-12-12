import type { Metadata } from "next";
import { CheckoutForm } from "@/components/CheckoutForm";
import { getSettings } from "@/lib/queries";
import { deliveryFees } from "@/lib/delivery";
import { parseDeliveryOffer } from "@/lib/delivery-offer";
import { storeContact } from "@/lib/settings";

export const revalidate = 300;

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const settings = await getSettings();
  return (
    <CheckoutForm
      fees={deliveryFees(settings)}
      contact={storeContact(settings)}
      deliveryOffer={parseDeliveryOffer(settings)}
    />
  );
}
