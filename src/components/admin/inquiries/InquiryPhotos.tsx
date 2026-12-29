import { adminInquiriesContent } from "@/content/pl/admin-inquiries";
import { inquiryPhotoHref } from "@/lib/admin/inquiry-paths";
import type { AdminInquiryDetails } from "@/lib/types/admin-inquiries";

const { details: content } = adminInquiriesContent;

// Plain <img>: next/image would keep a copy of a private photo in its public cache, and it cannot
// sign in to fetch one.
export function InquiryPhotos({ photos }: Pick<AdminInquiryDetails, "photos">) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {photos.map(({ id, width, height }, index) => (
        <li key={id}>
          <a
            href={inquiryPhotoHref(id)}
            target="_blank"
            rel="noopener noreferrer"
            className="block overflow-hidden rounded-media bg-surface-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={inquiryPhotoHref(id)}
              alt={content.photo(index + 1)}
              width={width}
              height={height}
              loading="lazy"
              className="aspect-square w-full object-cover"
            />
            <span className="sr-only">{content.photoHint}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
