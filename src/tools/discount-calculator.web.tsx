"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { CalcLayout, NumField, ResultCard, ResultGrid, money, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { stackedDiscount } from "@/lib/utilities/helpers";

export default function DiscountCalculator() {
  const [price, setPrice] = useState("80");
  const [discounts, setDiscounts] = useState(["25"]);
  const [tax, setTax] = useState("0");

  const result = useMemo(() => {
    const base = num(price);
    if (!Number.isFinite(base)) return null;
    const values = discounts.map(num).filter(Number.isFinite);
    const stacked = stackedDiscount(base, values);
    const taxRate = num(tax) || 0;
    return { ...stacked, withTax: stacked.final * (1 + taxRate / 100) };
  }, [price, discounts, tax]);

  useToolStatus(result ? `Sale price ${money(result.final)}` : "Enter a price");

  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Original price" value={price} onChange={setPrice} />
          {discounts.map((discount, index) => (
            <div className="flex items-end gap-2" key={index}>
              <div className="flex-1">
                <NumField
                  label={index === 0 ? "Discount" : "Then an extra"}
                  value={discount}
                  onChange={(value) => setDiscounts((list) => list.map((item, i) => (i === index ? value : item)))}
                  suffix="% off"
                />
              </div>
              {index > 0 && (
                <IconButton
                  icon={X}
                  label="Remove discount"
                  className="mb-1"
                  onClick={() => setDiscounts((list) => list.filter((_, i) => i !== index))}
                />
              )}
            </div>
          ))}
          <Button
            size="sm"
            variant="ghost"
            icon={Plus}
            className="self-start"
            onClick={() => setDiscounts((list) => [...list, "10"])}
            disabled={discounts.length >= 5}
          >
            Stack another discount
          </Button>
          <NumField label="Sales tax" value={tax} onChange={setTax} suffix="%" hint="Optional, applied after discounts." />
        </>
      }
      results={
        <>
          <ResultCard
            primary
            label="You pay"
            value={result ? money(num(tax) ? result.withTax : result.final) : "-"}
            copy={result ? (num(tax) ? result.withTax : result.final).toFixed(2) : undefined}
            sub={result && num(tax) ? `${money(result.final)} before tax` : undefined}
          />
          <ResultGrid>
            <ResultCard label="You save" value={result ? money(result.saved) : "-"} />
            <ResultCard
              label="Effective discount"
              value={result ? `${(100 * result.effective).toFixed(1)}%` : "-"}
              sub={discounts.length > 1 ? "Stacked discounts multiply, they don't add" : undefined}
            />
          </ResultGrid>
        </>
      }
    />
  );
}
