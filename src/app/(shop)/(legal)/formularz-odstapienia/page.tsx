import { connection } from "next/server";
import { ContentShell } from "@/components/shop/ContentPage";
import { PrintButton } from "@/components/ui/PrintButton";
import { withdrawalFormContent as content } from "@/content/pl/withdrawal-form";
import { getShopDetails } from "@/lib/catalog/cached";
import { legalPageMetadata } from "@/lib/seo/metadata";
import { siteName } from "@/lib/seo/site";

export const metadata = legalPageMetadata(content);

// A line to write on.
function Blank() {
  return <span aria-hidden className="mt-7 block border-b border-border-strong" />;
}

// The model form, filled in with the seller from the store settings. Printed, it is alone on the
// page and always in the light theme.
export default async function WithdrawalFormPage() {
  await connection();
  const { company, contact } = await getShopDetails();
  return (
    <ContentShell path={content.path} title={content.title}>
      <p className="text-muted print:hidden">{content.intro}</p>
      <PrintButton label={content.print} />
      <div>
        <p className="font-semibold">{content.addressee}</p>
        <address className="wrap-anywhere not-italic">
          {company ? (
            <>
              {company.name}
              <br />
              {company.street}, {company.postalCode} {company.city}
            </>
          ) : (
            <>
              {siteName}
              <Blank />
            </>
          )}
          {contact.email && (
            <>
              <br />
              {content.email(contact.email)}
            </>
          )}
        </address>
      </div>
      <div>
        <p>{content.statement}</p>
        <Blank />
        <Blank />
      </div>
      {content.fields.map((field) => (
        <div key={field}>
          <p>{field}</p>
          <Blank />
        </div>
      ))}
      <p className="text-sm text-muted">{content.footnote}</p>
    </ContentShell>
  );
}
