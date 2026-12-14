/**
 * @file DashboardTab.tsx
 * @description Simplified role-based daily workspace.
 */

import type { FC } from 'react'
import type { BranchFilter } from '../../types/orders'
import type { UserRole } from '../../store/userStore'
import { toAppTab, toOrders, type AppNavigationRequest } from '../../config/appNavigation'
import { DashboardHeader } from './DashboardHeader'
import { AdminTodayQueue } from './AdminTodayQueue'
import { OverviewCardsContainer } from './OverviewCardsContainer'
import { OwnerAttentionQueue } from './OwnerAttentionQueue'
import { FloristAssignedOrders } from './FloristAssignedOrders'
import { CourierDeliveryTasks } from './CourierDeliveryTasks'
import { AdminFinishedMetrics } from './AdminFinishedMetrics'
import { AttendancePhotoBoard } from './AttendancePhotoBoard'
import { OperationsIssuesBoard } from './OperationsIssuesBoard'
import { useSettingsStore } from '../../store/settingsStore'
import { PurchaseConfirmationQueue } from '../inventory/PurchaseConfirmationQueue'
import { OperationsSettingsEntry } from './OperationsSettingsEntry'
import { FinanceHomeWork, HrHomeWork } from './HomeWorkCards'
import { RevenueTrendCard } from './RevenueTrendCard'
import { StorefrontAnalyticsCard } from './StorefrontAnalyticsCard'

export interface DashboardTabProps {
  activeBranch: BranchFilter
  userRole: UserRole
  greeting: string
  formattedDate: string
  onNavigate: (target: AppNavigationRequest) => void
  onGoToOrders: () => void
  onGoToFinishedOrders: () => void
}

/**
 * Keeps each role focused on its everyday job instead of rendering the same
 * all-purpose dashboard for everyone. No new workflows are introduced here;
 * this only reorders and removes distracting existing sections.
 */
export const DashboardTab: FC<DashboardTabProps> = ({
  activeBranch,
  userRole,
  greeting,
  formattedDate,
  onNavigate,
  onGoToOrders,
  onGoToFinishedOrders,
}) => {
  const inventoryEnabled = useSettingsStore((state) => state.storeProfile.inventoryEnabled)
  return (
    <section className="space-y-6">
      <DashboardHeader
        activeBranch={activeBranch}
        formattedDate={formattedDate}
        greeting={greeting}
        userRole={userRole}
      />

      {/* Each role sees its own work first. */}
      {userRole === 'owner' && (
        <>
          <OverviewCardsContainer />
          <OwnerAttentionQueue onNavigate={onNavigate} />
          {/* Owner decides, Admin executes: the order queue lives in Orders;
              late orders are counted in the cards above. */}
          {inventoryEnabled && <PurchaseConfirmationQueue hideWhenEmpty />}
          <RevenueTrendCard activeBranch={activeBranch} onOpenRevenue={() => onNavigate(toAppTab('revenue'))} />
          <StorefrontAnalyticsCard />
        </>
      )}

      {/* Admin lands on Orders; this stays only if the Owner opens Today for them. */}
      {userRole === 'admin' && (
        <>
          <AdminTodayQueue
            activeBranch={activeBranch}
            onGoToOrders={onGoToOrders}
            onOpenOrder={(orderNumber) => onNavigate(toOrders({ orderNumber }))}
          />
          <AdminFinishedMetrics activeBranch={activeBranch} onOpenFinishedOrders={onGoToFinishedOrders} />
        </>
      )}

      {userRole === 'florist' && <FloristAssignedOrders onGoToOrders={onGoToOrders} />}

      {/* Manager: own florist work first (only when assigned), then what
          needs attention, then staff attendance. Settings are rarely changed. */}
      {userRole === 'manager' && (
        <>
          <FloristAssignedOrders onGoToOrders={onGoToOrders} hideWhenEmpty />
          <OperationsIssuesBoard />
          <AttendancePhotoBoard />
          <OperationsSettingsEntry />
        </>
      )}

      {userRole === 'courier' && <CourierDeliveryTasks />}

      {/* Finance and HR normally start in their workspace; kept for an Owner-granted Home. */}
      {userRole === 'finance' && (
        <>
          <FinanceHomeWork onNavigate={onNavigate} />
          <PurchaseConfirmationQueue />
        </>
      )}

      {userRole === 'hr' && <HrHomeWork onNavigate={onNavigate} />}
    </section>
  )
}
