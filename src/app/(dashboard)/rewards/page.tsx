import { inventoryAccess } from "@/features/rewards/utils/inventory";
import Link from "next/link";
import { procurementScope } from "@/features/rewards/procurement/access";
import { canOperateFulfillment } from "@/features/rewards/utils/fulfillment";
import { Button } from "@/components/ui/button";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { RewardsHub } from "@/features/rewards/components/rewards-hub";
import { getPublishedBenefits } from "@/features/rewards/queries/get-published-benefits";
import { getFutureBenefitsAdmin } from "@/features/rewards/queries/get-future-benefits-admin";
import { getBenefitTerms } from "@/features/rewards/queries/get-benefit-terms";
import { getMemberBenefitReservations } from "@/features/rewards/queries/get-member-benefit-reservations";
import { getMemberWallet } from "@/features/rewards/queries/get-member-wallet";
import { canAccessRewards } from "@/features/administration/utils/admin-authorization";

export const metadata = {
  title: "Future Benefits & Rewards | Vedam Cohort",
  description:
    "Browse and reserve confirmed future passes, workshop vouchers, and sponsored benefits.",
};

export default async function RewardsPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { user, authResult: auth } = identity;

  if (!canAccessRewards(auth)) {
    redirect("/access-denied");
  }

  const isMember = auth.isStudent || auth.cohortMemberships.length > 0;

  const staffRoles = new Set<string>([
    "rewards_custodian",
    "finance_lead",
    "governance",
    "platform_admin",
  ]);
  const userRoles = auth.activeRoles.map((r) => r.role);
  const canManage = userRoles.some((r) => staffRoles.has(r));
  const hasGlobalRole = (...roles: string[]) =>
    auth.activeRoles.some(
      (grant) =>
        grant.scope_type === "global" &&
        grant.scope_id === null &&
        roles.includes(grant.role),
    );

  // Parallel data fetching
  const [
    walletRes,
    publishedRes,
    adminBenefitsRes,
    termsRes,
    myReservationsRes,
    allReservationsRes,
  ] = await Promise.all([
    getMemberWallet(),
    getPublishedBenefits(),
    canManage ? getFutureBenefitsAdmin() : Promise.resolve({ data: [] }),
    canManage
      ? getBenefitTerms()
      : Promise.resolve({
          approvedTerms: [],
          allTerms: [],
          isD05Resolved: false,
        }),
    getMemberBenefitReservations(user.id),
    canManage ? getMemberBenefitReservations() : Promise.resolve({ data: [] }),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {inventoryAccess(auth).manage && (
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link href="/rewards/inventory">Merchandise inventory</Link>
          </Button>
        )}
        {procurementScope(auth) && (
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link href="/rewards/procurement">Budgets and quotes</Link>
          </Button>
        )}
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link href="/rewards/wallet">My wallet &amp; history</Link>
        </Button>
      </div>
      <RewardsHub
        wallet={walletRes.data}
        publishedBenefits={publishedRes.data}
        allBenefits={adminBenefitsRes.data}
        approvedTerms={termsRes.approvedTerms}
        allTerms={termsRes.allTerms}
        viewerId={user.id}
        canDraftTerms={hasGlobalRole(
          "rewards_custodian",
          "finance_lead",
          "platform_admin",
          "governance",
        )}
        canApproveTerms={hasGlobalRole(
          "governance",
          "finance_lead",
          "platform_admin",
        )}
        canReleaseBenefit={hasGlobalRole("rewards_custodian")}
        canRefundBenefit={hasGlobalRole("finance_lead")}
        memberReservations={myReservationsRes.data}
        allReservations={allReservationsRes.data}
        isD05Resolved={termsRes.isD05Resolved}
        canManage={canManage}
        canFulfill={canOperateFulfillment(auth)}
        isMember={isMember}
      />
    </div>
  );
}
