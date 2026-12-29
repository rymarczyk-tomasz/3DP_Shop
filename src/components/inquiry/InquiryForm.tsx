"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionHeading } from "@/components/ui/Heading";
import { IconButton } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";
import { PhotoPicker } from "@/components/ui/PhotoPicker";
import { Textarea } from "@/components/ui/Textarea";
import { inquiryContent as content } from "@/content/pl/inquiries";
import { legalPages } from "@/content/pl/legal";
import { maxInquiryPhotos, maxInquiryPhotosBytes } from "@/lib/inquiries/limits";
import { maxUploadBytes } from "@/lib/media/limits";
import {
  inquirySchema,
  maxDescriptionLength,
  type InquiryData,
  type InquiryInput,
} from "@/lib/validation/inquiries";
import { sendInquiry } from "./send-inquiry";

const { photos: photoTexts, errors } = content;

// A question about a custom order. The photos stay in the browser until the whole form is sent.
export function InquiryForm() {
  const form = useForm<InquiryInput, unknown, InquiryData>({
    resolver: zodResolver(inquirySchema),
    defaultValues: { description: "", equipment: "", email: "", phone: "" },
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoProblems, setPhotoProblems] = useState<string[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const pickerButton = useRef<HTMLButtonElement>(null);
  const { isSubmitting, errors: fieldErrors } = form.formState;

  function addPhotos(files: readonly File[]) {
    const problems: string[] = [];
    const next = [...photos];
    let bytes = photos.reduce((sum, { size }) => sum + size, 0);
    for (const file of files) {
      if (next.length === maxInquiryPhotos) {
        problems.push(errors.too_many_photos);
        break;
      }
      if (file.size > maxUploadBytes) {
        problems.push(photoTexts.refused(file.name, errors.file_too_large));
      } else if (bytes + file.size > maxInquiryPhotosBytes) {
        problems.push(photoTexts.refused(file.name, errors.photos_too_large));
      } else {
        next.push(file);
        bytes += file.size;
      }
    }
    setPhotos(next);
    setPhotoProblems(problems);
  }

  function removePhoto(index: number) {
    setPhotos(photos.filter((_, position) => position !== index));
    setPhotoProblems([]);
    // The pressed button is gone with its photo.
    pickerButton.current?.focus();
  }

  const onSubmit = form.handleSubmit(async () => {
    setFailure(null);
    setPhotoProblems([]);
    // What was typed in; the server reads it with the same schema.
    const result = await sendInquiry(form.getValues(), photos);
    if (result.ok) {
      setSent(result.number);
      return;
    }
    const refused = result.photo === undefined ? undefined : photos[result.photo];
    if (refused) setPhotoProblems([photoTexts.refused(refused.name, errors[result.error])]);
    else setFailure(errors[result.error]);
  });

  if (sent !== null) {
    return (
      <FormAlert
        tone="success"
        tabIndex={-1}
        // The button that was pressed is gone.
        ref={(message) => message?.focus()}
        className="text-base font-semibold"
      >
        {content.sent(sent)}
      </FormAlert>
    );
  }

  return (
    // The method matters only before the page is hydrated: a GET would put the answers in the address.
    <form method="post" onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
      <SectionHeading>{content.heading}</SectionHeading>
      <Textarea
        label={content.description}
        hint={content.descriptionHint}
        error={fieldErrors.description?.message}
        maxLength={maxDescriptionLength}
        rows={6}
        required
        {...form.register("description")}
      />
      <Input
        label={content.equipment}
        hint={content.equipmentHint}
        error={fieldErrors.equipment?.message}
        maxLength={200}
        autoComplete="off"
        {...form.register("equipment")}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          type="email"
          label={content.email}
          error={fieldErrors.email?.message}
          autoComplete="email"
          required
          {...form.register("email")}
        />
        <Input
          type="tel"
          label={content.phone}
          error={fieldErrors.phone?.message}
          autoComplete="tel"
          {...form.register("phone")}
        />
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-1.5 text-sm font-semibold">{photoTexts.legend}</legend>
        <p className="text-sm text-muted">{photoTexts.privacy}</p>
        <PhotoPicker
          label={photoTexts.add}
          limits={photoTexts.limits}
          disabled={isSubmitting || photos.length === maxInquiryPhotos}
          multiple
          onChoose={addPhotos}
          failures={photoProblems}
          buttonRef={pickerButton}
        />
        {photos.length > 0 && (
          <ul aria-label={photoTexts.list} className="divide-y divide-border">
            {photos.map((photo, index) => (
              <li
                key={`${index}-${photo.name}`}
                className="flex items-center justify-between gap-3 py-1"
              >
                <span className="min-w-0 wrap-anywhere">{photo.name}</span>
                <IconButton
                  variant="ghost"
                  label={photoTexts.remove(photo.name)}
                  disabled={isSubmitting}
                  onClick={() => removePhoto(index)}
                >
                  <X aria-hidden className="size-5" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <p className="text-sm text-muted">
        {content.personalData}{" "}
        <Link href={legalPages.privacy.path} className="text-accent-text underline">
          {content.privacyPolicy}
        </Link>
      </p>
      {failure && <FormAlert tone="error">{failure}</FormAlert>}
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? content.submitting : content.submit}
      </Button>
    </form>
  );
}
