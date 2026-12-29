"use client";

import type { ReactNode } from "react";
import { ListSearch } from "@/components/admin/ListSearch";
import { adminCustomersContent } from "@/content/pl/admin-customers";
import { searchCustomers } from "@/lib/admin/customer-actions";
import { CustomersTable } from "./CustomersTable";

export function CustomerSearch({ children }: { children: ReactNode }) {
  return (
    <ListSearch
      texts={adminCustomersContent.search}
      search={(phrase) => searchCustomers({ phrase })}
      renderRows={(customers) => <CustomersTable customers={customers} />}
    >
      {children}
    </ListSearch>
  );
}
