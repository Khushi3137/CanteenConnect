import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { 
  ClipboardList, 
  Clock, 
  ChefHat, 
  PackageCheck, 
  CheckCircle2, 
  UtensilsCrossed, 
  TrendingUp, 
  ArrowRight, 
  RefreshCw,
  AlertCircle,
  Plus
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import StatusBadge from '../../components/StatusBadge';
import PaymentBadge from '../../components/PaymentBadge';
import ConfirmationModal from '../../components/ConfirmationModal';
import LoadingSpinner from '../../components/LoadingSpinner';
import AdminAnalytics from '../../components/AdminAnalytics';
import {
  getAdminTransitionsForStatus,
  canConfirmCashPayment,
  formatOrderPickupTime,
} from '../../utils/orderStatus';

const AdminDashboard = () => {
  const [stats, setStats] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [filterState, setFilterState] = useState({
    range: 'all',
    startDate: '',
    endDate: '',
  });
  const [loading, setLoading] = useState(true);
  const [loadingFilter, setLoadingFilter] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [actionSuccess, setActionSuccess] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingTransition, setPendingTransition] = useState(null);
  const [transitionReason, setTransitionReason] = useState('');
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState(null);

  const fetchDashboardData = useCallback(
    async ({ isManual = false, overrideFilter = null } = {}) => {
      if (isManual) setRefreshing(true);
      const activeFilter = overrideFilter || filterState;
      const params = { range: activeFilter.range || 'all' };
      if (
        activeFilter.range === 'custom' &&
        activeFilter.startDate &&
        activeFilter.endDate
      ) {
        params.startDate = activeFilter.startDate;
        params.endDate = activeFilter.endDate;
      } else if (activeFilter.range === 'custom') {
        params.range = 'all';
      }

      try {
        const res = await adminService.getDashboardStats(params);
        if (res.success) {
          setStats(res.stats);
          setAnalytics(res.analytics);
          setRecentOrders(res.recentOrders);
        }
      } catch (err) {
        console.error('Error fetching admin dashboard stats:', err);
        setErrorMessage(
          err.response?.data?.message || 'Failed to load dashboard data.'
        );
      } finally {
        setLoading(false);
        setLoadingFilter(false);
        if (isManual) setRefreshing(false);
      }
    },
    [filterState]
  );

  useEffect(() => {
    fetchDashboardData();
    // Auto refresh every 15s so admin sees incoming orders
    const timer = setInterval(() => {
      fetchDashboardData();
    }, 15000);
    return () => clearInterval(timer);
  }, [fetchDashboardData]);

  const handleAnalyticsFilterChange = (nextFilter) => {
    const { skipFetch, ...cleanFilter } = nextFilter;
    setFilterState(cleanFilter);
    if (!skipFetch) {
      setLoadingFilter(true);
      fetchDashboardData({ overrideFilter: cleanFilter });
    }
  };

  const executeStatusUpdate = async (orderId, newStatus, reason = '') => {
    setUpdatingOrderId(orderId);
    setErrorMessage('');
    try {
      const res = await adminService.updateOrderStatus(orderId, newStatus, reason);
      if (res.success) {
        setActionSuccess(res.message || `Order updated to "${newStatus}"`);
        setTimeout(() => setActionSuccess(''), 3000);
        await fetchDashboardData();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update order status.';
      setErrorMessage(msg);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleQuickAction = (order, transition) => {
    if (transition.isDestructive) {
      setPendingTransition({ order, transition });
      setTransitionReason('');
      return;
    }
    executeStatusUpdate(order._id, transition.status);
  };

  const handleConfirmDestructiveTransition = async () => {
    if (!pendingTransition) return;
    const { order, transition } = pendingTransition;
    await executeStatusUpdate(order._id, transition.status, transitionReason.trim());
    setPendingTransition(null);
    setTransitionReason('');
  };

  const handleConfirmPayment = async () => {
    if (!pendingPaymentOrder) return;
    setUpdatingOrderId(pendingPaymentOrder._id);
    setErrorMessage('');
    try {
      const res = await adminService.updateOrderPaymentStatus(
        pendingPaymentOrder._id,
        'Paid'
      );
      if (res.success) {
        setActionSuccess(
          `Cash payment confirmed as Paid for #${pendingPaymentOrder.orderId}`
        );
        setTimeout(() => setActionSuccess(''), 3000);
        setPendingPaymentOrder(null);
        await fetchDashboardData();
      }
    } catch (err) {
      const msg =
        err.response?.data?.message || 'Failed to confirm cash payment.';
      setErrorMessage(msg);
      setPendingPaymentOrder(null);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  if (loading) {
    return <LoadingSpinner message="Calculating dashboard statistics..." />;
  }

  const statCards = [
    {
      title: 'Orders Today',
      value: stats?.totalOrdersToday ?? 0,
      sub: 'All orders placed today',
      icon: ClipboardList,
      color: 'bg-blue-50 text-blue-600 border-blue-100',
    },
    {
      title: 'Pending Queue',
      value: stats?.pendingOrders ?? 0,
      sub: `Placed: ${stats?.placedOrders ?? 0} • Accepted: ${stats?.acceptedOrders ?? 0}`,
      icon: Clock,
      color: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    },
    {
      title: 'In Preparation',
      value: stats?.preparingOrders ?? 0,
      sub: 'Kitchen currently cooking',
      icon: ChefHat,
      color: 'bg-amber-50 text-amber-600 border-amber-100',
    },
    {
      title: 'Ready for Pickup',
      value: stats?.readyOrders ?? 0,
      sub: 'Waiting at Counter #2',
      icon: PackageCheck,
      color: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    },
    {
      title: 'Completed Orders',
      value: stats?.completedOrders ?? 0,
      sub: `Cancelled: ${stats?.cancelledOrders ?? 0} • Rejected: ${stats?.rejectedOrders ?? 0}`,
      icon: CheckCircle2,
      color: 'bg-green-50 text-green-600 border-green-100',
    },
    {
      title: 'Menu Items',
      value: `${stats?.availableFoodItems ?? 0} / ${stats?.totalFoodItems ?? 0}`,
      sub: 'Available / Total items',
      icon: UtensilsCrossed,
      color: 'bg-purple-50 text-purple-600 border-purple-100',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Kitchen & Canteen Overview 📊
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time orders queue, preparation status, and inventory metrics
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchDashboardData({ isManual: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold shadow-sm transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-orange-600' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <Link
            to="/admin/menu"
            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-600/20 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Food Item</span>
          </Link>
        </div>
      </div>

      {actionSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold">
          ✓ {actionSuccess}
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage('')}
            className="text-rose-600 hover:text-rose-900 font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              className={`p-4 rounded-2xl border ${card.color} flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {card.title}
                </span>
                <Icon className="w-4 h-4 opacity-80" />
              </div>
              <div className="mt-3">
                <span className="text-2xl font-black text-slate-900">{card.value}</span>
                <p className="text-[10px] text-slate-500 mt-0.5 truncate">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Revenue & Payment Snapshot */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Today's Cash Collected
            </p>
            <h3 className="text-2xl font-black text-emerald-700 mt-1">
              ₹{stats?.todayRevenue ?? 0}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Confirmed Paid orders today
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xl">
            ₹
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Pending Cash Collection
            </p>
            <h3 className="text-2xl font-black text-amber-600 mt-1">
              ₹{stats?.pendingPaymentAmount ?? 0}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Pending: {stats?.pendingPaymentCount ?? 0} • Paid: {stats?.paidOrdersCount ?? 0}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Total Confirmed Revenue
            </p>
            <h3 className="text-2xl font-black text-orange-600 mt-1">
              ₹{stats?.confirmedRevenue ?? stats?.totalRevenue ?? 0}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Strictly from genuinely Paid orders
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center font-bold text-xl">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Analytics Section: Charts, Top Items, Status Distribution, Date Filters */}
      <AdminAnalytics
        stats={stats}
        analytics={analytics}
        filterState={filterState}
        onFilterChange={handleAnalyticsFilterChange}
        loadingFilter={loadingFilter}
      />

      {/* Recent Orders Section with Quick Status Transition */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Recent Live Orders
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Incoming orders needing preparation and status changes
            </p>
          </div>
          <Link
            to="/admin/orders"
            className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1"
          >
            <span>View All Orders</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            No orders placed yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4 sm:px-6">Order ID</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Pickup Time</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Total</th>
                  <th className="py-3 px-4">Order Status</th>
                  <th className="py-3 px-4">Payment Status</th>
                  <th className="py-3 px-4 sm:px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {recentOrders.map((ord) => (
                  <tr key={ord._id} className="hover:bg-slate-50/50 transition">
                    <td className="py-3.5 px-4 sm:px-6 font-bold text-slate-900">
                      {ord.orderId}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-800">{ord.userId?.name || 'Student'}</div>
                      <div className="text-[10px] text-slate-400">{ord.userId?.studentId || ord.userId?.email}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          ord.pickupType === 'Scheduled'
                            ? 'bg-orange-50 text-orange-700 border border-orange-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {formatOrderPickupTime(ord)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">
                      {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </td>
                    <td className="py-3.5 px-4 font-black text-slate-900 whitespace-nowrap">
                      ₹{ord.totalAmount}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={ord.orderStatus} size="sm" />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <PaymentBadge status={ord.paymentStatus} size="sm" />
                        <span className="text-[10px] text-slate-400">
                          {ord.paymentMethod || 'Cash on Pickup'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 sm:px-6 text-right whitespace-nowrap">
                      {(() => {
                        const transitions = getAdminTransitionsForStatus(ord.orderStatus);
                        const canPay = canConfirmCashPayment(ord);
                        if (transitions.length === 0 && !canPay) {
                          return (
                            <span className="text-[11px] text-slate-400 font-medium">
                              Closed
                            </span>
                          );
                        }
                        return (
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {transitions.map((t) => (
                              <button
                                key={t.status}
                                type="button"
                                disabled={updatingOrderId === ord._id}
                                onClick={() => handleQuickAction(ord, t)}
                                className={`px-2.5 py-1 font-bold rounded-lg text-[11px] transition disabled:opacity-50 ${t.quickButtonClass}`}
                              >
                                {t.shortLabel}
                              </button>
                            ))}
                            {canPay && (
                              <button
                                type="button"
                                disabled={updatingOrderId === ord._id}
                                onClick={() => setPendingPaymentOrder(ord)}
                                className="px-2.5 py-1 font-bold rounded-lg text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition disabled:opacity-50"
                              >
                                Confirm Paid
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmationModal
        isOpen={!!pendingPaymentOrder}
        title="Confirm Cash Payment Received?"
        message={`Confirm that ₹${pendingPaymentOrder?.totalAmount ?? 0} in cash has been received for order #${pendingPaymentOrder?.orderId}?`}
        confirmText="Confirm Cash Paid"
        cancelText="Not Yet"
        isDanger={false}
        isLoading={!!updatingOrderId}
        onConfirm={handleConfirmPayment}
        onCancel={() => setPendingPaymentOrder(null)}
      />

      <ConfirmationModal
        isOpen={!!pendingTransition}
        title={
          pendingTransition?.transition.status === 'Rejected'
            ? 'Reject This Order?'
            : 'Cancel This Order?'
        }
        message={`Are you sure you want to mark order #${pendingTransition?.order.orderId} as ${pendingTransition?.transition.status}?`}
        confirmText={pendingTransition?.transition.label || 'Confirm'}
        cancelText="Keep Order"
        isDanger={true}
        isLoading={!!updatingOrderId}
        onConfirm={handleConfirmDestructiveTransition}
        onCancel={() => {
          setPendingTransition(null);
          setTransitionReason('');
        }}
      >
        <label className="block text-xs font-bold text-slate-700 mb-1">
          Reason (Optional)
        </label>
        <input
          type="text"
          value={transitionReason}
          onChange={(e) => setTransitionReason(e.target.value)}
          placeholder="e.g., Item out of stock / Kitchen closing"
          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
      </ConfirmationModal>
    </div>
  );
};

export default AdminDashboard;
