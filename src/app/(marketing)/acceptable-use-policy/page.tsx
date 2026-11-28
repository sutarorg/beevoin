import { LegalPage } from "@/components/content/LegalPage";
import { getLegalDoc } from "@/content/legal";
import { pageMetadata } from "@/lib/seo";

const doc = getLegalDoc("acceptable-use-policy")!;

export const metadata = pageMetadata({ title: doc.title, description: doc.description, path: "/acceptable-use-policy" });

export default function Page() {
  return <LegalPage doc={doc} />;
}
