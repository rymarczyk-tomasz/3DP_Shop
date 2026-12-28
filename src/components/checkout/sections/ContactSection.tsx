import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { checkoutContent } from "@/content/pl/checkout";
import { fieldProps } from "@/lib/form-field";
import type { CheckoutForm } from "./form";

const { contact: content } = checkoutContent;

export function ContactSection({ form }: { form: CheckoutForm }) {
  return (
    <SectionCard title={content.heading} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <Input
          label={content.name}
          autoComplete="name"
          enterKeyHint="next"
          {...fieldProps(form, "contact.name")}
        />
        <Input
          label={content.email}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="next"
          hint={content.emailHint}
          {...fieldProps(form, "contact.email")}
        />
        <Input
          label={content.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          enterKeyHint="next"
          hint={content.phoneHint}
          {...fieldProps(form, "contact.phone")}
        />
      </div>
    </SectionCard>
  );
}
