import { useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { Card } from "@/components/ui/card";
import { checkApiHealth, healthPath } from "@/lib/api-client";

const states = {
  pending: { label: "Đang kiểm tra kết nối API", color: "text-muted-foreground" },
  error: { label: "Không thể kết nối API", color: "text-destructive" },
  success: { label: "API đã kết nối", color: "text-success" },
};

export function App() {
  const { status } = useQuery({
    queryKey: ["api-health"],
    queryFn: ({ signal }) => checkApiHealth(signal),
    retry: false,
  });
  const state = states[status];

  return (
    <StorefrontLayout>
      <div className="grid items-start gap-10 sm:gap-14 lg:grid-cols-[1.35fr_1fr]">
        <div className="border-l border-primary pl-5 sm:pl-8">
          <h1 className="font-display text-[clamp(2.75rem,7vw,5.5rem)] leading-[0.98] tracking-tight">
            Cửa hàng đang được chuẩn bị.
          </h1>
        </div>

        <section aria-labelledby="health-heading">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-4 bg-muted px-6 py-5">
              <h2 id="health-heading" className="text-base font-semibold">
                Trạng thái kết nối
              </h2>
              <Activity aria-hidden="true" className="size-5 shrink-0 text-primary" />
            </div>
            <div className="border-t border-border px-6 py-6">
              <p role="status" aria-atomic="true" className={`flex items-center gap-3 font-medium ${state.color}`}>
                <span className="size-2 shrink-0 rounded-full bg-current" aria-hidden="true" />
                {state.label}
              </p>
              <code className="mt-3 block break-all text-sm text-muted-foreground">
                GET {healthPath}
              </code>
            </div>
          </Card>
        </section>
      </div>
    </StorefrontLayout>
  );
}
