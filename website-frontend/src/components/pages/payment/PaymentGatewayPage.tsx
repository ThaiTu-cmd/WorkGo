"use client";

import TopUpPanel from "@/features/finance/TopUpPanel";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";

export type PageProps = {
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
  onShowToast: (message: string) => void;
  params?: CatalogFilterParams;
  onTrackTopUp?: (id?: string) => void;
};

export default function PaymentGatewayPage({ params, onTrackTopUp }: PageProps) {
  return <TopUpPanel initialAmount={params?.amount == null ? undefined : String(params.amount)}
    initialTopUpId={params?.topUpId} onTrackTopUp={onTrackTopUp} />;
}
