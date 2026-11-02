"use client";

import { Tabs as TabsPrimitive } from "radix-ui";
import type { ReactNode } from "react";

type TabItem = {
  value: string;
  label: string;
  content: ReactNode;
};

type TabsProps = {
  label: string;
  items: TabItem[];
  defaultValue?: string;
};

export function Tabs({ label, items, defaultValue = items[0]?.value }: TabsProps) {
  return (
    <TabsPrimitive.Root defaultValue={defaultValue}>
      <TabsPrimitive.List aria-label={label} className="flex flex-wrap gap-2">
        {items.map((item) => (
          <TabsPrimitive.Trigger
            key={item.value}
            value={item.value}
            className="inline-flex min-h-tap items-center rounded-full border border-border-strong px-5 font-semibold hover:bg-surface-2 data-[state=active]:border-accent data-[state=active]:bg-accent data-[state=active]:text-on-accent"
          >
            {item.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {items.map((item) => (
        <TabsPrimitive.Content key={item.value} value={item.value} className="mt-4">
          {item.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}
