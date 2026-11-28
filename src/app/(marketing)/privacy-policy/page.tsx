import { LegalPage } from "@/components/content/LegalPage";
import { getLegalDoc } from "@/content/legal";
import { pageMetadata } from "@/lib/seo";

const doc = getLegalDoc("privacy-policy")!;

export const metadata = pageMetadata({ title: doc.title, description: doc.description, path: "/privacy-policy" });

export default function Page() {
  return <LegalPage doc={doc} />;
}
