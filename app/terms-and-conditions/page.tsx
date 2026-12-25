import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy-page";
import { SITE_URL } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Read the terms for browsing, ordering, payment, delivery, and returns at Swag Shopping Mall.",
  alternates: { canonical: "/terms-and-conditions" },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/terms-and-conditions`,
    title: "Terms & Conditions | Swag Shopping Mall",
    description: "Read the terms for browsing, ordering, payment, delivery, and returns at Swag Shopping Mall.",
  },
};

export default function TermsAndConditionsPage() {
  return (
    <PolicyPage
      title="Terms & conditions"
      intro="These terms apply when you browse or place an order through Swag Shopping Mall. Please review them before completing checkout."
      sections={[
        {
          heading: "Using the store",
          paragraphs: ["Use the website lawfully and provide accurate account, contact, and delivery information. Keep your sign-in credentials private and tell us through the available order contact channel if you notice activity you did not authorize.", "We may update, suspend, or remove parts of the website, products, or features when needed to operate the store or address technical, stock, or security issues."],
        },
        {
          heading: "Product information and availability",
          paragraphs: ["We aim to keep product descriptions, images, prices, size options, and stock information up to date. Product colours may look different across screens. An order is subject to product availability and confirmation; we may contact you or cancel and refund an affected order if an item is unavailable or a listing contains a material error."],
        },
        {
          heading: "Prices, offers, and delivery charges",
          paragraphs: ["Prices are shown in Indian rupees. Applicable discounts, taxes, and delivery charges are displayed during checkout before you place the order. Offers and coupon codes may have conditions, limits, and expiry dates.", "Delivery charges may be enabled or disabled by the store. When enabled, delivery is free when the product subtotal is ₹999 or more, and a ₹70 charge applies below ₹999. The threshold is based on the product subtotal before discounts, as calculated at checkout. The delivery fee shown at checkout is the final amount. Delivery availability and timing depend on the address and delivery service."],
        },
        {
          heading: "Orders and payment",
          paragraphs: ["Review your items, quantities, size options, delivery information, and total before placing an order. Payment methods shown at checkout are subject to availability; cash on delivery is offered only when enabled by the store.", "Online payments are processed through Razorpay. An order paid online is confirmed after payment verification. Do not share payment credentials with anyone claiming to represent the store. If a payment is debited but the order does not appear confirmed, allow time for status updates and use the order details to request help."],
        },
        {
          heading: "Order changes and delivery",
          paragraphs: ["Delivery estimates are indicative and may change due to operational, weather, or other circumstances outside the store's reasonable control. Keep your phone and delivery address current so the carrier can complete delivery.", "If you need to change or cancel an order, contact the store as soon as possible using the order contact details. A change may not be possible once an order has been prepared or dispatched."],
        },
        {
          heading: "Returns, refunds, and cancellations",
          paragraphs: ["Return eligibility and the return window are shown on the relevant product page and may differ by item. Contact the store using the order contact details within the applicable window, and keep the item and packaging in the condition required for that product's return instructions.", "Refunds for approved returns, cancellations, or failed payments are issued to the original payment method where supported, or handled as otherwise required by applicable law. Processing times may depend on the payment provider or bank. These terms do not limit consumer rights that cannot be excluded under applicable law."],
        },
        {
          heading: "Accounts and acceptable use",
          paragraphs: ["Do not interfere with the website, attempt unauthorized access, submit misleading information, or use the store to commit fraud or violate another person's rights. We may restrict access where reasonably necessary to protect the store, customers, or payment systems."],
        },
        {
          heading: "Liability and applicable law",
          paragraphs: ["To the extent permitted by law, the website and its content are provided as available, and we are not responsible for indirect losses arising from temporary unavailability or events beyond our reasonable control. Nothing in these terms excludes liability or consumer protections that cannot legally be excluded.", "These terms are governed by the laws applicable in India, subject to any mandatory consumer protections and jurisdiction requirements."],
        },
        {
          heading: "Changes and questions",
          paragraphs: ["We may revise these terms when the store or applicable requirements change. The current version and update date will be posted here. For an order-related question, use the contact details provided with your order."],
        },
      ]}
    />
  );
}
