/** The exact consent wording customers agree to. Changing it requires a new version (backend stores the version). */
export const CONSENT_VERSION = "testimonial-consent-v1";
export const CONSENT_TEXT =
  "I give Beevo permission to publish this testimonial, exactly as written, with the name and role I entered (and my photo, if I added one) on the Beevo website and Beevo’s own marketing. It describes my genuine experience. I can withdraw this permission at any time from Settings → Feedback, after which Beevo will stop using it.";
export type FeedbackField = "text" | "publicName" | "publicRole" | "materialConnection" | "materialDetails" | "consent" | "portrait" | "portraitRights";
