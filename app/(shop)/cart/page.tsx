import type { Metadata } from "next";
import { CartView } from "@/components/CartView";
import { deliveryFees } from "@/lib/delivery";
import { parseDeliveryOffer } from "@/lib/delivery-offer";
import { getSettings } from "@/lib/queries";
import { cartSuggestionCount, storeContact } from "@/lib/settings";
import { listSuggestedCartProducts } from "@/lib/suggestion-queries";

export const metadata: Metadata = { title: "Your cart" };

export default async function CartPage() {
  const settings = await getSettings();
  const suggestions = await listSuggestedCartProducts(settings, 12);
  const suggestionLimit = cartSuggestionCount(settings);
  return (
    <CartView
      fees={deliveryFees(settings)}
      contact={storeContact(settings)}
      suggestions={suggestions}
      suggestionLimit={suggestionLimit}
      deliveryOffer={parseDeliveryOffer(settings)}
    />
  );
}
