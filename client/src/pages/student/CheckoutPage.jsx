import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  ShoppingBag, 
  MapPin, 
  Banknote, 
  Clock, 
  Calendar,
  FileText, 
  CheckCircle2, 
  AlertCircle,
  ArrowLeft
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { orderService } from '../../services/orderService';
import { foodService } from '../../services/foodService';
import { isPositiveInteger, MAX_ORDER_QUANTITY } from '../../utils/validators';

const CheckoutPage = () => {
  const { cartItems, cartTotal, clearCart, syncCartWithMenu } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [notes, setNotes] = useState('');
  const [pickupType, setPickupType] = useState('Immediate'); // 'Immediate' | 'Scheduled'
  const [pickupDays, setPickupDays] = useState([]);
  const [operatingHours, setOperatingHours] = useState({
    weekdays: '8:00 AM - 6:00 PM',
    saturday: '8:30 AM - 3:00 PM',
    sunday: 'Closed',
  });
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [slotsError, setSlotsError] = useState('');
  const [selectedDayKey, setSelectedDayKey] = useState('');
  const [selectedSlotIso, setSelectedSlotIso] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Load valid pickup time slots from backend based on canteen operating hours
  useEffect(() => {
    const loadPickupSlots = async () => {
      setSlotsLoading(true);
      setSlotsError('');
      try {
        const res = await orderService.getPickupSlots();
        if (res.success) {
          if (res.operatingHours) setOperatingHours(res.operatingHours);
          const days = res.days || [];
          setPickupDays(days);
          if (days.length > 0 && days[0].slots?.length > 0) {
            setSelectedDayKey(days[0].dateKey);
            setSelectedSlotIso(days[0].slots[0].iso);
          }
        }
      } catch (err) {
        console.error('Failed to load pickup slots:', err);
        setSlotsError('Could not load scheduled pickup slots right now.');
      } finally {
        setSlotsLoading(false);
      }
    };

    loadPickupSlots();
  }, []);

  const activeDay = pickupDays.find((d) => d.dateKey === selectedDayKey) || pickupDays[0] || null;
  const selectedSlotObj =
    pickupDays
      .flatMap((d) => d.slots)
      .find((s) => s.iso === selectedSlotIso) || null;
  const pickupDisplayLabel =
    pickupType === 'Scheduled'
      ? selectedSlotObj?.fullLabel || 'Select a pickup slot'
      : 'Immediate Preparation';

  // The cart is persisted in localStorage. Sync with the live menu so stale
  // prices or unavailable items are resolved before an order is submitted.
  useEffect(() => {
    if (cartItems.length === 0) return;
    const validateCartItems = async () => {
      try {
        const res = await foodService.getFoodItems();
        if (!res.success) return;

        const { removedNames, priceUpdated } = syncCartWithMenu(res.data);
        if (removedNames.length > 0) {
          setErrorMessage(
            `${removedNames.join(', ')} ${removedNames.length === 1 ? 'is' : 'are'} no longer available and ${removedNames.length === 1 ? 'has' : 'have'} been removed from your cart.`
          );
        } else if (priceUpdated) {
          setErrorMessage('Item prices were refreshed to match current canteen menu rates.');
        }
      } catch (err) {
        console.error('Failed to validate cart items:', err);
      }
    };

    validateCartItems();
  }, []);

  if (cartItems.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center max-w-md mx-auto my-8 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900">Your cart is empty</h3>
        {errorMessage && (
          <div className="mt-3 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-left text-rose-700 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}
        <p className="text-xs text-slate-500 mt-2">Please select available food items from the menu first.</p>
        <Link
          to="/menu"
          className="mt-4 inline-block px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition"
        >
          Go to Menu
        </Link>
      </div>
    );
  }

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMessage('');

    if (!cartItems || cartItems.length === 0) {
      setErrorMessage('Your cart cannot be empty.');
      return;
    }

    for (const item of cartItems) {
      if (!isPositiveInteger(item.quantity) || item.quantity > MAX_ORDER_QUANTITY) {
        setErrorMessage(
          `Invalid quantity for "${item.name}". Quantity must be a whole number between 1 and ${MAX_ORDER_QUANTITY}.`
        );
        return;
      }
    }

    if (notes.trim().length > 300) {
      setErrorMessage('Cooking or packaging notes cannot exceed 300 characters.');
      return;
    }

    if (pickupType === 'Scheduled') {
      if (!selectedSlotIso) {
        setErrorMessage('Please select a scheduled pickup time slot.');
        return;
      }
      const slotDate = new Date(selectedSlotIso);
      if (Number.isNaN(slotDate.getTime()) || slotDate.getTime() <= Date.now()) {
        setErrorMessage('Selected pickup slot is no longer in the future. Please choose another slot.');
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const orderPayload = {
        items: cartItems.map((item) => ({
          foodItemId: item._id,
          quantity: item.quantity,
        })),
        notes: notes.trim(),
        pickupType,
        ...(pickupType === 'Scheduled' ? { scheduledPickupTime: selectedSlotIso } : {}),
      };

      const res = await orderService.createOrder(orderPayload);
      if (res.success) {
        clearCart();
        // Redirect directly to current order tracking page with fresh order ID
        navigate('/student/current-order', {
          state: { newOrderId: res.data.orderId, success: true },
        });
      }
    } catch (err) {
      console.error('Order placement failed:', err);
      const msg = err.response?.data?.message || 'Failed to place order. Please check availability and try again.';
      setErrorMessage(msg);
      // Re-sync cart in case an item was marked Sold Out while the student was on checkout
      try {
        const menuRes = await foodService.getFoodItems();
        if (menuRes.success) {
          syncCartWithMenu(menuRes.data);
        }
      } catch {
        // Ignore secondary sync errors so primary error message stays visible
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/cart')}
          className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Checkout & Confirmation
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Verify your food order and pickup instructions
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-700 text-xs font-medium">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        {/* Left Column: Pickup & Student Details */}
        <div className="md:col-span-2 space-y-5">
          {/* Student Info Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
              Student Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Student Name</span>
                <span className="text-sm font-bold text-slate-800">{user?.name}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Student ID</span>
                <span className="text-sm font-bold text-slate-800">{user?.studentId || 'N/A'}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Email Address</span>
                <span className="text-sm font-bold text-slate-800">{user?.email}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Selected Pickup Time</span>
                <span className="text-sm font-bold text-orange-600">{pickupDisplayLabel}</span>
              </div>
            </div>
          </div>

          {/* Pickup Time Selection */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-orange-600" />
                Pickup Time Selection
              </h2>
              <span className="text-[11px] text-slate-400">
                Mon-Fri: {operatingHours.weekdays} • Sat: {operatingHours.saturday}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setPickupType('Immediate');
                  setErrorMessage('');
                }}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  pickupType === 'Immediate'
                    ? 'border-orange-500 bg-orange-50/70 ring-2 ring-orange-200'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold text-sm text-slate-900">
                  Immediate Preparation
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Start preparing right away (ASAP)
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPickupType('Scheduled');
                  setErrorMessage('');
                }}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  pickupType === 'Scheduled'
                    ? 'border-orange-500 bg-orange-50/70 ring-2 ring-orange-200'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-orange-600" />
                  Schedule Pickup Time
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Choose a future canteen time slot
                </p>
              </button>
            </div>

            {pickupType === 'Scheduled' && (
              <div className="pt-2 space-y-3 border-t border-slate-100">
                {slotsLoading ? (
                  <p className="text-xs text-slate-400">Loading available canteen slots...</p>
                ) : slotsError ? (
                  <p className="text-xs text-rose-600 font-medium">{slotsError}</p>
                ) : pickupDays.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">
                    No scheduled pickup slots are currently available. You can still place an immediate order.
                  </p>
                ) : (
                  <>
                    {pickupDays[0]?.dayLabel !== 'Today' && (
                      <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/70 px-3 py-2 rounded-xl">
                        No remaining pickup slots for today. Showing upcoming open canteen slots for{' '}
                        <strong>{pickupDays[0].dayLabel}</strong>.
                      </p>
                    )}

                    {/* Day Selector */}
                    <div className="flex items-center gap-2 flex-wrap">
                      {pickupDays.map((day) => (
                        <button
                          key={day.dateKey}
                          type="button"
                          onClick={() => {
                            setSelectedDayKey(day.dateKey);
                            if (day.slots.length > 0) {
                              setSelectedSlotIso(day.slots[0].iso);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                            activeDay?.dateKey === day.dateKey
                              ? 'bg-slate-900 text-white shadow-sm'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          {day.dayLabel} ({day.dateDisplay})
                        </button>
                      ))}
                    </div>

                    {/* Time Slot Selector */}
                    {activeDay && (
                      <div>
                        <span className="text-[11px] font-semibold text-slate-400 block mb-2">
                          Available Slots ({activeDay.operatingHours})
                        </span>
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                          {activeDay.slots.map((slot) => (
                            <button
                              key={slot.iso}
                              type="button"
                              onClick={() => {
                                setSelectedSlotIso(slot.iso);
                                setErrorMessage('');
                              }}
                              className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                selectedSlotIso === slot.iso
                                  ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                                  : 'bg-slate-50 hover:bg-orange-50 text-slate-700 border-slate-200'
                              }`}
                            >
                              {slot.timeLabel}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Pickup Location & Policy */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-orange-600" />
              Pickup Counter
            </h2>
            <div className="p-3.5 bg-orange-50/60 border border-orange-100 rounded-xl">
              <p className="text-sm font-bold text-orange-950">
                Central Campus Canteen — Express Counter #2
              </p>
              <p className="text-xs text-orange-800/80 mt-1">
                Show your Order ID to the canteen staff once the order status changes to "Ready for Pickup".
              </p>
            </div>
          </div>

          {/* Payment Method */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Banknote className="w-4 h-4 text-emerald-600" />
              Payment Details
            </h2>
            <div className="p-3.5 bg-emerald-50/60 border border-emerald-100 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-sm font-bold text-emerald-950 block">Cash on Pickup</span>
                <span className="text-xs text-emerald-700">Payment Status: <strong>Pending</strong> (Pay upon food collection)</span>
              </div>
              <span className="px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-lg shadow-sm">
                Zero Advance Fee
              </span>
            </div>
          </div>

          {/* Special Instructions */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-2">
            <label className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-slate-400" />
              Cooking or Packaging Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Less spicy, no ketchup, pack separately..."
              className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 transition"
            />
          </div>
        </div>

        {/* Right Column: Order Items Summary & Action */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm space-y-5">
          <h2 className="text-base font-extrabold text-slate-900 pb-3 border-b border-slate-100 flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-orange-600" />
            <span>Items in Order ({cartItems.length})</span>
          </h2>

          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {cartItems.map((item) => (
              <div key={item._id} className="flex justify-between items-start text-xs">
                <div>
                  <span className="font-bold text-slate-800">{item.name}</span>
                  <span className="text-slate-400 block">
                    Qty: {item.quantity} × ₹{item.price}
                  </span>
                </div>
                <span className="font-bold text-slate-900">
                  ₹{item.quantity * item.price}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Pickup Time</span>
              <span className="font-bold text-orange-600">{pickupDisplayLabel}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Subtotal</span>
              <span className="font-semibold text-slate-800">₹{cartTotal}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Tax & Surcharge</span>
              <span className="font-semibold text-emerald-600">₹0.00</span>
            </div>
            <div className="pt-3 border-t border-slate-100 flex justify-between items-baseline">
              <span className="font-bold text-slate-900 text-sm">Payable Amount</span>
              <span className="font-black text-2xl text-orange-600">₹{cartTotal}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-md shadow-orange-600/20 transition active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <span>Placing Order...</span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm & Place Order</span>
              </>
            )}
          </button>

          <p className="text-[11px] text-center text-slate-400">
            By placing this order, you commit to picking up and paying at the counter.
          </p>
        </div>
      </form>
    </div>
  );
};

export default CheckoutPage;
