import { MessagePage } from "@/components/shop/MessagePage";
import { SearchForm } from "@/components/shop/SearchForm";
import { TextLink } from "@/components/ui/TextLink";
import { errorPages } from "@/content/pl/errors";
import { getCategories } from "@/lib/catalog/cached";
import { categoryNavLinks, shopLinks } from "@/lib/catalog/navigation";

const { notFound } = errorPages;

// Next.js renders this file together with every page of the shop, also the product pages in the ISR
// cache. So only cached data here: no cookies, no headers and no connection().
export default async function ShopNotFound() {
  const links = shopLinks(categoryNavLinks(await getCategories()));
  return (
    <MessagePage code={notFound.code} title={notFound.title} text={notFound.text}>
      <p>{notFound.searchHint}</p>
      <SearchForm query="" />
      <ul className="flex flex-wrap gap-x-6">
        {links.map(({ href, label }) => (
          <li key={href}>
            <TextLink href={href}>{label}</TextLink>
          </li>
        ))}
      </ul>
    </MessagePage>
  );
}
