import { ogImage } from "@/lib/seo";
import type { Metadata } from "next";
import { Hero } from "@/components/home/Hero";
import { AudienceStrip } from "@/components/home/AudienceStrip";
import { DashboardShowcase } from "@/components/home/DashboardShowcase";
import { Features } from "@/components/home/Features";
import { HowItWorks } from "@/components/home/HowItWorks";
import { PricingSection } from "@/components/home/PricingSection";
import { ClosingCta } from "@/components/home/ClosingCta";
import { JsonLd } from "@/components/content/JsonLd";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "Beevo — Instagram Comment-to-DM Automation for Creators & Businesses" },
  description:
    "Automatically send one private Instagram reply when someone comments on your selected posts. Keyword or any-comment triggers, delivery history and clear INR plans.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Beevo — Turn Instagram Comments Into Customers",
    description: "Automatically send a private DM when someone comments on your Instagram posts.",
    url: site.url,
    type: "website",
    siteName: site.name,
    locale: site.locale,
    images: [ogImage],
  },
  twitter: { card: "summary_large_image", images: [ogImage.url] },
};

export default function HomePage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "WebSite", name: site.name, url: site.url, inLanguage: "en-IN" },
            {
              "@type": "SoftwareApplication",
              name: site.name,
              applicationCategory: "BusinessApplication",
              operatingSystem: "Web",
              description: site.description,
              url: site.url,
            },
          ],
        }}
      />
      <Hero />
      <AudienceStrip />
      <DashboardShowcase />
      <Features />
      <HowItWorks />
      <PricingSection />
      <ClosingCta />
    </>
  );
}
