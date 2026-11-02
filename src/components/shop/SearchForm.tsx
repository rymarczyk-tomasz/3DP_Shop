import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { catalogContent } from "@/content/pl/catalog";

const { search } = catalogContent;

export function SearchForm({ query }: { query: string }) {
  return (
    <form action="/szukaj" method="get" role="search" className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <Input
          type="search"
          name="q"
          label={search.label}
          placeholder={search.placeholder}
          defaultValue={query}
          maxLength={100}
          enterKeyHint="search"
        />
      </div>
      <Button type="submit">{search.submit}</Button>
    </form>
  );
}
