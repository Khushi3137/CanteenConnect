import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Eye,
  X,
  RefreshCw,
  AlertCircle,
  Clock,
  Banknote,
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import StatusBadge from '../../components/StatusBadge';
import PaymentBadge from '../../components/PaymentBadge';
import ConfirmationModal from '../../components/ConfirmationModal';
import LoadingSpinner from '../../components/LoadingSpinner';
import {
  ALL_ORDER_STATUSES,
  PAYMENT_STATUS_FILTERS,
  getAdminTransitionsForStatus,
  getOrderStatusReason,
  canConfirmCashPayment,
  formatOrderPickupTime,
} from '../../utils/orderStatus';

const AdminOrders = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null); // For detail modal
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingTransition, setPendingTransition] = useState(null);
  const [transitionReason, setTransitionReason] = useState('');
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState(null);

  const fetchOrders = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      try {
        const params = {};
        if (statusFilter !== 'All') params.status = statusFilter;
        if (paymentFilter !== 'All') params.paymentStatus = paymentFilter;
        if (searchTerm.trim()) params.search = searchTerm.trim();

        const res = await adminService.getAllOrders(params);
        if (res.success) {
          setOrders(res.data);
          setSelectedOrder((prev) => {
            if (!prev) return null;
            return res.data.find((ord) => ord._id === prev._id) || prev;
          });
        }
      } catch (err) {
        console.error('Error fetching admin orders:', err);
        setErrorMessage(
          err.response?.data?.message || 'Failed to load orders.'
        );
      } finally {
        setLoading(false);
        if (isManual) setRefreshing(false);
      }
    },
    [statusFilter, paymentFilter, searchTerm]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchOrders();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchOrders]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchOrders();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchOrders]);

  const executeStatusUpdate = async (orderId, newStatus, reason = '') => {
    setUpdatingOrderId(orderId);
    setErrorMessage('');
    try {
      const res = await adminService.updateOrderStatus(orderId, newStatus, reason);
      if (res.success) {
        setStatusMessage(res.message || `Order updated to "${newStatus}"`);
        setTimeout(() => setStatusMessage(''), 3000);
        if (selectedOrder && selectedOrder._id === orderId) {
          setSelectedOrder(res.data);
        }
        await fetchOrders();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update order status.';
      setErrorMessage(msg);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleTransitionClick = (order, transition) => {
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
        setStatusMessage(
          `Cash payment confirmed as Paid for #${pendingPaymentOrder.orderId}`
        );
        setTimeout(() => setStatusMessage(''), 3000);
        if (selectedOrder && selectedOrder._id === pendingPaymentOrder._id) {
          setSelectedOrder(res.data);
        }
        setPendingPaymentOrder(null);
        await fetchOrders();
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
    return <LoadingSpinner message="Loading canteen orders ledger..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Order Management 📋
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Filter, search, review details, and transition order workflow statuses
          </p>
        </div>

        <button
          onClick={() => fetchOrders(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold shadow-sm transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-orange-600' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh Orders'}</span>
        </button>
      </div>

      {statusMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold">
          ✓ {statusMessage}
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

      {/* Search & Status Filters */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by Order ID (e.g. ORD-2026...), Student Name, or Student ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 transition"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {ALL_ORDER_STATUSES.map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
            <span className="text-[11px] font-bold text-slate-500 px-2">
              Payment:
            </span>
            {PAYMENT_STATUS_FILTERS.map((pst) => (
              <button
                key={pst}
                onClick={() => setPaymentFilter(pst)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  paymentFilter === pst
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {pst}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {orders.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            No orders found matching the filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-3.5 px-4 sm:px-6">Order ID</th>
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Pickup Time</th>
                  <th className="py-3.5 px-4">Items Summary</th>
                  <th className="py-3.5 px-4">Amount</th>
                  <th className="py-3.5 px-4">Order Status</th>
                  <th className="py-3.5 px-4">Payment Status</th>
                  <th className="py-3.5 px-4">Order & Payment Actions</th>
                  <th className="py-3.5 px-4 sm:px-6 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {orders.map((order) => (
                  <tr key={order._id} className="hover:bg-slate-50/50 transition">
                    <td className="py-4 px-4 sm:px-6 font-bold text-slate-900">
                      <div>{order.orderId}</div>
                      <div className="text-[10px] text-slate-400 font-normal">
                        {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })},{' '}
                        {new Date(order.createdAt).toLocaleDateString()}
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-bold text-slate-800">
                        {order.userId?.name || 'Unknown Student'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {order.userId?.studentId ? `ID: ${order.userId.studentId}` : order.userId?.email}
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          order.pickupType === 'Scheduled'
                            ? 'bg-orange-50 text-orange-700 border border-orange-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {formatOrderPickupTime(order)}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-slate-700 max-w-xs truncate">
                      {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="font-black text-slate-900">₹{order.totalAmount}</div>
                      <div className="text-[10px] text-slate-400">
                        {order.paymentMethod || 'Cash on Pickup'}
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <StatusBadge status={order.orderStatus} size="sm" />
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <PaymentBadge status={order.paymentStatus} size="sm" />
                    </td>

                    {/* Step Transitions + Payment Confirmation */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      {(() => {
                        const transitions = getAdminTransitionsForStatus(order.orderStatus);
                        const canPay = canConfirmCashPayment(order);
                        if (transitions.length === 0 && !canPay) {
                          return (
                            <span className="text-[11px] text-slate-400 font-medium italic">
                              No further action
                            </span>
                          );
                        }
                        return (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {transitions.map((t) => (
                              <button
                                key={t.status}
                                type="button"
                                disabled={updatingOrderId === order._id}
                                onClick={() => handleTransitionClick(order, t)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition disabled:opacity-50 ${t.buttonClass}`}
                              >
                                {t.shortLabel}
                              </button>
                            ))}
                            {canPay && (
                              <button
                                type="button"
                                disabled={updatingOrderId === order._id}
                                onClick={() => setPendingPaymentOrder(order)}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition disabled:opacity-50"
                              >
                                Confirm Paid
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    <td className="py-4 px-4 sm:px-6 text-right whitespace-nowrap">
                      <button
                        onClick={() => setSelectedOrder(order)}
                        className="p-1.5 text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition"
                        title="View Full Order Details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setSelectedOrder(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 flex-wrap pr-8">
              <h3 className="text-xl font-black text-slate-900">
                Order #{selectedOrder.orderId}
              </h3>
              <StatusBadge status={selectedOrder.orderStatus} size="sm" />
              <PaymentBadge status={selectedOrder.paymentStatus} showPrefix size="sm" />
            </div>

            <p className="text-xs text-slate-400 mt-1">
              Placed on {new Date(selectedOrder.createdAt).toLocaleString()}
            </p>

            <div className="mt-5 space-y-4">
              {/* Student details */}
              <div className="p-3.5 bg-slate-50 rounded-2xl space-y-1 text-xs">
                <span className="text-slate-400 uppercase font-bold tracking-wider text-[10px] block">
                  Customer
                </span>
                <p className="font-bold text-slate-900">
                  {selectedOrder.userId?.name} ({selectedOrder.userId?.studentId || 'No ID'})
                </p>
                <p className="text-slate-500">{selectedOrder.userId?.email}</p>
                <p className="text-orange-700 font-semibold pt-1">
                  Pickup Time: {formatOrderPickupTime(selectedOrder)}
                </p>
                {selectedOrder.notes && (
                  <p className="text-amber-800 bg-amber-50 p-2 rounded-lg mt-2 text-[11px] font-medium">
                    Student Note: {selectedOrder.notes}
                  </p>
                )}
                {getOrderStatusReason(selectedOrder) && (
                  <p className="text-rose-800 bg-rose-50 p-2 rounded-lg mt-2 text-[11px] font-medium">
                    Status Reason: {getOrderStatusReason(selectedOrder)}
                  </p>
                )}
              </div>

              {/* Items breakdown */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Items Breakdown
                </h4>
                <div className="divide-y divide-slate-100 border-y border-slate-100">
                  {selectedOrder.items.map((item, idx) => (
                    <div key={idx} className="py-2.5 flex justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-800">{item.name}</span>
                        <span className="text-slate-400 block">
                          ₹{item.price} × {item.quantity}
                        </span>
                      </div>
                      <span className="font-black text-slate-900">
                        ₹{item.subtotal}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 flex justify-between items-baseline font-bold text-xs">
                  <span className="text-slate-600">Total Order Amount</span>
                  <span className="text-orange-600 text-lg font-black">
                    ₹{selectedOrder.totalAmount}
                  </span>
                </div>
              </div>

              {/* Status History Log */}
              {selectedOrder.statusHistory?.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Status Timeline
                  </h4>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                    {selectedOrder.statusHistory.map((entry, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-[11px] text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-lg"
                      >
                        <span className="font-bold text-slate-800">
                          {entry.status}
                          {entry.note ? ` — ${entry.note}` : ''}
                        </span>
                        <span className="text-slate-400 shrink-0 ml-2">
                          {new Date(entry.changedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Separate Payment Status & Confirmation Section */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 uppercase font-bold tracking-wider text-[10px] flex items-center gap-1.5">
                    <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                    Payment Details
                  </span>
                  <PaymentBadge status={selectedOrder.paymentStatus} size="sm" />
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Method: <strong className="text-slate-800">{selectedOrder.paymentMethod || 'Cash on Pickup'}</strong></span>
                  {selectedOrder.paidAt && (
                    <span className="text-[11px] text-emerald-700">
                      Paid on {new Date(selectedOrder.paidAt).toLocaleString()}
                    </span>
                  )}
                </div>
                {canConfirmCashPayment(selectedOrder) && (
                  <button
                    type="button"
                    disabled={updatingOrderId === selectedOrder._id}
                    onClick={() => setPendingPaymentOrder(selectedOrder)}
                    className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition disabled:opacity-50"
                  >
                    Confirm Cash Payment Received (₹{selectedOrder.totalAmount})
                  </button>
                )}
              </div>

              {/* Valid Next Transitions Only */}
              <div className="pt-3 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Next Allowed Order Status
                </label>
                {(() => {
                  const transitions = getAdminTransitionsForStatus(
                    selectedOrder.orderStatus
                  );
                  if (transitions.length === 0) {
                    return (
                      <p className="text-xs text-slate-400 italic">
                        Order is in terminal state "{selectedOrder.orderStatus}" and cannot be changed further.
                      </p>
                    );
                  }
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {transitions.map((t) => (
                        <button
                          key={t.status}
                          type="button"
                          disabled={updatingOrderId === selectedOrder._id}
                          onClick={() => handleTransitionClick(selectedOrder, t)}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold transition disabled:opacity-50 ${t.buttonClass}`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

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

export default AdminOrders;
