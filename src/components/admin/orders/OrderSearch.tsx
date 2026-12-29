"use client";

import type { ReactNode } from "react";
import { ListSearch } from "@/components/admin/ListSearch";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { searchOrders } from "@/lib/admin/order-actions";
import { OrdersTable } from "./OrdersTable";

type OrderSearchProps = { selected?: number; actions?: ReactNode; children: ReactNode };

export function OrderSearch({ selected, ...props }: OrderSearchProps) {
  return (
    <ListSearch
      texts={adminOrdersContent.search}
      search={(phrase) => searchOrders({ phrase })}
      renderRows={(orders) => <OrdersTable orders={orders} selected={selected} />}
      {...props}
    />
  );
}
