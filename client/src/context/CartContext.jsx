import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { isPositiveInteger, isPositiveNumber, MAX_ORDER_QUANTITY } from '../utils/validators';

const CartContext = createContext();

const sanitizeStoredCart = (raw) => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item) =>
        item &&
        typeof item._id === 'string' &&
        typeof item.name === 'string' &&
        isPositiveNumber(item.price) &&
        isPositiveInteger(item.quantity)
    )
    .map((item) => ({
      ...item,
      price: Number(Number(item.price).toFixed(2)),
      quantity: Math.min(Number(item.quantity), MAX_ORDER_QUANTITY),
    }));
};

export const CartProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = localStorage.getItem('canteen_cart');
      return saved ? sanitizeStoredCart(JSON.parse(saved)) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('canteen_cart', JSON.stringify(cartItems));
    } catch (e) {
      console.error('Failed to save cart to localStorage', e);
    }
  }, [cartItems]);

  const addToCart = (foodItem, quantity = 1) => {
    if (!foodItem || !foodItem._id || !foodItem.available) return false;
    if (!isPositiveInteger(quantity) || !isPositiveNumber(foodItem.price)) {
      return false;
    }

    const qty = Number(quantity);
    setCartItems((prevItems) => {
      const existing = prevItems.find((item) => item._id === foodItem._id);
      if (existing) {
        const nextQty = Math.min(existing.quantity + qty, MAX_ORDER_QUANTITY);
        return prevItems.map((item) =>
          item._id === foodItem._id
            ? {
                ...item,
                name: foodItem.name,
                price: Number(Number(foodItem.price).toFixed(2)),
                quantity: nextQty,
              }
            : item
        );
      }
      return [
        ...prevItems,
        {
          _id: foodItem._id,
          name: foodItem.name,
          price: Number(Number(foodItem.price).toFixed(2)),
          category: foodItem.category,
          image: foodItem.image,
          quantity: Math.min(qty, MAX_ORDER_QUANTITY),
        },
      ];
    });
    return true;
  };

  const updateQuantity = (itemId, newQuantity) => {
    const qty = Number(newQuantity);
    if (!Number.isInteger(qty)) return;
    if (qty <= 0) {
      removeFromCart(itemId);
      return;
    }
    const clampedQty = Math.min(qty, MAX_ORDER_QUANTITY);
    setCartItems((prevItems) =>
      prevItems.map((item) =>
        item._id === itemId ? { ...item, quantity: clampedQty } : item
      )
    );
  };

  const removeFromCart = (itemId) => {
    setCartItems((prevItems) => prevItems.filter((item) => item._id !== itemId));
  };

  const clearCart = () => {
    setCartItems([]);
    localStorage.removeItem('canteen_cart');
  };

  // Sync cached cart items with authoritative menu items from backend
  const syncCartWithMenu = useCallback((menuItems) => {
    if (!Array.isArray(menuItems)) return { removedNames: [], priceUpdated: false };
    const menuById = new Map(menuItems.map((food) => [food._id, food]));
    let removedNames = [];
    let priceUpdated = false;

    setCartItems((prevItems) => {
      const nextItems = [];
      for (const item of prevItems) {
        const latest = menuById.get(item._id);
        if (!latest || !latest.available) {
          removedNames.push(item.name);
          continue;
        }
        const latestPrice = Number(Number(latest.price).toFixed(2));
        if (latestPrice !== item.price || latest.name !== item.name) {
          priceUpdated = true;
        }
        nextItems.push({
          ...item,
          name: latest.name,
          price: latestPrice,
          category: latest.category,
          image: latest.image,
        });
      }
      return nextItems;
    });

    return { removedNames, priceUpdated };
  }, []);

  const cartTotal = Number(
    cartItems
      .reduce((sum, item) => sum + item.price * item.quantity, 0)
      .toFixed(2)
  );

  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cartItems,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        syncCartWithMenu,
        cartTotal,
        cartCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);
