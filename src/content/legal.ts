export interface LegalDoc {
  slug: string;
  title: string;
  description: string;
  updatedAt: string;
  summary: string[];
  body: string;
}

/**
 * IMPORTANT: The operator's legal entity name, registered address, grievance/contact email and
 * governing-law details have not been supplied. They are rendered as a visible "pending" notice and
 * listed as launch blockers in docs/beevo/phase-1-handoff.md. Have these documents reviewed by a
 * qualified lawyer before launch.
 */
export const OPERATOR = "the operator of Beevo (“Beevo”, “we”, “us”)";

export const legalDocs: LegalDoc[] = [
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    description: "How Beevo collects, uses, stores and protects personal data, including data received from Instagram, and how to exercise your rights.",
    updatedAt: "2026-11-27",
    summary: [
      "We process only what’s needed to send and record private replies and run your account.",
      "We never ask for or store your Instagram password.",
      "We don’t sell personal data, scrape followers or use data for advertising.",
      "You can ask to access, correct or delete your data.",
    ],
    body: `## Who this policy covers

This policy explains how ${OPERATOR} handles personal data when you visit this website, create a Beevo account, connect an Instagram professional account, or interact with an Instagram account that uses Beevo (for example, by commenting on one of its posts).

It is written to meet India’s Digital Personal Data Protection Act, 2023 and the rules made under it, and Meta’s Platform Terms for apps that use Instagram data.

## Data we collect

### From Beevo customers

- **Account details:** your name, email address and a securely hashed password.
- **Subscription details:** your plan, billing interval, billing status and invoices. Payment card or UPI details are handled by our payment provider; we do not store full card numbers.
- **Connected Instagram account:** the account’s Instagram ID, username, account type and the access token Meta issues when you approve Beevo. We never receive your Instagram password.
- **Automation settings:** the posts you select, your triggers and keywords, and the private reply text and links you write.
- **Support messages:** what you send us through the contact or help forms.

### About people who comment on a customer’s post

When someone comments on a post with an active Beevo automation, Instagram sends Beevo a notification containing:

- the commenter’s Instagram-scoped ID and username;
- the comment ID and comment text;
- the post the comment was made on.

We use this only to decide whether the comment matches the automation, to send the one private reply, and to record the delivery result for the customer. We do not build profiles of commenters, scrape follower lists, or use this data for any other purpose.

### From website visitors

- **Technical data:** IP address, browser type and pages requested, recorded in server logs for security and reliability.
- **Cookies:** see our [Cookie Policy](/cookie-policy). The public website does not use advertising or analytics cookies.

## How we use data

| Purpose | Data used | Basis |
|---|---|---|
| Provide comment-to-DM automation | Connected account data, automation settings, comment notifications | Your consent and our contract with you |
| Show status and delivery history | Comment ID, commenter username, delivery result | Your consent and our contract with you |
| Manage your subscription and billing | Account and subscription details | Our contract with you; legal obligations |
| Respond to support requests | Contact details and message | Your consent |
| Keep Beevo secure and reliable | Server logs, account activity | Legitimate uses permitted by law |
| Meet legal obligations | Billing and tax records | Legal obligation |

We do not use personal data for advertising, and we do not sell or rent it.

## Data from Instagram (Meta Platform Data)

Beevo accesses Instagram data only through Meta’s official APIs and only with the permissions you approve. We use that data solely to provide the features you configured, in line with Meta’s Platform Terms and Developer Policies. You can remove Beevo’s access at any time from your Instagram account’s security settings, or by disconnecting the account in Beevo.

When you disconnect an Instagram account, we stop processing new data for it and delete its access token.

## Sharing

We share personal data only with:

- **Service providers** who host our infrastructure, send email and process payments, under contracts that require them to protect the data and use it only on our instructions;
- **Meta**, when we send a private reply through Instagram’s APIs on your behalf;
- **Authorities**, when required by law.

## Storage, retention and security

- **Delivery history** is kept for as long as your account is active, so you can review past results, and is deleted when your account is deleted.
- **Account and automation data** is kept while your account is active and deleted after account closure, except where we must keep records (such as invoices) by law.
- **Server logs** are kept for at least one year for security, as required by Indian rules, and then deleted.

We use reasonable security safeguards including encryption in transit, encryption of access tokens at rest, access controls and logging.

## If there is a data breach

If a personal data breach occurs, we will inform affected people without undue delay and notify the Data Protection Board of India as required by law.

## Your rights

You have the right to:

- **access** a summary of the personal data we hold about you and how it is processed;
- **correct, complete or update** inaccurate data;
- **erase** your data when it is no longer needed or you withdraw consent;
- **withdraw consent** at any time (this does not affect processing already done);
- **nominate** another person to exercise your rights in case of death or incapacity;
- **raise a grievance** and, if unresolved, complain to the Data Protection Board of India.

Commenters who want their data removed from a Beevo customer’s delivery history can contact us using the details below. We will respond within the time required by law.

## Children

Beevo is not intended for children under 18. We do not knowingly create accounts for children.

## Changes

We will post any changes here and update the date above. For significant changes, we will notify account holders by email.

## Contact and grievance officer

To exercise your rights or raise a concern, use the [contact form](/contact) and choose “Privacy or data request”. Our grievance officer’s name and contact details will be published here before launch.`,
  },
  {
    slug: "terms-of-service",
    title: "Terms of Service",
    description: "The terms that apply when you create a Beevo account and use Beevo’s Instagram comment-to-DM automation service.",
    updatedAt: "2026-11-27",
    summary: [
      "Beevo sends one private reply per matching comment on eligible Instagram posts.",
      "You must use a professional Instagram account and follow Instagram’s rules.",
      "Delivery depends on Instagram and is not guaranteed.",
      "Paid plans renew until you cancel; there is no free trial.",
    ],
    body: `## 1. Agreement

These terms are an agreement between you and ${OPERATOR}. By creating an account or using Beevo, you agree to these terms, our [Privacy Policy](/privacy-policy) and our [Acceptable Use Policy](/acceptable-use-policy). If you use Beevo for a business, you confirm you are authorised to bind that business.

## 2. The service

Beevo lets you connect an Instagram professional account and create automations that send **one configured initial private reply** to people who comment on posts you select. Features are described on our [Features](/features) page.

Beevo does not offer public comment replies, general DM automation, follow-up messages, broadcasts, Story automation, AI-generated replies, CRM or inbox features.

## 3. Eligibility

You must be at least 18 years old and able to enter a binding contract under Indian law. You must connect only Instagram professional (Business or Creator) accounts that you own or are authorised to manage.

## 4. Your account

Keep your login details secure and tell us promptly about any unauthorised use. You are responsible for activity under your account. We will never ask for your Instagram password.

## 5. Instagram and Meta

Beevo works through Meta’s official APIs. You must comply with Instagram’s Terms of Use, Community Guidelines and Platform policies. Meta may change, limit or withdraw API features at any time, which can affect Beevo. We are not responsible for actions Meta takes on your Instagram account.

## 6. No guarantee of delivery or results

Private replies are subject to Instagram’s rules (including one reply per comment and a 7-day window), your account’s eligibility and permissions, and platform availability. **We do not guarantee that any reply will be delivered, read or acted on,** and we do not guarantee sales, leads, followers or other results.

## 7. Plans, billing and renewal

- Plans, prices and limits are shown on our [Pricing](/pricing) page in Indian rupees. Applicable taxes are shown before payment.
- There is **no free plan and no free trial**.
- Subscriptions renew automatically each month or year until cancelled. We will not change your price during a paid period; we will give advance notice of any price change before your next renewal.
- Usage limits reset each billing month. When a limit is reached, new replies pause until the limit resets or you change plan. We do not charge automatic overage fees.
- **Payments are non-refundable.** Cancelling stops future renewals; see our [Cancellation Policy](/cancellation-policy).

## 8. Your content

You keep ownership of the reply text, links and other content you add to Beevo. You give us permission to store and process it only to provide the service. You are responsible for ensuring your content is lawful, accurate and does not infringe anyone’s rights.

## 9. Acceptable use

You must follow our [Acceptable Use Policy](/acceptable-use-policy). We may suspend automations or accounts that break it, put Beevo’s Meta access at risk, or harm others.

## 10. Suspension and termination

You can cancel at any time from your billing settings. We may suspend or terminate your account if you seriously or repeatedly breach these terms, if required by law or by Meta, or if your account is unpaid. Where reasonable, we will give notice first.

## 11. Availability and changes

We work to keep Beevo available but do not promise uninterrupted service. We may update features; if a change materially reduces what your paid plan includes, we will notify you and you may cancel.

## 12. Liability

To the extent permitted by law, Beevo is provided “as is”. We are not liable for indirect or consequential losses, lost profits, or losses caused by Meta or Instagram. Our total liability to you for any claim is limited to the fees you paid us in the three months before the claim. Nothing in these terms limits liability that cannot be limited under Indian law.

## 13. Indemnity

You agree to compensate us for reasonable losses arising from your breach of these terms or your content, except to the extent caused by us.

## 14. Governing law

These terms are governed by the laws of India. The courts with jurisdiction will be specified here before launch.

## 15. Changes to these terms

We may update these terms. We will post changes here and, for material changes, notify account holders by email before they take effect.

## 16. Contact

Questions about these terms can be sent through our [contact form](/contact). The operator’s legal name and registered address will be published here before launch.`,
  },
  {
    slug: "cancellation-policy",
    title: "Cancellation Policy",
    description: "How cancelling, renewals and plan changes work for Beevo’s monthly and annual plans. Payments are non-refundable.",
    updatedAt: "2026-11-27",
    summary: [
      "Cancel any time; your plan stays active until the end of the paid period.",
      "All payments are final and non-refundable.",
      "Cancelling stops future renewals. You are not charged again.",
    ],
    body: `## Cancelling

You can cancel your subscription at any time from your billing settings. After you cancel:

- your plan remains active until the end of the period you have already paid for;
- you will not be charged again;
- your automations stop at the end of the paid period. Your account and settings are not deleted.

## Payments are non-refundable

Beevo does not offer refunds. This applies to monthly and annual plans, to partially used periods, and to renewals. Before you pay, the plan, price and billing interval are shown so you can decide whether Beevo suits you.

## Renewals

Subscriptions renew automatically at the end of each month or year until cancelled. To avoid the next renewal, cancel before the current period ends.

## Plan changes

- **Upgrading:** your new limits apply straight away. Any price difference for the current period is shown before you confirm.
- **Downgrading:** takes effect at your next renewal, so you keep the higher limits you paid for until then.

## Questions about a charge

If you don’t recognise a charge or think something went wrong with a payment, use the [contact form](/contact) and choose “Billing”, including the email on your account and the payment date. We will look into it with our payment provider and reply by email.

Nothing in this policy affects your statutory rights under Indian consumer protection law.`,
  },
  {
    slug: "acceptable-use-policy",
    title: "Acceptable Use Policy",
    description: "What you may and may not do with Beevo, to protect commenters, Instagram accounts and the service.",
    updatedAt: "2026-11-27",
    summary: [
      "Send replies people asked for, and deliver what your post promised.",
      "No spam, scams, deception, illegal or harmful content.",
      "Follow Instagram’s rules; no workarounds to platform limits.",
    ],
    body: `This policy applies to everyone using Beevo. It exists to protect the people who receive private replies, your Instagram account, and Beevo’s access to Instagram’s platform.

## Use Beevo for replies people asked for

- Your private reply should match what your post invited people to comment for.
- Deliver what you promised. Don’t use a free offer as bait for something different.
- Make it clear who the message is from and why the person is receiving it.

## You must not

- Send spam, misleading messages or content that impersonates another person, brand or organisation.
- Promote scams, pyramid schemes, fake giveaways or deceptive offers.
- Send links to malware, phishing pages or sites that collect passwords or payment details deceptively.
- Ask recipients for passwords, one-time passcodes, card numbers or other sensitive credentials.
- Send content that is illegal in India, sexually explicit, hateful, harassing or violent, or that promotes self-harm.
- Promote goods or services that Instagram’s Community Guidelines or advertising policies prohibit.
- Target or knowingly message children.
- Use fake urgency, false scarcity or misleading claims, or make health, financial or legal claims you can’t support.
- Connect Instagram accounts you don’t own or aren’t authorised to manage.
- Try to bypass Instagram’s limits — for example, by creating duplicate comments, using multiple accounts to evade restrictions, or attempting to send more than one message per comment.
- Interfere with Beevo’s systems, probe for vulnerabilities without permission, or resell access to Beevo without our written agreement.

## Instagram’s rules apply too

You must follow Instagram’s Terms of Use, Community Guidelines and Platform policies. If Meta restricts your account or Beevo’s access because of how you use Beevo, we may not be able to restore it.

## Enforcement

If we find or are told about a breach, we may pause the automation, suspend your account or terminate it, depending on how serious the breach is. Where reasonable, we will tell you why and give you a chance to fix the problem.

## Reporting misuse

If you received a private reply sent through Beevo that you believe breaks this policy, please tell us via the [contact form](/contact). Include the Instagram username that sent it and roughly when you received it.`,
  },
  {
    slug: "cookie-policy",
    title: "Cookie Policy",
    description: "Which cookies and similar technologies Beevo uses on its website and app, and how to control them.",
    updatedAt: "2026-11-27",
    summary: [
      "The public website sets no analytics or advertising cookies.",
      "Strictly necessary cookies are used only to keep you logged in and secure.",
      "If we ever add optional cookies, we’ll ask first.",
    ],
    body: `## What cookies are

Cookies are small text files a website stores in your browser. Similar technologies include local storage. This policy covers both.

## Cookies on the public website

The public Beevo website (marketing pages, guides, blog and legal pages) **does not set analytics, advertising or social media cookies**, and it does not embed third-party trackers.

## Strictly necessary cookies

When you log in to Beevo, we use cookies that are essential for the service to work:

| Purpose | Type | Duration |
|---|---|---|
| Keep you logged in to your account | First-party, strictly necessary | Your session, or until you log out |
| Protect forms against cross-site request forgery | First-party, strictly necessary | Your session |
| Remember security checks for your device | First-party, strictly necessary | Up to 30 days |

These cookies don’t track you across other websites, and they can’t be switched off without breaking login. You can still block or delete them in your browser settings.

## Payment pages

When you pay, you may be taken to our payment provider’s pages, which can set their own cookies needed to process the payment securely. Those cookies are governed by the provider’s own policy.

## Optional cookies in the future

If we ever want to use optional cookies, such as analytics, we will update this policy and ask for your consent first. You will be able to change your choice at any time.

## Controlling cookies

You can view, block and delete cookies through your browser settings. Blocking strictly necessary cookies will prevent you from logging in.

## Contact

Questions about cookies can be sent through our [contact form](/contact).`,
  },
];

export function getLegalDoc(slug: string) {
  return legalDocs.find((d) => d.slug === slug);
}
