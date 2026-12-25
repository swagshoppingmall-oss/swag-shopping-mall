import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy-page";
import { SITE_URL } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Learn how Swag Shopping Mall collects, uses, and protects information when you shop.",
  alternates: { canonical: "/privacy-policy" },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/privacy-policy`,
    title: "Privacy Policy | Swag Shopping Mall",
    description: "Learn how Swag Shopping Mall collects, uses, and protects information when you shop.",
  },
};

export default function PrivacyPolicyPage() {
  return (
    <PolicyPage
      title="Privacy policy"
      intro="This policy explains what information Swag Shopping Mall uses to provide the storefront, process orders, and support your shopping experience."
      sections={[
        {
          heading: "Information we use",
          paragraphs: ["Depending on how you use the website, we may handle information you provide and information needed to run the store."],
          bullets: [
            "Account details, such as your email address and Firebase account identifier, when you sign in.",
            "Date of birth provided during account registration; it is stored in the account profile and visible to authorized store administrators for customer support and account management.",
            "Checkout and delivery details, such as your name, phone number, delivery address, selected items, and order instructions.",
            "Order and payment records, including totals, payment method, order status, and Razorpay payment references.",
            "Shopping preferences such as cart contents and saved items, which may be kept in your browser storage.",
          ],
        },
        {
          heading: "How we use information",
          paragraphs: ["We use information to display and operate the store, maintain your account, calculate prices and delivery charges, accept and verify payments, arrange delivery, show order history and status, respond to requests, and protect the service from misuse."],
        },
        {
          heading: "Payments and service providers",
          paragraphs: ["Online payments are processed by Razorpay. Payment details are submitted to Razorpay for processing; Swag Shopping Mall does not store your full card number or card security code. We receive payment references and status needed to verify and manage an order.", "The store uses Firebase services for authentication, database storage, and backend functions. These providers process information as needed to provide their services. Their own privacy terms may also apply."],
        },
        {
          heading: "Browser storage",
          paragraphs: ["The website uses browser storage to remember cart contents and saved items, and may use Firebase authentication persistence to keep you signed in. Clearing browser storage may remove saved cart or wishlist information. Payment providers may use their own technologies during checkout."],
        },
        {
          heading: "When information is shared",
          paragraphs: ["We share only information needed to complete the relevant task with payment, hosting, database, delivery, and other operational providers. We may also disclose information when required by law, to protect customers or the store, or to address fraud, security, and service abuse."],
        },
        {
          heading: "Retention and security",
          paragraphs: ["We keep account, order, and transaction records for as long as needed to operate the service, resolve disputes, and meet applicable legal or accounting requirements. We use access controls and reasonable safeguards, but no internet service or storage system can be guaranteed completely secure."],
        },
        {
          heading: "Your choices and requests",
          paragraphs: ["You can update browser-stored cart and saved-item preferences by using the website or clearing your browser storage. You may request access to, correction of, or deletion of personal information, subject to information we must retain for completed orders or legal obligations. Sign out on shared devices and keep your sign-in credentials private."],
        },
        {
          heading: "Children and policy changes",
          paragraphs: ["This store is intended for people able to make purchases under applicable law. If you believe a child has provided personal information, please contact the store through the contact details provided with your order so we can review the request.", "We may update this policy as the website or its services change. The latest version and its update date will be posted on this page."],
        },
      ]}
    />
  );
}
