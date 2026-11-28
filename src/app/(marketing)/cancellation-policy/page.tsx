import { LegalPage } from "@/components/content/LegalPage";
import { getLegalDoc } from "@/content/legal";
import { pageMetadata } from "@/lib/seo";

const doc = getLegalDoc("cancellation-policy")!;

export const metadata = pageMetadata({ title: doc.title, description: doc.description, path: "/cancellation-policy" });

export default function Page() {
  return <LegalPage doc={doc} />;
}
