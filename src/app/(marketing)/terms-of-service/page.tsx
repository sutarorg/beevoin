import { LegalPage } from "@/components/content/LegalPage";
import { getLegalDoc } from "@/content/legal";
import { pageMetadata } from "@/lib/seo";

const doc = getLegalDoc("terms-of-service")!;

export const metadata = pageMetadata({ title: doc.title, description: doc.description, path: "/terms-of-service" });

export default function Page() {
  return <LegalPage doc={doc} />;
}
