import type { Metadata } from "next";
import { CartView } from "@/components/CartView";
import { getSettings } from "@/lib/queries";
import { deliveryFees } from "@/lib/delivery";
import { storeContact } from "@/lib/settings";

export const metadata: Metadata = { title: "Your cart" };

export default async function CartPage() {
  const settings = await getSettings();
  return <CartView fees={deliveryFees(settings)} contact={storeContact(settings)} />;
}
