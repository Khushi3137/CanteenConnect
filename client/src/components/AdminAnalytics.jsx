import React, { useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  IndianRupee,
  PieChart,
  AlertCircle,
} from 'lucide-react';

const RANGE_OPTIONS = [
  { key: 'all', label: 'All Time' },
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: 'custom', label: 'Custom Range' },
];

const STATUS_BAR_COLORS = {
  Placed: 'bg-blue-500',
  Accepted: 'bg-cyan-500',
  Preparing: 'bg-amber-500',
  'Ready for Pickup': 'bg-emerald-500',
  Completed: 'bg-green-600',
  Cancelled: 'bg-slate-400',
  Rejected: 'bg-rose-500',
};

const AdminAnalytics = ({
  stats,
  analytics,
  filterState,
  onFilterChange,
  loadingFilter,
}) => {
  const [customStart, setCustomStart] = useState(filterState.startDate || '');
  const [customEnd, setCustomEnd] = useState(filterState.endDate || '');
  const [dateError, setDateError] = useState('');

  const dailyStats = analytics?.dailyStats || [];
  const statusDistribution = analytics?.statusDistribution || [];
  const topFoodItems = analytics?.topFoodItems || [];

  const totalOrders = stats?.totalOrders ?? 0;
  const completedOrders = stats?.completedOrders ?? 0;
  const activeOrders = stats?.activeOrders ?? 0;
  const confirmedRevenue = stats?.confirmedRevenue ?? 0;
  const completionRate =
    totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) : 0;

  const maxDailyOrders = Math.max(
    1,
    ...dailyStats.map((d) => d.totalOrders || 0)
  );
  const maxItemQty = Math.max(
    1,
    ...topFoodItems.map((item) => item.totalQuantity || 0)
  );
  const hasAnyDailyOrders = dailyStats.some((d) => d.totalOrders > 0);

  const handleRangeClick = (rangeKey) => {
    setDateError('');
    if (rangeKey === 'custom') {
      onFilterChange({
        range: 'custom',
        startDate: customStart,
        endDate: customEnd,
        skipFetch: !customStart || !customEnd,
      });
      return;
    }
    onFilterChange({ range: rangeKey, startDate: '', endDate: '' });
  };

  const handleApplyCustomDates = (e) => {
    e.preventDefault();
    setDateError('');
    if (!customStart || !customEnd) {
      setDateError('Please select both start and end dates.');
      return;
    }
    if (customStart > customEnd) {
      setDateError('Start date cannot be after end date.');
      return;
    }
    onFilterChange({
      range: 'custom',
      startDate: customStart,
      endDate: customEnd,
    });
  };

  return (
    <div className="space-y-6">
      {/* Analytics Header & Date Filters */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-orange-600" />
              <span>Canteen Performance Analytics</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Calculated directly from live MongoDB order and payment records
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                disabled={loadingFilter}
                onClick={() => handleRangeClick(opt.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                  filterState.range === opt.key
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filterState.range === 'custom' && (
          <form
            onSubmit={handleApplyCustomDates}
            className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-end gap-3"
          >
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                End Date
              </label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <button
              type="submit"
              disabled={loadingFilter}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition disabled:opacity-50 flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Apply Dates</span>
            </button>
            {dateError && (
              <span className="text-xs font-semibold text-rose-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {dateError}
              </span>
            )}
          </form>
        )}

        {/* Analytics Summary Cards for Selected Range */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/70 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Orders
              </span>
              <p className="text-2xl font-black text-slate-900 mt-1">
                {totalOrders}
              </p>
              <span className="text-[11px] text-slate-500">
                In selected period
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
              <ClipboardList className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/70 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Completed Orders
              </span>
              <p className="text-2xl font-black text-green-700 mt-1">
                {completedOrders}
              </p>
              <span className="text-[11px] text-slate-500">
                {completionRate}% completion rate
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-green-100 text-green-700 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/70 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pending & Active
              </span>
              <p className="text-2xl font-black text-amber-600 mt-1">
                {activeOrders}
              </p>
              <span className="text-[11px] text-slate-500">
                Pending: {stats?.pendingOrders ?? 0} • Prep/Ready:{' '}
                {(stats?.preparingOrders ?? 0) + (stats?.readyOrders ?? 0)}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/70 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Confirmed Revenue
              </span>
              <p className="text-2xl font-black text-emerald-700 mt-1">
                ₹{confirmedRevenue}
              </p>
              <span className="text-[11px] text-slate-500">
                From {stats?.paidOrdersCount ?? 0} Paid orders only
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Daily Order Statistics Chart */}
        <div className="lg:col-span-2 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Daily Order Statistics
              </h3>
              <p className="text-xs text-slate-400">
                Daily order volume vs. completed orders and paid revenue
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-orange-500 inline-block" />
                Total
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                Completed
              </span>
            </div>
          </div>

          {!hasAnyDailyOrders ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center text-slate-400">
              <BarChart3 className="w-10 h-10 mb-2 opacity-40" />
              <p className="text-xs font-semibold text-slate-500">
                No orders recorded for this date window
              </p>
              <p className="text-[11px] mt-0.5">
                Try selecting a wider range or wait for new student orders.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div
                className="flex items-end gap-2 sm:gap-3 h-52 pt-6 px-2 border-b border-slate-200"
                style={{ minWidth: dailyStats.length > 10 ? `${dailyStats.length * 44}px` : '100%' }}
              >
                {dailyStats.map((day) => {
                  const totalHeightPct = Math.round(
                    (day.totalOrders / maxDailyOrders) * 100
                  );
                  const completedHeightPct = Math.round(
                    (day.completedOrders / maxDailyOrders) * 100
                  );
                  return (
                    <div
                      key={day.dateKey}
                      className="flex-1 flex flex-col items-center h-full justify-end group"
                      title={`${day.label}: ${day.totalOrders} orders (${day.completedOrders} completed), ₹${day.paidRevenue} paid`}
                    >
                      <span className="text-[10px] font-bold text-slate-600 mb-1">
                        {day.totalOrders > 0 ? day.totalOrders : ''}
                      </span>
                      <div className="w-full max-w-[38px] flex items-end justify-center gap-1 h-36">
                        <div
                          className="w-3 sm:w-4 bg-orange-500 rounded-t-md transition-all duration-300 group-hover:bg-orange-600"
                          style={{
                            height: `${day.totalOrders > 0 ? Math.max(8, totalHeightPct) : 0}%`,
                          }}
                        />
                        <div
                          className="w-3 sm:w-4 bg-emerald-500 rounded-t-md transition-all duration-300 group-hover:bg-emerald-600"
                          style={{
                            height: `${day.completedOrders > 0 ? Math.max(8, completedHeightPct) : 0}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 mt-2 whitespace-nowrap">
                        {day.label}
                      </span>
                      <span className="text-[9px] text-emerald-700 font-bold">
                        {day.paidRevenue > 0 ? `₹${day.paidRevenue}` : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Order Status Distribution Chart */}
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-orange-600" />
              <span>Order Status Distribution</span>
            </h3>
            <p className="text-xs text-slate-400">
              Breakdown across workflow stages
            </p>
          </div>

          {totalOrders === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center text-slate-400">
              <PieChart className="w-10 h-10 mb-2 opacity-40" />
              <p className="text-xs font-semibold text-slate-500">
                No order status data available
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Stacked proportional bar */}
              <div className="h-3.5 w-full rounded-full overflow-hidden bg-slate-100 flex">
                {statusDistribution
                  .filter((item) => item.count > 0)
                  .map((item) => (
                    <div
                      key={item.status}
                      className={`${STATUS_BAR_COLORS[item.status] || 'bg-slate-400'} h-full transition-all duration-300`}
                      style={{ width: `${item.percentage}%` }}
                      title={`${item.status}: ${item.count} (${item.percentage}%)`}
                    />
                  ))}
              </div>

              <div className="space-y-2.5">
                {statusDistribution.map((item) => (
                  <div key={item.status} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-semibold text-slate-700">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            STATUS_BAR_COLORS[item.status] || 'bg-slate-400'
                          }`}
                        />
                        {item.status}
                      </span>
                      <span className="font-bold text-slate-900">
                        {item.count}{' '}
                        <span className="text-slate-400 font-medium">
                          ({item.percentage}%)
                        </span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Most Frequently Ordered Food Items */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-600" />
              <span>Most Frequently Ordered Food Items</span>
            </h3>
            <p className="text-xs text-slate-400">
              Top dishes ranked by total units ordered (excludes cancelled & rejected orders)
            </p>
          </div>
        </div>

        {topFoodItems.length === 0 ? (
          <div className="py-10 text-center text-slate-400">
            <p className="text-xs font-semibold text-slate-500">
              No ordered food items found in this date range
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {topFoodItems.map((item, idx) => {
              const widthPct = Math.round((item.totalQuantity / maxItemQty) * 100);
              return (
                <div key={item.name + idx} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-orange-50 text-orange-700 font-extrabold text-[11px] flex items-center justify-center">
                        #{idx + 1}
                      </span>
                      <span className="font-bold text-slate-900">{item.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-black text-slate-900">
                        {item.totalQuantity} units
                      </span>
                      <span className="text-slate-400 ml-2">
                        ({item.orderCount} {item.orderCount === 1 ? 'order' : 'orders'} • ₹{item.revenue})
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(4, widthPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminAnalytics;
