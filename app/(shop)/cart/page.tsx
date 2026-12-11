import type { Metadata } from "next";
import { CartView } from "@/components/CartView";
import { getSettings, listCartSuggestions } from "@/lib/queries";
import { deliveryFees } from "@/lib/delivery";
import { cartSuggestionCount, storeContact } from "@/lib/settings";

export const metadata: Metadata = { title: "Your cart" };

export default async function CartPage() {
  const [settings, suggestions] = await Promise.all([
    getSettings(),
    listCartSuggestions(12),
  ]);
  const suggestionLimit = cartSuggestionCount(settings);
  return (
    <CartView
      fees={deliveryFees(settings)}
      contact={storeContact(settings)}
      suggestions={suggestions}
      suggestionLimit={suggestionLimit}
    />
  );
}
