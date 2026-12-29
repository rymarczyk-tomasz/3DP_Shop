import { emailContent } from "@/content/pl/emails";
import { withdrawalFormContent as form } from "@/content/pl/withdrawal-form";
import { Divider, Muted, Subheading, Text } from "@/lib/email/components";
import { EmailRichText } from "@/lib/email/rich-text";
import { formatDatePL } from "@/lib/dates";
import type { OrderDocument, OrderDocuments } from "@/lib/legal/order-documents";

const { documents: content } = emailContent;

function Document({ document }: { document: OrderDocument | null }) {
  if (!document) return null;
  return (
    <>
      <Divider />
      <Subheading>{document.title}</Subheading>
      <Muted>{content.version(document.version, formatDatePL(document.publishedAt))}</Muted>
      <EmailRichText text={document.content} />
    </>
  );
}

// The model form of /formularz-odstapienia, to copy into an answer or to print.
function ModelForm({ seller }: Pick<OrderDocuments, "seller">) {
  if (!seller) return null;
  const { company, contact } = seller;
  return (
    <>
      <Divider />
      <Subheading>{form.title}</Subheading>
      <Text>{form.intro}</Text>
      <Text>
        {form.addressee} {company.name}, {company.street}, {company.postalCode} {company.city}
        {contact.email && (
          <>
            <br />
            {form.email(contact.email)}
          </>
        )}
      </Text>
      <Text>{form.statement}</Text>
      {form.fields.map((field) => (
        <Text key={field}>{field}</Text>
      ))}
      <Muted>{form.footnote}</Muted>
    </>
  );
}

// Below the order in its confirmation. In the message itself, not behind a link: a page can
// change, and the customer has to be able to keep the text.
export function OrderDocumentsSection({ documents }: { documents: OrderDocuments }) {
  const { terms, withdrawal, seller } = documents;
  return (
    <>
      {(terms || withdrawal) && <Muted>{content.intro}</Muted>}
      <Document document={terms} />
      <Document document={withdrawal} />
      <ModelForm seller={seller} />
    </>
  );
}
