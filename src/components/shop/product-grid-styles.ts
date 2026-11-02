// Each card spans four shared rows (photo, name, price, Omnibus note), so prices line up across a
// row even when only one card has the note. The row gap stays zero and the items carry the space.
export const productGridClasses = "grid grid-cols-2 gap-x-4 lg:grid-cols-4";
export const productGridItemClasses =
  "row-span-4 mb-4 grid grid-cols-[minmax(0,1fr)] grid-rows-subgrid";
